import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { deleteInstitutionCascade } from '@/lib/institution-deletion';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const res = await query('SELECT * FROM institutions WHERE id = $1', [id]);
    if (!res.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found' },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, institution: res[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Error fetching institution' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json();
    const {
      name,
      location,
      city,
      state,
      contact_email,
      contact_phone,
      plan_id,
      max_student_capacity,
      max_staff_capacity,
      monthly_fee,
      per_student_fee,
      base_fee,
      payment_status,
      next_due_date,
      billing_cycle,
      status,
      notes,
    } = body;

    const res = await query(
      `
      UPDATE institutions
      SET 
        name = COALESCE($1, name),
        location = COALESCE($2, location),
        city = COALESCE($3, city),
        state = COALESCE($4, state),
        contact_email = COALESCE($5, contact_email),
        contact_phone = COALESCE($6, contact_phone),
        plan_id = COALESCE($7, plan_id),
        max_student_capacity = COALESCE($8, max_student_capacity),
        max_staff_capacity = COALESCE($9, max_staff_capacity),
        notes = COALESCE($10, notes),
        monthly_fee = COALESCE($11, monthly_fee),
        per_student_fee = COALESCE($12, per_student_fee),
        base_fee = COALESCE($13, base_fee),
        payment_status = COALESCE($14, payment_status),
        next_due_date = COALESCE($15, next_due_date),
        billing_cycle = COALESCE($16, billing_cycle),
        status = COALESCE($17, status),
        updated_at = NOW()
      WHERE id = $18
      RETURNING *;
    `,
      [
        name ?? null,
        location ?? null,
        city ?? null,
        state ?? null,
        contact_email ?? null,
        contact_phone ?? null,
        plan_id ?? null,
        max_student_capacity !== undefined ? parseInt(max_student_capacity.toString(), 10) : null,
        max_staff_capacity !== undefined ? parseInt(max_staff_capacity.toString(), 10) : null,
        notes ?? null,
        monthly_fee !== undefined ? parseFloat(monthly_fee.toString()) : null,
        per_student_fee !== undefined ? parseFloat(per_student_fee.toString()) : null,
        base_fee !== undefined ? parseFloat(base_fee.toString()) : null,
        payment_status ?? null,
        next_due_date ? new Date(next_due_date).toISOString().split('T')[0] : null,
        billing_cycle ?? null,
        status ?? null,
        id,
      ]
    );

    invalidateCache('api_institutions');
    invalidateCache('api_dashboard');
    invalidateCache(`api_institution_data_${id}`);
    invalidateCache('tenant_ctx_');

    return NextResponse.json({ success: true, institution: res[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Error updating institution' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const result = await deleteInstitutionCascade(id);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to delete institution' },
        { status: result.error?.includes('not found') ? 404 : 500 }
      );
    }
    return NextResponse.json({
      success: true,
      message: `Institution "${result.institution?.name}" and all associated data permanently deleted.`,
      institution: result.institution,
      counts: result.counts,
      totalRecordsDeleted: result.totalRecordsDeleted,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Error deleting institution' },
      { status: 500 }
    );
  }
}
