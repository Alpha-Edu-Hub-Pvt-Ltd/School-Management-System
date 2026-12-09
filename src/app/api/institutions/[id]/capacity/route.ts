import { publicInstitution } from '@/lib/security/institution-response';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSuperAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const body = await request.json();
    const { max_student_capacity, max_staff_capacity } = body;

    const currentRes = await query(
      'SELECT name, max_student_capacity, max_staff_capacity FROM institutions WHERE id = $1',
      [id]
    );

    if (!currentRes.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found' },
        { status: 404 }
      );
    }

    const currentInst = currentRes[0];
    const newStudentCap = max_student_capacity !== undefined ? parseInt(max_student_capacity, 10) : currentInst.max_student_capacity;
    const newStaffCap = max_staff_capacity !== undefined ? parseInt(max_staff_capacity, 10) : currentInst.max_staff_capacity;

    const updated = await query(
      `
      UPDATE institutions 
      SET max_student_capacity = $1, max_staff_capacity = $2, updated_at = NOW()
      WHERE id = $3
      RETURNING *;
    `,
      [newStudentCap, newStaffCap, id]
    );

    // Activity log
    await query(
      `
      INSERT INTO platform_activities (type, title, description, color, institution_id)
      VALUES ($1, $2, $3, $4, $5);
    `,
      [
        'capacity_updated',
        'Capacity limit updated',
        `${currentInst.name}: Students limit -> ${newStudentCap.toLocaleString()}, Staff -> ${newStaffCap.toLocaleString()}`,
        'blue',
        id,
      ]
    );

    // Audit log
    await query(
      `
      INSERT INTO audit_logs (actor_name, actor_email, action, entity, entity_id, details, severity)
      VALUES ($1, $2, $3, $4, $5, $6, $7);
    `,
      [
        'System Administrator',
        'admin@alphaeduhub.com',
        'CAPACITY_UPDATE',
        `Institution: ${currentInst.name}`,
        id,
        `Student capacity set to ${newStudentCap}, Staff capacity set to ${newStaffCap}`,
        'info',
      ]
    );

    return NextResponse.json({ success: true, institution: publicInstitution(updated[0]) });
  } catch (error: any) {
    console.error('Error updating capacity:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update capacity' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
