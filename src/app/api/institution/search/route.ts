import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
      allowAdmissions: true,
      allowExamController: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, classes: [], students: [], faculty: [] });
    }

    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim();
    const like = `%${q}%`;

    const [classes, students, faculty] = await Promise.all([
      query(
        `SELECT id, class_grade, section, class_label, room_number
         FROM institutional_classes
         WHERE institution_id = $1
           AND ($2 = '' OR class_grade ILIKE $3 OR section ILIKE $3 OR COALESCE(class_label, '') ILIKE $3 OR COALESCE(room_number, '') ILIKE $3)
         ORDER BY class_grade ASC, section ASC
         LIMIT 8;`,
        [instId, q, like]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, student_code, full_name, class_grade, section, roll_number
         FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL
           AND ($2 = '' OR full_name ILIKE $3 OR student_code ILIKE $3 OR COALESCE(class_grade, '') ILIKE $3)
         ORDER BY full_name ASC
         LIMIT 8;`,
        [instId, q, like]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, staff_code, full_name, designation, department
         FROM institutional_staff
         WHERE institution_id = $1
           AND status = 'active'
           AND ($2 = '' OR full_name ILIKE $3 OR staff_code ILIKE $3 OR COALESCE(designation, '') ILIKE $3)
         ORDER BY full_name ASC
         LIMIT 8;`,
        [instId, q, like]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return NextResponse.json({
      success: true,
      classes,
      students,
      faculty,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Search failed' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
