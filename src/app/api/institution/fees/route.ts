import { FeePaymentError, recordInstitutionalPayment } from '@/services/fee-engine.service';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { syncClassFeeStructureToStudents, computeFeeStatus } from '@/lib/feeSync';
import { dispatchFeeConfirmationPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (actor.role === 'student' || actor.role === 'parent') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    const auth = await authorizeRequest(request, {
      actor,
      module: 'finance',
      permission: 'finance:view',
    });
    if (!auth.ok) return auth.response;
    const instId = auth.tenantId;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'A valid institution context is required.' }, { status: 400 });
    }

    const cacheKey = `api_institution_fees_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
      const [feeStructures, receipts, students, classes] = await Promise.all([
        query(
          `SELECT fs.*, c.class_label, c.section
           FROM institutional_fee_structures fs
           LEFT JOIN institutional_classes c ON c.id = fs.class_id
           WHERE fs.institution_id = $1
           ORDER BY fs.class_grade ASC, fs.academic_year DESC;`,
          [instId]
        ),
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
        ),
        query(
          `SELECT id, student_code, full_name, class_id, class_grade, section, roll_number,
                  fee_status, fee_amount_due, fee_amount_paid, status
           FROM institutional_students
           WHERE deleted_at IS NULL AND institution_id = $1 AND status = 'active'
           ORDER BY class_grade ASC NULLS LAST, section ASC NULLS LAST, full_name ASC;`,
          [instId]
        ),
        query(
          `SELECT id, class_grade, section, class_label, academic_year
           FROM institutional_classes
           WHERE institution_id = $1 AND is_active = true
           ORDER BY class_grade ASC, section ASC;`,
          [instId]
        ),
      ]);

      const paidByStudent = new Map<string, number>();
      for (const r of receipts || []) {
        const st = String(r.payment_status || 'PAID').toUpperCase();
        if (st === 'FAILED' || st === 'PENDING' || !r.student_id) continue;
        paidByStudent.set(r.student_id, (paidByStudent.get(r.student_id) || 0) + Number(r.amount_paid || 0));
      }

      const structureByClassId = new Map<string, number>();
      const structureByGrade = new Map<string, number>();
      for (const fs of feeStructures || []) {
        const total = Number(fs.total_annual_fee || 0);
        if (fs.class_id && !structureByClassId.has(fs.class_id)) {
          structureByClassId.set(fs.class_id, total);
        }
        const gradeKey = String(fs.class_grade || '').trim().toLowerCase();
        if (gradeKey && !structureByGrade.has(gradeKey)) {
          structureByGrade.set(gradeKey, total);
        }
      }

      const reconciledStudents = (students || []).map((s: any) => {
        const dbPaid = Number(s.fee_amount_paid || 0);
        const receiptPaid = paidByStudent.get(s.id) || 0;
        const paid = Math.max(dbPaid, receiptPaid);
        const gradeKey = String(s.class_grade || '').trim().toLowerCase();
        const structureTotal =
          (s.class_id && structureByClassId.has(s.class_id)
            ? structureByClassId.get(s.class_id)!
            : null) ??
          (gradeKey && structureByGrade.has(gradeKey) ? structureByGrade.get(gradeKey)! : null);
        const due =
          structureTotal !== null && structureTotal > 0
            ? Math.max(0, structureTotal - paid)
            : Math.max(0, Number(s.fee_amount_due || 0) - Math.max(0, paid - dbPaid));
        const feeStatus = computeFeeStatus({ feeAmountDue: due, feeAmountPaid: paid });
        return {
          ...s,
          fee_amount_paid: paid,
          fee_amount_due: due,
          fee_status: feeStatus,
        };
      });

      const totalCollected = reconciledStudents.reduce(
        (sum: number, s: any) => sum + Number(s.fee_amount_paid || 0),
        0
      );
      const totalDue = reconciledStudents.reduce(
        (sum: number, s: any) => sum + Number(s.fee_amount_due || 0),
        0
      );
      const paidCount = reconciledStudents.filter(
        (s: any) => String(s.fee_status || '').toLowerCase() === 'paid' && Number(s.fee_amount_due || 0) <= 0
      ).length;
      const dueCount = reconciledStudents.filter(
        (s: any) => Number(s.fee_amount_due || 0) > 0 || String(s.fee_status || '').toLowerCase() !== 'paid'
      ).length;

      return {
        success: true,
        feeStructures: feeStructures || [],
        receipts: receipts || [],
        students: reconciledStudents,
        classes: classes || [],
        summary: {
          totalCollected,
          totalDue,
          paidCount,
          dueCount,
          receiptsCount: (receipts || []).length,
        },
      };
    });

    return NextResponse.json(payload, {
      headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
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
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (actor.role === 'student' || actor.role === 'parent') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    const auth = await authorizeRequest(request, {
      actor,
      module: 'finance',
      permission: ['finance:create', 'finance:edit'],
      mode: 'any',
    });
    if (!auth.ok) return auth.response;
    const instId = auth.tenantId;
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
      const title = String(body.title || 'Fee Payment').trim();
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

      if (studentId && !isValidUUID(studentId)) {
        return NextResponse.json({ success: false, error: 'Invalid student ID' }, { status: 400 });
      }
      const result = await recordInstitutionalPayment({
        tenantId: instId, studentId, studentCode, amount: amountPaid, paymentMode, transactionId,
        title, term: term || null, breakdown,
      });

      await dispatchFeeConfirmationPush({
        institutionId: instId,
        studentId: result?.receipt?.student_id || studentId,
        amountPaid,
        receiptNumber: result?.receipt?.receipt_number,
      });

      invalidateCache('api_institution_fees');
      invalidateCache('api_institution_students');
      invalidateCache(`api_institution_students_${instId}`);
      invalidateCache(`students:${instId}`);
      invalidateCache('api_institution_classes');
      invalidateCache(`api_institution_classes_${instId}`);
      invalidateCache('api_institution_data');
      invalidateCache('api_dashboard');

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
      );
      const academicYear = String(
        body.academic_year || instRows[0]?.current_academic_year || cls.academic_year || ''
      ).trim();
      if (!academicYear) {
        return NextResponse.json({ success: false, error: 'Academic year is required and is not configured for this institution or class.' }, { status: 409 });
      }
      const rawFees = [body.tuition_fee, body.development_fee, body.laboratory_fee, body.library_fee, body.sports_activity_fee];
      if (rawFees.some((value) => value === undefined || value === null || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0)) {
        return NextResponse.json({ success: false, error: 'All fee components must be supplied as valid non-negative amounts.' }, { status: 400 });
      }
      const [tuitionFee, developmentFee, laboratoryFee, libraryFee, sportsFee] = rawFees.map(Number);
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

      const shouldSync = body.apply_to_students !== false;
      const syncRes = shouldSync
        ? await syncClassFeeStructureToStudents({
            instId,
            classId,
            classGrade: cls.class_grade,
            totalAnnualFee: totalAnnual,
          })
        : { updatedStudentIds: [], updatedCount: 0 };

      invalidateCache('api_institution_fees');
      invalidateCache('api_institution_students');
      invalidateCache(`api_institution_students_${instId}`);
      invalidateCache(`students:${instId}`);
      invalidateCache('api_institution_classes');
      invalidateCache(`api_institution_classes_${instId}`);
      invalidateCache('api_institution_data');
      invalidateCache('api_dashboard');

      return NextResponse.json({
        success: true,
        feeStructure: structure,
        syncedStudents: syncRes.updatedCount,
      });
    }

    if (action === 'apply_class_dues') {
      const classId = body.class_id;
      const amount = Number(body.amount);
      if (!classId || !isValidUUID(classId) || body.amount === undefined || body.amount === null || isNaN(amount) || amount < 0) {
        return NextResponse.json({ success: false, error: 'Valid class and fee amount required' }, { status: 400 });
      }

      const clsRows = await query(
        `SELECT id, class_grade FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [classId, instId]
      );
      if (clsRows.length === 0) {
        return NextResponse.json({ success: false, error: 'Class not found' }, { status: 404 });
      }

      const syncRes = await syncClassFeeStructureToStudents({
        instId,
        classId,
        classGrade: clsRows[0].class_grade,
        totalAnnualFee: amount,
      });

      invalidateCache('api_institution_fees');
      invalidateCache('api_institution_students');
      invalidateCache(`api_institution_students_${instId}`);
      invalidateCache(`students:${instId}`);
      invalidateCache('api_institution_classes');
      invalidateCache(`api_institution_classes_${instId}`);
      invalidateCache('api_institution_data');
      invalidateCache('api_dashboard');

      return NextResponse.json({
        success: true,
        updatedCount: syncRes.updatedCount,
        message: `Updated dues for ${syncRes.updatedCount} students`,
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
