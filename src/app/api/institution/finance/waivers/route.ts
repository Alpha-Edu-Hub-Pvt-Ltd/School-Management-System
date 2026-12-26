import { NextResponse } from 'next/server';
import { query, getDbPool, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { computeFeeStatus } from '@/lib/feeSync';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const [waivers, students] = await Promise.all([
      query(
        `SELECT id, student_id, student_code, student_name, class_grade, waiver_type,
                title, amount, academic_year, status, reason, applied_by_name,
                applied_at, created_at
         FROM institutional_fee_waivers
         WHERE institution_id = $1
         ORDER BY applied_at DESC, created_at DESC
         LIMIT 200;`,
        [instId]
      ),
      query(
        `SELECT id, student_code, full_name, class_grade, section,
                COALESCE(fee_amount_paid, 0)::numeric AS fee_amount_paid,
                COALESCE(fee_amount_due, 0)::numeric AS fee_amount_due,
                fee_status
         FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1
         ORDER BY COALESCE(fee_amount_due, 0) DESC, full_name ASC
         LIMIT 300;`,
        [instId]
      ),
    ]);

    return NextResponse.json({
      success: true,
      waivers: waivers.map((w: any) => ({ ...w, amount: Number(w.amount || 0) })),
      students: students.map((s: any) => ({
        ...s,
        fee_amount_paid: Number(s.fee_amount_paid || 0),
        fee_amount_due: Number(s.fee_amount_due || 0),
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load fee waivers' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
    });
    if (!auth.ok) return auth.response;
    const { instId, actor } = auth;

    const body = await request.json();
    const studentId = String(body.student_id || '').trim();
    const waiverType = String(body.waiver_type || 'MERIT').trim().toUpperCase();
    const title = String(body.title || '').trim();
    const amount = Number(body.amount);
    const reason = String(body.reason || '').trim() || null;

    if (!isValidUUID(studentId) || !title || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Student, concession title, and positive waiver amount are required.' },
        { status: 400 }
      );
    }

    const client = await getDbPool().connect();
    try {
      await client.query('BEGIN');

      const stuRes = await client.query(
        `SELECT id, student_code, full_name, class_grade, COALESCE(fee_amount_paid, 0) AS paid, COALESCE(fee_amount_due, 0) AS due
         FROM institutional_students
         WHERE id = $1 AND institution_id = $2 AND deleted_at IS NULL
         FOR UPDATE;`,
        [studentId, instId]
      );
      if (stuRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return NextResponse.json({ success: false, error: 'Student record not found.' }, { status: 404 });
      }

      const stu = stuRes.rows[0];
      const currentDue = Number(stu.due || 0);
      const currentPaid = Number(stu.paid || 0);
      const nextDue = Math.max(0, currentDue - amount);
      const nextStatus = computeFeeStatus({ feeAmountPaid: currentPaid, feeAmountDue: nextDue });

      const waiverRes = await client.query(
        `INSERT INTO institutional_fee_waivers (
           institution_id, student_id, student_code, student_name, class_grade,
           waiver_type, title, amount, status, reason, applied_by, applied_by_name
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'APPLIED', $9, $10, $11)
         RETURNING *;`,
        [
          instId,
          stu.id,
          stu.student_code,
          stu.full_name,
          stu.class_grade || null,
          waiverType,
          title,
          amount,
          reason,
          isValidUUID(actor.userId) ? actor.userId : null,
          actor.name || actor.email,
        ]
      );

      await client.query(
        `UPDATE institutional_students
         SET fee_amount_due = $1, fee_status = $2, updated_at = NOW()
         WHERE id = $3 AND institution_id = $4;`,
        [nextDue, nextStatus, stu.id, instId]
      );

      await client.query('COMMIT');

      invalidateCache('api_institution_students_');
      invalidateCache('api_institution_fees_');
      invalidateCache('api_institution_data_');
      invalidateCache('api_mobile_bundle_student_');

      return NextResponse.json({
        success: true,
        waiver: { ...waiverRes.rows[0], amount: Number(waiverRes.rows[0].amount || 0) },
        updatedStudentBalance: { fee_amount_due: nextDue, fee_status: nextStatus },
      });
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to apply fee waiver' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const body = await request.json();
    const id = String(body.id || '').trim();
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid waiver ID is required.' }, { status: 400 });
    }

    const client = await getDbPool().connect();
    try {
      await client.query('BEGIN');

      const wRes = await client.query(
        `SELECT * FROM institutional_fee_waivers WHERE id = $1 AND institution_id = $2 FOR UPDATE;`,
        [id, instId]
      );
      if (wRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return NextResponse.json({ success: false, error: 'Waiver record not found.' }, { status: 404 });
      }
      const w = wRes.rows[0];
      if (w.status === 'REVOKED') {
        await client.query('ROLLBACK');
        return NextResponse.json({ success: true, alreadyRevoked: true });
      }

      const stuRes = await client.query(
        `SELECT COALESCE(fee_amount_paid, 0) AS paid, COALESCE(fee_amount_due, 0) AS due
         FROM institutional_students
         WHERE id = $1 AND institution_id = $2 AND deleted_at IS NULL
         FOR UPDATE;`,
        [w.student_id, instId]
      );
      if (stuRes.rows[0]) {
        const nextDue = Number(stuRes.rows[0].due || 0) + Number(w.amount || 0);
        const nextStatus = computeFeeStatus({
          feeAmountPaid: Number(stuRes.rows[0].paid || 0),
          feeAmountDue: nextDue,
        });
        await client.query(
          `UPDATE institutional_students SET fee_amount_due = $1, fee_status = $2, updated_at = NOW()
           WHERE id = $3 AND institution_id = $4;`,
          [nextDue, nextStatus, w.student_id, instId]
        );
      }

      await client.query(
        `UPDATE institutional_fee_waivers SET status = 'REVOKED', updated_at = NOW() WHERE id = $1 AND institution_id = $2;`,
        [id, instId]
      );

      await client.query('COMMIT');
      invalidateCache('api_institution_students_');
      invalidateCache('api_institution_fees_');
      invalidateCache('api_institution_data_');
      invalidateCache('api_mobile_bundle_student_');

      return NextResponse.json({ success: true });
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to revoke fee waiver' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
