import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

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
        updated_at = NOW()
      WHERE id = $11
      RETURNING *;
    `,
      [
        name,
        location,
        city,
        state,
        contact_email,
        contact_phone,
        plan_id,
        max_student_capacity,
        max_staff_capacity,
        notes,
        id,
      ]
    );

    return NextResponse.json({ success: true, institution: res[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Error updating institution' },
      { status: 500 }
    );
  }
}
