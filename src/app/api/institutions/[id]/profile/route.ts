import { publicInstitution } from '@/lib/security/institution-response';
import { getInstitutionRazorpayConfigSummary } from '@/lib/security/payment-secrets';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { getCachedAsync, setCached } from '@/lib/cache';
import { requireSuperAdmin } from '@/lib/auth/guards';
import { isRootOwnerEmail } from '@/lib/auth/superadmin';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSuperAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;

    const isRoot = isRootOwnerEmail(auth.actor.email);
    const cacheKey = isRoot ? `api_inst_profile_root_${id}` : `api_inst_profile_public_${id}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    // 1. Fetch institution master record
    const instRes = await query(
      `SELECT * FROM institutions WHERE id = $1 LIMIT 1;`,
      [id]
    );

    if (!instRes.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found.' },
        { status: 404 }
      );
    }

    const institution = instRes[0];

    let parsedNotes: any = {};
    try {
      parsedNotes = typeof institution.notes === 'string'
        ? JSON.parse(institution.notes)
        : (institution.notes || {});
    } catch {}

    // 2. Fetch all secondary datasets concurrently in a single DB round-trip
    const [
      auditRes,
      billingRes,
      staffCountRes,
      staffRes,
      stuCountRes,
      noticeRes,
      assignRes,
      paymentGatewayRes,
    ] = await Promise.all([
      query(
        `SELECT id, actor_name, actor_email, action, entity, details, severity, created_at
         FROM audit_logs
         WHERE entity_id = $1 OR details ILIKE '%' || $2 || '%' OR entity ILIKE '%' || $3 || '%'
         ORDER BY created_at DESC
         LIMIT 20;`,
        [id, id, institution.name]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, invoice_number, plan_id, amount, status, billing_date, due_date, paid_at, razorpay_payment_id
         FROM subscriptions_billing
         WHERE institution_id = $1
         ORDER BY created_at DESC
         LIMIT 10;`,
        [id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT COUNT(*)::int as count FROM institutional_staff WHERE institution_id = $1;`,
        [id]
      ).catch(fallbackOnOptionalError([{ count: institution.staff_count ?? 0 }])),
      query(
        `SELECT id, staff_code, full_name, email, phone, designation, department, status, created_at 
         FROM institutional_staff 
         WHERE institution_id = $1 
         ORDER BY created_at DESC 
         LIMIT 50;`,
        [id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT COUNT(*)::int as count FROM institutional_students WHERE institution_id = $1;`,
        [id]
      ).catch(fallbackOnOptionalError([{ count: institution.student_count ?? 0 }])),
      query(
        `SELECT COUNT(*) as count FROM institutional_notices WHERE institution_id = $1;`,
        [id]
      ).catch(fallbackOnOptionalError([{ count: '0' }])),
      query(
        `SELECT COUNT(*) as count FROM institutional_assignments WHERE institution_id = $1;`,
        [id]
      ).catch(fallbackOnOptionalError([{ count: '0' }])),
      isRoot ? getInstitutionRazorpayConfigSummary(id) : Promise.resolve(null),
    ]);

    const staffList = staffRes.map((s: any) => ({
      id: s.id,
      name: s.full_name || 'Faculty Member',
      full_name: s.full_name || 'Faculty Member',
      email: s.email || 'Not Provided',
      phone: s.phone || 'Not Provided',
      role: s.designation || 'Faculty Member',
      designation: s.designation || 'Faculty Member',
      department: s.department || 'General',
      status: s.status || 'Active',
      staff_code: s.staff_code || '',
      created_at: s.created_at,
    }));

    const staffCount = Math.max(staffCountRes[0]?.count ?? institution.staff_count ?? 0, staffList.length);
    const studentCount = stuCountRes[0]?.count ?? institution.student_count ?? 0;

    // Background-sync materialized counters without blocking response
    if (institution.staff_count !== staffCount || institution.student_count !== studentCount) {
      query(
        `UPDATE institutions SET staff_count = $1, student_count = $2 WHERE id = $3;`,
        [staffCount, studentCount, id]
      ).catch(fallbackOnOptionalError([]));
    }

    const noticeCount = parseInt(noticeRes[0]?.count || '0', 10);
    const assignCount = parseInt(assignRes[0]?.count || '0', 10);
    const homeworkGb = +(assignCount * 0.015).toFixed(2);
    const photosGb = 0;
    const circularsGb = +(noticeCount * 0.005).toFixed(2);
    const otherGb = 0;

    const totalAllocatedGb = institution.plan_id === 'enterprise' ? 500 : 100;
    const totalUsedGb = +(homeworkGb + photosGb + circularsGb + otherGb).toFixed(2);
    const usedPercentage = totalAllocatedGb > 0 ? Math.round((totalUsedGb / totalAllocatedGb) * 100) : 0;

    // 7. Extract primary admin info - if not set, mark 'Not Provided'
    const primaryAdmin = {
      name: parsedNotes.admin_name || institution.contact_person || 'Not Provided',
      email: parsedNotes.admin_email || institution.contact_email || 'Not Provided',
      phone: parsedNotes.admin_phone || institution.contact_phone || 'Not Provided',
      role: 'Institution Admin',
      avatarInitials: (parsedNotes.admin_name || institution.name || 'AD')
        .split(' ')
        .map((p: string) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'AD',
      lastLogin: parsedNotes.last_login || parsedNotes.approved_at || institution.updated_at || null,
      hasTemporaryPassword: !!parsedNotes.temporary_password,
    };

    // 8. Campus details with actual database values or 'Not Provided'
    const studentCapacity = institution.max_student_capacity || 1000;
    const staffCapacity = institution.max_staff_capacity || 75;

    const campusDetails = {
      affiliation: parsedNotes.affiliation || parsedNotes.institution_type || 'Not Provided',
      location: institution.location || (institution.city && institution.state ? `${institution.city}, ${institution.state}` : institution.city || institution.state || 'Not Provided'),
      city: institution.city || 'Not Provided',
      state: institution.state || 'Not Provided',
      studentCapacity,
      staffCapacity,
      website: parsedNotes.website || (institution.domain ? `https://${institution.domain}` : 'Not Provided'),
      academicLevels: parsedNotes.academic_levels || [],
    };

    // 9. Structured payment history - empty array if no transactions yet
    const monthlyFee = parseFloat(institution.monthly_fee) || 0;
    const isAnnual = institution.billing_cycle === 'annual';
    const computedAnnualFee = isAnnual ? monthlyFee : monthlyFee * 12;
    const formattedAnnualFee = computedAnnualFee > 0 ? `₹${computedAnnualFee.toLocaleString('en-IN')}` : '₹0';

    const payments = billingRes.length > 0
      ? billingRes.map((b: any) => ({
          id: b.id,
          date: new Date(b.billing_date || b.created_at).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          transactionId: b.razorpay_payment_id || `pay_${b.id.replace(/-/g, '').slice(0, 12)}`,
          amount: `₹${(parseFloat(b.amount) || computedAnnualFee).toLocaleString('en-IN')}`,
          type: isAnnual ? 'Annual (Renewal)' : 'Monthly',
          status: b.status || 'paid',
          invoiceUrl: `/api/institutions/${id}/invoice/${b.id}`,
          invoice: {
            institutionId: institution.id,
            invoiceNumber: b.invoice_number || `INV-${b.id.slice(0, 8)}`,
            issueDate: new Date(b.paid_at || b.billing_date || b.created_at).toLocaleDateString('en-GB'),
            dueDate: new Date(b.due_date || b.billing_date || b.created_at).toLocaleDateString('en-GB'),
            institutionName: institution.name,
            institutionDomain: institution.domain || undefined,
            studentCount: 0,
            perStudentFee: 0,
            baseFee: 0,
            billingCycle: institution.billing_cycle,
            totalAmount: parseFloat(b.amount) || 0,
            status: !b.status || b.status === 'paid' ? 'paid' : b.status === 'overdue' ? 'overdue' : 'pending',
            paymentId: b.razorpay_payment_id || undefined,
            billingPeriod: 'Not recorded',
          },
        }))
      : [];

    // 10. Audit trail - use actual DB audit records, or genuine campus onboarding record
    const auditTrail = auditRes.length > 0
      ? auditRes.map((a: any) => ({
          id: a.id,
          title: (a.action || 'SECURITY_EVENT').replace(/_/g, ' '),
          description: typeof a.details === 'string' && a.details.startsWith('{')
            ? `Action performed by ${a.actor_name || 'System'}`
            : (a.details || `Logged by ${a.actor_name || 'System'}`),
          date: new Date(a.created_at).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
          severity: a.severity || 'info',
        }))
      : [
          {
            id: `onboard-${institution.id}`,
            title: 'Institution Provisioned',
            description: `Campus registered and workspace provisioned for ${institution.name} (${institution.domain || institution.slug || 'alphaeduhub.in'})`,
            date: new Date(institution.created_at).toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }),
            severity: 'success',
          },
        ];

    // 11. Next renewal calculation based on created_at or due date
    let nextRenewalFormatted = 'Not Scheduled';
    if (institution.next_due_date) {
      nextRenewalFormatted = new Date(institution.next_due_date).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } else if (institution.created_at) {
      const renewalDate = new Date(institution.created_at);
      if (isAnnual) {
        renewalDate.setFullYear(renewalDate.getFullYear() + 1);
      } else {
        renewalDate.setMonth(renewalDate.getMonth() + 1);
      }
      nextRenewalFormatted = renewalDate.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }

    const responsePayload = {
      success: true,
      data: {
        institution: publicInstitution(institution),
        primaryAdmin,
        campusDetails,
        metrics: {
          enrolledStudents: studentCount,
          studentCapacity,
          staffMembers: staffCount,
          staffCapacity,
          storage: {
            totalUsedGb,
            totalAllocatedGb,
            usedPercentage,
            breakdown: {
              homework: homeworkGb,
              photos: photosGb,
              circulars: circularsGb,
              other: otherGb,
            },
          },
          systemStatus: institution.status === 'maintenance' ? 'Maintenance Mode' : 'All Systems Operational',
        },
        subscription: {
          plan: institution.plan_id ? (institution.plan_id.charAt(0).toUpperCase() + institution.plan_id.slice(1)) : 'Standard',
          billingCycle: isAnnual ? 'Annual' : 'Monthly',
          planStatus: institution.status === 'active' ? 'Active' : institution.status === 'maintenance' ? 'Maintenance' : 'Suspended',
          nextRenewal: nextRenewalFormatted,
          amountFormatted: formattedAnnualFee,
        },
        payments,
        auditTrail,
        staffList,
        paymentGateway: paymentGatewayRes,
      },
    };
    setCached(cacheKey, responsePayload, 30);

    return NextResponse.json(responsePayload, { headers: { 'X-Cache': 'MISS' } });
  } catch (error: any) {
    console.error('Error fetching institution profile:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch institution profile.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
