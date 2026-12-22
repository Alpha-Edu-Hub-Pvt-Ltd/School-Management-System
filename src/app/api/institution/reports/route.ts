import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

function escapeCSV(val: any): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCSV(headers: string[], rows: any[][]): string {
  return [
    headers.map(escapeCSV).join(','),
    ...rows.map((r) => r.map(escapeCSV).join(',')),
  ].join('\n');
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'summary';
    const format = searchParams.get('format') || 'json';

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'A valid institution context is required.' }, { status: 400 });
    }

    const NON_FINANCIAL_REPORT_TYPES = new Set(['rosters', 'attendance', 'results', 'subject_analytics']);
    if (auth.actor.role === 'accountant' && NON_FINANCIAL_REPORT_TYPES.has(type)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Accountants may only access financial reports.' },
        { status: 403 }
      );
    }

    if (type === 'rosters') {
      const rows = await query(
        `SELECT s.student_code, s.full_name, s.student_email, s.class_grade, s.section, s.roll_number,
                s.parent_name, s.parent_phone, s.fee_status, s.fee_amount_due, s.attendance_percentage
         FROM institutional_students s
         WHERE s.deleted_at IS NULL AND s.institution_id = $1 AND s.status = 'active'
         ORDER BY s.class_grade ASC NULLS LAST, s.section ASC NULLS LAST, s.roll_number ASC NULLS LAST, s.full_name ASC;`,
        [instId]
      );

      if (format === 'csv') {
        const csv = toCSV(
          ['Student Code', 'Full Name', 'Email', 'Class', 'Section', 'Roll #', 'Parent Name', 'Parent Phone', 'Fee Status', 'Due (INR)', 'Attendance %'],
          rows.map((r: any) => [
            r.student_code, r.full_name, r.student_email || '', r.class_grade || 'Unassigned',
            r.section || '', r.roll_number || '', r.parent_name, r.parent_phone,
            r.fee_status, r.fee_amount_due ?? '', r.attendance_percentage ?? '',
          ])
        );
        return new NextResponse(csv, {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="class_rosters.csv"',
          },
        });
      }
      return NextResponse.json({ success: true, rows });
    }

    if (type === 'attendance') {
      const rows = await query(
        `SELECT s.student_code, s.full_name, s.class_grade, s.section, s.roll_number,
                COUNT(ar.id) FILTER (WHERE UPPER(ar.status) IN ('PRESENT', 'ABSENT', 'LEAVE'))::int AS total_days,
                COUNT(ar.id) FILTER (WHERE UPPER(ar.status) = 'PRESENT')::int AS present_days,
                COUNT(ar.id) FILTER (WHERE UPPER(ar.status) = 'ABSENT')::int AS absent_days,
                COUNT(ar.id) FILTER (WHERE UPPER(ar.status) = 'LEAVE')::int AS leave_days,
                COALESCE(s.attendance_percentage, 0) AS attendance_percentage
         FROM institutional_students s
         LEFT JOIN institutional_attendance_records ar
           ON ar.institution_id = s.institution_id AND (ar.student_id = s.id OR ar.student_code = s.student_code)
         WHERE s.institution_id = $1 AND s.status = 'active'
         GROUP BY s.id
         ORDER BY s.class_grade ASC NULLS LAST, s.section ASC NULLS LAST, s.full_name ASC;`,
        [instId]
      );

      if (format === 'csv') {
        const csv = toCSV(
          ['Student Code', 'Full Name', 'Class', 'Section', 'Roll #', 'Working Days', 'Present', 'Absent', 'Leave', 'Attendance %'],
          rows.map((r: any) => [
            r.student_code, r.full_name, r.class_grade || 'Unassigned', r.section || '',
            r.roll_number || '', r.total_days, r.present_days, r.absent_days, r.leave_days, r.attendance_percentage,
          ])
        );
        return new NextResponse(csv, {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="attendance_summary.csv"',
          },
        });
      }
      return NextResponse.json({ success: true, rows });
    }

    if (type === 'results') {
      const rows = await query(
        `SELECT e.title as exam_title, e.academic_year, m.student_code, m.student_name,
                m.class_grade, m.section, m.roll_number, m.subject, m.marks_obtained,
                m.max_marks, m.passing_marks, m.percentage, m.grade, m.is_pass, m.status
         FROM institutional_exam_marks m
         JOIN institutional_examinations e ON e.id = m.exam_id
         WHERE m.institution_id = $1
         ORDER BY e.created_at DESC, m.class_grade ASC, m.section ASC, m.student_name ASC, m.subject ASC;`,
        [instId]
      );

      if (format === 'csv') {
        const csv = toCSV(
          ['Exam', 'Session', 'Code', 'Student', 'Class', 'Section', 'Roll #', 'Subject', 'Obtained', 'Max', 'Pass', '%', 'Grade', 'Passed', 'Status'],
          rows.map((r: any) => [
            r.exam_title, r.academic_year, r.student_code, r.student_name,
            r.class_grade, r.section, r.roll_number || '', r.subject,
            r.marks_obtained ?? '', r.max_marks, r.passing_marks, r.percentage ?? '',
            r.grade || '', r.is_pass ? 'PASS' : 'FAIL', r.status,
          ])
        );
        return new NextResponse(csv, {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="exam_results.csv"',
          },
        });
      }
      return NextResponse.json({ success: true, rows });
    }

    if (type === 'subject_analytics') {
      const analytics = await query(
        `SELECT COALESCE(s.id::text, LOWER(TRIM(m.subject))) AS subject_key,
                COALESCE(s.name, m.subject) AS subject_name,
                COALESCE(s.code, '') AS subject_code,
                COUNT(DISTINCT m.class_grade || '-' || m.section)::int AS sections_count,
                COUNT(m.id)::int AS evaluated_count,
                COUNT(m.id) FILTER (WHERE m.is_pass = true AND COALESCE(m.is_absent, false) = false)::int AS passed_count,
                ROUND(AVG(COALESCE(m.percentage, 0)) FILTER (WHERE COALESCE(m.is_absent, false) = false), 1) AS avg_percentage,
                MAX(COALESCE(m.percentage, 0)) FILTER (WHERE COALESCE(m.is_absent, false) = false) AS highest_percentage
         FROM institutional_exam_marks m
         LEFT JOIN institutional_subjects s ON s.id = m.subject_id
         WHERE m.institution_id = $1 AND m.status = 'published'
         GROUP BY COALESCE(s.id::text, LOWER(TRIM(m.subject))), COALESCE(s.name, m.subject), COALESCE(s.code, '')
         ORDER BY avg_percentage DESC NULLS LAST, subject_name ASC;`,
        [instId]
      );

      return NextResponse.json({
        success: true,
        subjects: (analytics || []).map((row: any) => ({
          ...row,
          pass_rate:
            Number(row.evaluated_count) > 0
              ? Math.round((Number(row.passed_count) / Number(row.evaluated_count)) * 1000) / 10
              : 0,
        })),
      });
    }

    const [rostersCnt, attCnt, resultsCnt, receiptsCnt] = await Promise.all([
      query(`SELECT COUNT(*)::int AS c FROM institutional_students WHERE deleted_at IS NULL AND institution_id = $1 AND status = 'active';`, [instId]),
      query(`SELECT COUNT(*)::int AS c FROM institutional_attendance_records WHERE institution_id = $1;`, [instId]),
      query(`SELECT COUNT(*)::int AS c FROM institutional_exam_marks WHERE institution_id = $1;`, [instId]),
      query(`SELECT COUNT(*)::int AS c FROM institutional_fee_receipts WHERE institution_id = $1;`, [instId]),
    ]);

    return NextResponse.json({
      success: true,
      counts: {
        rosters: rostersCnt[0]?.c || 0,
        attendance: attCnt[0]?.c || 0,
        results: resultsCnt[0]?.c || 0,
        receipts: receiptsCnt[0]?.c || 0,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Reports query failed' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
