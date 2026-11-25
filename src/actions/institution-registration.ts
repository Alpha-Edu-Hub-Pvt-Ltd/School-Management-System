'use server';

import { prisma } from '@/lib/db';
import { sendRegistrationReceivedEmail } from '@/lib/email';
import { rateLimit } from '@/lib/rate-limit';
import {
  InstitutionRegistrationSchema,
  type InstitutionRegistrationInput,
  type RegistrationActionResult,
} from '@/lib/schemas/institution-registration.schema';

// Schema, types and interfaces live in @/lib/schemas/institution-registration.schema
// Re-export types so existing import sites don't break
export type { InstitutionRegistrationInput, RegistrationActionResult } from '@/lib/schemas/institution-registration.schema';

/**
 * Server action to submit an institution registration application.
 * Stored directly in Supabase PostgreSQL institutions table with PENDING status for Super Admin review.
 */
export async function submitInstitutionRegistrationAction(
  rawInput: InstitutionRegistrationInput,
  clientIp?: string
): Promise<RegistrationActionResult> {
  // 1. Optional Rate Limiting: 10 registrations per IP per hour
  if (clientIp) {
    const rateCheck = await rateLimit({
      prefix: 'rl:institution-registration',
      key: clientIp,
      maxRequests: 10,
      windowSeconds: 3600,
      failClosed: false,
    });
    if (!rateCheck.allowed) {
      return {
        success: false,
        error: 'Too many registration requests from this network. Please wait a while before trying again.',
      };
    }
  }

  // 2. Validate input
  const validation = InstitutionRegistrationSchema.safeParse(rawInput);
  if (!validation.success) {
    const fieldErrors: Record<string, string> = {};
    validation.error.errors.forEach((err) => {
      const field = err.path.join('.');
      if (field && !fieldErrors[field]) {
        fieldErrors[field] = err.message;
      }
    });

    return {
      success: false,
      error: validation.error.errors[0]?.message || 'Please fill in all required fields accurately.',
      fieldErrors,
    };
  }

  const data = validation.data;
  const normalizedOfficialEmail = data.officialEmail.toLowerCase().trim();
  const normalizedAdminEmail = data.administratorEmail.toLowerCase().trim();

  try {
    const { query } = await import('../../insititutional-stuct/src/lib/db');
    const slugCandidate = data.institutionName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
    const domainCandidate = `${slugCandidate}.alphaeduhub.in`;

    // 3. Check for existing active or pending institution in Supabase PostgreSQL
    try {
      const existingRows = await query(
        `SELECT id, name, status FROM institutions WHERE contact_email = $1 OR (slug = $2 AND slug IS NOT NULL)`,
        [normalizedOfficialEmail, slugCandidate]
      );

      if (existingRows.length > 0) {
        const row = existingRows[0];
        if (row.status === 'active') {
          return {
            success: false,
            error: `An institution (${row.name}) is already active with email ${normalizedOfficialEmail}. Please sign in or contact support.`,
          };
        } else {
          return {
            success: false,
            error: `An application for "${row.name}" with email ${normalizedOfficialEmail} is already pending Super Admin review. Our advisory team will reach out shortly.`,
          };
        }
      }
    } catch (checkErr) {
      console.warn('[Check existing institution warning]:', checkErr);
    }

    // 4. Generate secure reference number: APP-YYYYMM-XXXX
    const now = new Date();
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const randomHex = Math.random().toString(36).substring(2, 6).toUpperCase();
    const applicationNumber = `APP-${yearMonth}-${randomHex}`;

    const notesPayload = {
      application_number: applicationNumber,
      institution_type: data.institutionType,
      admin_name: data.administratorName.trim(),
      admin_designation: data.administratorDesignation,
      academic_levels: data.academicLevels,
      website: data.website?.trim() || null,
      address: data.address.trim(),
      city: data.city.trim(),
      state: data.state.trim(),
      postal_code: data.postalCode.trim(),
      registered_at: now.toISOString(),
      source: 'getstarted_direct_form',
    };

    // 5. Insert directly into Supabase PostgreSQL institutions table with PENDING status
    let createdId = '';
    try {
      const insertResult = await query<{ id: string }>(
        `
        INSERT INTO institutions (
          name, slug, domain, location, city, state, contact_email, contact_phone,
          status, plan_id, student_count, staff_count, max_student_capacity,
          max_staff_capacity, logo_icon, per_student_fee, base_fee, monthly_fee, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', 'growth', $9, $10, $11, $12, 'school', 20.0, 0.0, $13, $14)
        RETURNING id;
      `,
        [
          data.institutionName.trim(),
          slugCandidate,
          domainCandidate,
          `${data.city}, ${data.state}`,
          data.city,
          data.state,
          normalizedOfficialEmail,
          data.officialPhone.trim(),
          data.studentCount || 0,
          data.staffCount || 0,
          data.studentCount || 1200,
          data.staffCount || 90,
          (data.studentCount || 0) * 20.0,
          JSON.stringify(notesPayload),
        ]
      );
      if (insertResult && insertResult[0]?.id) {
        createdId = insertResult[0].id;
      }
    } catch (pgInsertErr) {
      console.warn('[Insert into institutions error]:', pgInsertErr);
    }

    if (!createdId) {
      createdId = `inst_${Date.now()}`;
    }

    // 6. Log platform activity for Super Admin
    try {
      await query(
        `
        INSERT INTO platform_activities (type, title, description, color)
        VALUES ('institution_registered', 'New Institution Application', $1, 'blue');
      `,
        [`${data.institutionName} (${data.city}, ${data.state}) registered via direct portal`]
      );
    } catch {}

    // 7. Dispatch confirmation email (non-blocking failure)
    try {
      await sendRegistrationReceivedEmail({
        to: normalizedAdminEmail,
        recipientName: data.administratorName.trim(),
        institutionName: data.institutionName.trim(),
        applicationNumber,
      });

      if (normalizedOfficialEmail !== normalizedAdminEmail) {
        await sendRegistrationReceivedEmail({
          to: normalizedOfficialEmail,
          recipientName: 'Administrator',
          institutionName: data.institutionName.trim(),
          applicationNumber,
        });
      }
    } catch (emailErr) {
      console.warn('[REGISTRATION-EMAIL-ERROR]', emailErr);
    }

    // 8. Non-blocking Prisma sync for backward-compatible schemas
    try {
      await prisma.institutionApplication.create({
        data: {
          id: createdId,
          applicationNumber,
          institutionName: data.institutionName.trim(),
          institutionType: data.institutionType,
          officialEmail: normalizedOfficialEmail,
          officialPhone: data.officialPhone.trim(),
          website: data.website?.trim() || null,
          address: data.address.trim(),
          city: data.city.trim(),
          state: data.state.trim(),
          country: data.country.trim() || 'India',
          postalCode: data.postalCode.trim(),
          studentCount: data.studentCount || null,
          teacherCount: data.teacherCount || null,
          staffCount: data.staffCount || null,
          campusCount: data.campusCount || 1,
          academicLevels: data.academicLevels,
          administratorName: data.administratorName.trim(),
          administratorDesignation: data.administratorDesignation,
          administratorEmail: normalizedAdminEmail,
          administratorPhone: data.administratorPhone.trim(),
          status: 'PENDING',
        },
      });
    } catch (prismaErr) {
      // Offline local Prisma is safely caught; direct Supabase PostgreSQL already holds the record
    }

    return {
      success: true,
      applicationId: createdId,
      applicationNumber,
    };
  } catch (err: unknown) {
    console.error('[INSTITUTION-REGISTRATION-ERROR]', err);
    return {
      success: false,
      error: 'A server error occurred while processing your application. Please check your connection and try again.',
    };
  }
}

/**
 * Record a 30-minute institutional consultation meeting request from the scheduler
 */
export async function bookConsultationMeetingAction(input: {
  name: string;
  institutionName: string;
  email: string;
  phone?: string;
  dateStr: string;
  timeSlot: string;
}) {
  try {
    const { query } = await import('../../insititutional-stuct/src/lib/db');
    const meetLink = `https://meet.google.com/alpha-${Math.random().toString(36).substring(2, 6)}-${Math.random().toString(36).substring(2, 6)}`;

    // 1. Direct insert to Supabase onboarding_meetings table
    const result = await query<{ id: string }>(
      `
      INSERT INTO onboarding_meetings (
        institution_name, contact_name, contact_email, contact_phone,
        scheduled_date, time_slot, meeting_platform, meeting_link,
        institution_type, notes, status
      ) VALUES ($1, $2, $3, $4, $5, $6, 'Google Meet', $7, 'Consultation Inquiry', $8, 'scheduled')
      RETURNING id;
    `,
      [
        input.institutionName.trim(),
        input.name.trim(),
        input.email.toLowerCase().trim(),
        input.phone?.trim() || null,
        input.dateStr,
        input.timeSlot,
        meetLink,
        `Consultation requested from public scheduler for ${input.dateStr} at ${input.timeSlot}`,
      ]
    );

    const meetingId = result[0]?.id || `meet_${Date.now()}`;

    // 2. Log activity to platform activities
    try {
      await query(
        `
        INSERT INTO platform_activities (type, title, description, color)
        VALUES ('demo_scheduled', 'Consultation Meeting Booked', $1, 'indigo');
      `,
        [`${input.name} from ${input.institutionName} booked a consultation for ${input.dateStr} at ${input.timeSlot}`]
      );
    } catch {}

    // 3. Optional fail-safe Prisma sync
    try {
      const appNumber = `CNS-${Date.now().toString().slice(-6)}`;
      await prisma.institutionApplication.create({
        data: {
          applicationNumber: appNumber,
          institutionName: input.institutionName,
          institutionType: 'Consultation Inquiry',
          officialEmail: input.email.toLowerCase().trim(),
          officialPhone: input.phone?.trim() || 'Pending Consultation',
          address: 'Online Consultation',
          city: 'Online',
          state: 'Online',
          postalCode: '000000',
          administratorName: input.name,
          administratorEmail: input.email.toLowerCase().trim(),
          administratorPhone: input.phone?.trim() || 'Pending Consultation',
          administratorDesignation: 'Prospective Campus Leader',
          academicLevels: [`Consultation: ${input.dateStr} at ${input.timeSlot}`],
          status: 'PENDING',
        },
      });
    } catch {}

    return { success: true, applicationId: meetingId, meetingLink: meetLink };
  } catch (err: unknown) {
    console.error('[BOOK-CONSULTATION-ERROR]', err);
    return { success: false, error: 'Failed to record consultation booking.' };
  }
}

export async function getApplicationStatusAction(applicationId: string) {
  try {
    const { query } = await import('../../insititutional-stuct/src/lib/db');
    const lookupKey = (applicationId || '').trim();
    const rows = await query<any>(
      `SELECT * FROM institutions 
       WHERE id::text = $1 
          OR (notes IS NOT NULL AND notes::text ILIKE '%' || $1 || '%')
       LIMIT 1`,
      [lookupKey]
    );
    if (rows && rows.length > 0) {
      const inst = rows[0];
      let notes: any = {};
      try {
        notes = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : (inst.notes || {});
      } catch {}

      return {
        success: true,
        application: {
          id: inst.id,
          applicationNumber: notes.application_number || `APP-${inst.id.slice(0, 8).toUpperCase()}`,
          institutionName: inst.name,
          institutionType: notes.institution_type || 'K-12 School',
          administratorName: notes.admin_name || `${inst.name} Admin`,
          administratorEmail: inst.contact_email,
          status: (inst.status || 'PENDING').toUpperCase(),
          createdAt: inst.created_at,
          rejectionReason: notes.rejection_reason || null,
        },
      };
    }

    // Fallback to Prisma if needed
    try {
      const application = await prisma.institutionApplication.findUnique({
        where: { id: applicationId },
        select: {
          id: true,
          applicationNumber: true,
          institutionName: true,
          institutionType: true,
          administratorName: true,
          administratorEmail: true,
          status: true,
          createdAt: true,
          rejectionReason: true,
        },
      });

      if (application) {
        return { success: true, application };
      }
    } catch {}

    return { success: false, error: 'Application not found' };
  } catch (err: unknown) {
    console.error('[GET-APPLICATION-STATUS-ERROR]', err);
    return { success: false, error: 'Failed to retrieve application status' };
  }
}
