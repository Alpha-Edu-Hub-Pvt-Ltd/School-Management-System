import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

const STANDARD_CBSE_BANDS = [
  { grade: 'A1', min_pct: 91, max_pct: 100, point: 10, description: 'Outstanding' },
  { grade: 'A2', min_pct: 81, max_pct: 90, point: 9, description: 'Excellent' },
  { grade: 'B1', min_pct: 71, max_pct: 80, point: 8, description: 'Very Good' },
  { grade: 'B2', min_pct: 61, max_pct: 70, point: 7, description: 'Good' },
  { grade: 'C1', min_pct: 51, max_pct: 60, point: 6, description: 'Fair' },
  { grade: 'C2', min_pct: 41, max_pct: 50, point: 5, description: 'Average' },
  { grade: 'D', min_pct: 33, max_pct: 40, point: 4, description: 'Pass' },
  { grade: 'E1', min_pct: 21, max_pct: 32, point: 0, description: 'Essential Repeat' },
  { grade: 'E2', min_pct: 0, max_pct: 20, point: 0, description: 'Unsatisfactory' },
];

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        scales: [],
        defaultTemplate: STANDARD_CBSE_BANDS,
      });
    }

    const scales = await query(
      `SELECT id, institution_id, scale_name, is_default, pass_percentage, grades, created_at
       FROM institutional_grading_scales
       WHERE institution_id = $1
       ORDER BY is_default DESC, created_at DESC;`,
      [instId]
    );

    return NextResponse.json({
      success: true,
      scales: scales || [],
      defaultTemplate: STANDARD_CBSE_BANDS,
    });
  } catch (error: any) {
    console.error('Error fetching grading scales:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch grading scales' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Active institution required' }, { status: 400 });
    }

    const body = await request.json();
    const {
      id,
      scale_name = 'CBSE 9-Point Scale',
      is_default = true,
      pass_percentage = 33,
      grades = STANDARD_CBSE_BANDS,
    } = body;

    if (!scale_name || !String(scale_name).trim()) {
      return NextResponse.json({ success: false, error: 'Scale name is required' }, { status: 400 });
    }

    if (!Array.isArray(grades) || grades.length === 0) {
      return NextResponse.json({ success: false, error: 'At least one grade band is required' }, { status: 400 });
    }

    if (is_default) {
      await query(
        `UPDATE institutional_grading_scales SET is_default = false WHERE institution_id = $1;`,
        [instId]
      ).catch(() => {});
    }

    let savedRow: any = null;
    if (id) {
      const updated = await query(
        `UPDATE institutional_grading_scales
         SET scale_name = $1, is_default = $2, pass_percentage = $3, grades = $4::jsonb
         WHERE id = $5 AND institution_id = $6
         RETURNING *;`,
        [scale_name.trim(), Boolean(is_default), Number(pass_percentage) || 33, JSON.stringify(grades), id, instId]
      );
      savedRow = updated[0];
    } else {
      const inserted = await query(
        `INSERT INTO institutional_grading_scales (institution_id, scale_name, is_default, pass_percentage, grades)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         RETURNING *;`,
        [instId, scale_name.trim(), Boolean(is_default), Number(pass_percentage) || 33, JSON.stringify(grades)]
      );
      savedRow = inserted[0];
    }

    invalidateCache('api_institution_results_');
    invalidateCache('api_institution_exams_');

    return NextResponse.json({
      success: true,
      scale: savedRow,
      message: `Grading scale "${scale_name}" saved successfully.`,
    });
  } catch (error: any) {
    console.error('Error saving grading scale:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save grading scale' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Scale ID is required' }, { status: 400 });
    }

    await query(
      `DELETE FROM institutional_grading_scales WHERE id = $1 AND institution_id = $2;`,
      [id, instId]
    );

    invalidateCache('api_institution_results_');
    return NextResponse.json({ success: true, message: 'Grading scale deleted.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
