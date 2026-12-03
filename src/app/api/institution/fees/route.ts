import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        feeStructures: [],
        receipts: [],
        students: [],
        classes: [],
        summary: {
          totalCollected: 0,
          totalDue: 0,
          paidCount: 0,
          dueCount: 0,
          receiptsCount: 0,
        },
      });
    }

    const [feeStructures, receipts, students, classes] = await Promise.all([
      query(
        `SELECT fs.*, c.class_label, c.section
         FROM institutional_fee_structures fs
         LEFT JOIN institutional_classes c ON c.id = fs.class_id
         WHERE fs.institution_id = $1
         ORDER BY fs.class_grade ASC, fs.academic_year DESC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT r.*,
                s.full_name as student_name,
                s.class_grade,
                s.section,
                s.roll_number
         FROM institutional_fee_receipts r
         LEFT JOIN institutional_students s ON s.id = r.student_id
         WHERE r.institution_id = $1
         ORDER BY r.payment_date DESC, r.created_at DESC
         LIMIT 200;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, student_code, full_name, class_id, class_grade, section, roll_number,
                fee_status, fee_amount_due, fee_amount_paid, status
         FROM institutional_students
         WHERE institution_id = $1 AND status = 'active'
         ORDER BY class_grade ASC NULLS LAST, section ASC NULLS LAST, full_name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, class_grade, section, class_label, academic_year
         FROM institutional_classes
         WHERE institution_id = $1 AND is_active = true
         ORDER BY class_grade ASC, section ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const totalCollected = (students || []).reduce(
      (sum: number, s: any) => sum + Number(s.fee_amount_paid || 0),
      0
    );
    const totalDue = (students || []).reduce(
      (sum: number, s: any) => sum + Number(s.fee_amount_due || 0),
      0
    );
    const paidCount = (students || []).filter(
      (s: any) => String(s.fee_status || '').toLowerCase() === 'paid' && Number(s.fee_amount_due || 0) <= 0
    ).length;
    const dueCount = (students || []).filter(
      (s: any) => Number(s.fee_amount_due || 0) > 0 || String(s.fee_status || '').toLowerCase() !== 'paid'
    ).length;

    return NextResponse.json({
      success: true,
      feeStructures: feeStructures || [],
      receipts: receipts || [],
      students: students || [],
      classes: classes || [],
      summary: {
        totalCollected,
        totalDue,
        paidCount,
        dueCount,
        receiptsCount: (receipts || []).length,
      },
    });
  } catch (err: any) {
    console.error('Error fetching institution fees:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to load fees' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const action = body.action || 'record_payment';

    if (action === 'record_payment') {
      const studentId = body.student_id || null;
      const studentCode = String(body.student_code || '').trim();
      const amountPaid = Number(body.amount_paid);
      const paymentMode = String(body.payment_mode || 'UPI').trim();
      const transactionId = String(body.transaction_id || '').trim();
      const title = String(body.title || 'Tuition Fee').trim();
      const term = String(body.term || '').trim();
      const breakdown = body.breakdown && typeof body.breakdown === 'object'
        ? body.breakdown
        : { [title]: amountPaid };

      if (!amountPaid || isNaN(amountPaid) || amountPaid <= 0) {
        return NextResponse.json({ success: false, error: 'Valid positive amount is required' }, { status: 400 });
      }
      if (!studentId && !studentCode) {
        return NextResponse.json({ success: false, error: 'Student is required' }, { status: 400 });
      }

      const rpcRes = await query(
        `SELECT public.record_fee_payment_atomic(
           $1::uuid,
           $2::uuid,
           $3::text,
           $4::numeric,
           $5::text,
           $6::text,
           $7::text,
           $8::text,
           $9::jsonb
         ) AS result;`,
        [
          instId,
          studentId && isValidUUID(studentId) ? studentId : null,
          studentCode || '',
          amountPaid,
          paymentMode,
          transactionId,
          title,
          term || null,
          JSON.stringify(breakdown),
        ]
      );

      const result = rpcRes[0]?.result;
      const receiptId = result?.receipt?.id;

      // Sync class_id onto receipt if student has one
      if (receiptId && (studentId || studentCode)) {
        await query(
          `UPDATE institutional_fee_receipts r
           SET class_id = s.class_id
           FROM institutional_students s
           WHERE r.id = $1 AND r.student_id = s.id AND r.class_id IS NULL AND s.class_id IS NOT NULL;`,
          [receiptId]
        ).catch(() => {});
      }

      invalidateCache(`students:${instId}`);
      invalidateCache(`classes:${instId}`);

      return NextResponse.json({
        success: true,
        result,
        receipt: result?.receipt || null,
        message: 'Payment recorded',
      });
    }

    if (action === 'save_structure') {
      const classId = body.class_id;
      if (!classId || !isValidUUID(classId)) {
        return NextResponse.json({ success: false, error: 'Valid class is required' }, { status: 400 });
      }

      const clsRes = await query(
        `SELECT id, class_grade, academic_year FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [classId, instId]
      );
      if (clsRes.length === 0) {
        return NextResponse.json({ success: false, error: 'Class not found' }, { status: 404 });
      }

      const cls = clsRes[0];
      const instRows = await query(
        `SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`,
        [instId]
      ).catch(fallbackOnOptionalError([]));
      const academicYear = String(
        body.academic_year || instRows[0]?.current_academic_year || cls.academic_year || '2026-2027'
      ).trim();
      const tuitionFee = Math.max(0, Number(body.tuition_fee) || 0);
      const developmentFee = Math.max(0, Number(body.development_fee) || 0);
      const laboratoryFee = Math.max(0, Number(body.laboratory_fee) || 0);
      const libraryFee = Math.max(0, Number(body.library_fee) || 0);
      const sportsFee = Math.max(0, Number(body.sports_activity_fee) || 0);
      const totalAnnual = tuitionFee + developmentFee + laboratoryFee + libraryFee + sportsFee;

      const existing = await query(
        `SELECT id FROM institutional_fee_structures WHERE institution_id = $1 AND (class_id = $2 OR class_grade = $3) LIMIT 1;`,
        [instId, classId, cls.class_grade]
      );

      let structure;
      if (existing.length > 0) {
        const upd = await query(
          `UPDATE institutional_fee_structures
           SET class_id = $2, class_grade = $3, academic_year = $4,
               tuition_fee = $5, development_fee = $6, laboratory_fee = $7,
               library_fee = $8, sports_activity_fee = $9, total_annual_fee = $10
           WHERE id = $1
           RETURNING *;`,
          [existing[0].id, classId, cls.class_grade, academicYear, tuitionFee, developmentFee, laboratoryFee, libraryFee, sportsFee, totalAnnual]
        );
        structure = upd[0];
      } else {
        const ins = await query(
          `INSERT INTO institutional_fee_structures
           (institution_id, class_id, class_grade, academic_year, tuition_fee, development_fee, laboratory_fee, library_fee, sports_activity_fee, total_annual_fee)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING *;`,
          [instId, classId, cls.class_grade, academicYear, tuitionFee, developmentFee, laboratoryFee, libraryFee, sportsFee, totalAnnual]
        );
        structure = ins[0];
      }

      return NextResponse.json({ success: true, feeStructure: structure });
    }

    if (action === 'apply_class_dues') {
      const classId = body.class_id;
      const amount = Number(body.amount);
      if (!classId || !isValidUUID(classId) || !amount || isNaN(amount) || amount < 0) {
        return NextResponse.json({ success: false, error: 'Valid class and fee amount required' }, { status: 400 });
      }

      const updStudents = await query(
        `UPDATE institutional_students
         SET fee_amount_due = $3,
             fee_status = CASE WHEN $3 > 0 THEN 'due' ELSE 'paid' END,
             updated_at = NOW()
         WHERE institution_id = $1 AND class_id = $2 AND status = 'active'
         RETURNING id;`,
        [instId, classId, amount]
      );

      await query(
        `UPDATE institutional_class_enrollments
         SET fee_amount_due = $3,
             fee_status = CASE WHEN $3 > 0 THEN 'due' ELSE 'paid' END,
             updated_at = NOW()
         WHERE institution_id = $1 AND class_id = $2 AND status = 'ACTIVE';`,
        [instId, classId, amount]
      );

      invalidateCache(`students:${instId}`);

      return NextResponse.json({
        success: true,
        updatedCount: updStudents.length,
        message: `Updated dues for ${updStudents.length} students`,
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err: any) {
    console.error('Error in institution fees POST:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Fee operation failed' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
