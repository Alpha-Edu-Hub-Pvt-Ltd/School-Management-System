import { downloadXlsxFromMatrix } from '@/lib/spreadsheet-client';

export interface ClassExportColumnConfig {
  roll_number: boolean;
  full_name: boolean;
  student_code: boolean;
  class_section: boolean;
  student_email: boolean;
  gender: boolean;
  parent_name: boolean;
  parent_phone: boolean;
  attendance_pct: boolean;
  attendance_days: boolean;
  assignments_attempted: boolean;
  fee_status: boolean;
  include_results: boolean;
  result_total_marks: boolean;
  result_percentage: boolean;
  result_grade_pass: boolean;
  result_rank: boolean;
  result_subject_wise: boolean;
  extra_empty_columns?: number;
  extra_empty_labels?: string[];
}

export const DEFAULT_CLASS_EXPORT_COLUMNS: ClassExportColumnConfig = {
  roll_number: true,
  full_name: true,
  student_code: true,
  class_section: false,
  student_email: false,
  gender: false,
  parent_name: false,
  parent_phone: false,
  attendance_pct: true,
  attendance_days: false,
  assignments_attempted: true,
  fee_status: false,
  include_results: false,
  result_total_marks: true,
  result_percentage: true,
  result_grade_pass: true,
  result_rank: false,
  result_subject_wise: false,
  extra_empty_columns: 0,
  extra_empty_labels: [],
};

export interface BuildClassExportInput {
  students: any[];
  classLabel: string;
  assignmentsCount?: number;
  columns: ClassExportColumnConfig;
  selectedExamIds: string[];
  examinations: Array<{ id: string; title: string }>;
  studentExamMarks: Array<{
    student_id: string;
    exam_id: string;
    subject: string;
    obtained_marks?: number | string | null;
    max_marks?: number | string | null;
    percentage?: number | string | null;
    grade?: string | null;
    is_pass?: boolean | null;
    is_absent?: boolean | null;
  }>;
}

export interface ClassExportMatrix {
  headers: string[];
  rows: Array<Record<string, string | number>>;
  matrix: Array<Array<string | number>>;
}

function calcGradeLabel(pct: number): string {
  if (pct >= 91) return 'A1';
  if (pct >= 81) return 'A2';
  if (pct >= 71) return 'B1';
  if (pct >= 61) return 'B2';
  if (pct >= 51) return 'C1';
  if (pct >= 41) return 'C2';
  if (pct >= 33) return 'D';
  return 'E';
}

export function buildClassExportMatrix(input: BuildClassExportInput): ClassExportMatrix {
  const {
    students,
    classLabel,
    assignmentsCount = 0,
    columns,
    selectedExamIds,
    examinations,
    studentExamMarks,
  } = input;

  const sortedStudents = [...(students || [])].sort((a, b) => {
    const ra = Number(a.roll_number || 999999);
    const rb = Number(b.roll_number || 999999);
    if (ra !== rb) return ra - rb;
    return String(a.full_name || '').localeCompare(String(b.full_name || ''));
  });

  const headers: string[] = [];
  if (columns.roll_number) headers.push('Roll No.');
  if (columns.full_name) headers.push('Student Name');
  if (columns.student_code) headers.push('Registration / Code');
  if (columns.class_section) headers.push('Class & Section');
  if (columns.student_email) headers.push('Email');
  if (columns.gender) headers.push('Gender');
  if (columns.parent_name) headers.push('Parent / Guardian');
  if (columns.parent_phone) headers.push('Parent Phone');
  if (columns.attendance_pct) headers.push('Attendance %');
  if (columns.attendance_days) headers.push('Present / Total Days');
  if (columns.assignments_attempted) headers.push('Assignments Attempted');
  if (columns.fee_status) headers.push('Fee Status');

  const activeExams =
    columns.include_results && selectedExamIds.length > 0
      ? (examinations || []).filter((e) => selectedExamIds.includes(String(e.id)))
      : [];

  // Precompute per-exam summaries, subjects, and ranks
  const examSubjectsMap = new Map<string, string[]>();
  const studentExamStats = new Map<
    string,
    {
      obtained: number;
      max: number;
      pct: number;
      hasMarks: boolean;
      allPass: boolean;
      subjectMap: Map<string, string>;
      rank?: number;
    }
  >();

  for (const exam of activeExams) {
    const eid = String(exam.id);
    const examMarks = (studentExamMarks || []).filter((m) => String(m.exam_id) === eid);
    const subjectsSet = new Set<string>();
    const rankList: Array<{ sid: string; pct: number; obtained: number }> = [];

    for (const stu of sortedStudents) {
      const sid = String(stu.id);
      const stuMarks = examMarks.filter((m) => String(m.student_id) === sid);
      let obtained = 0;
      let max = 0;
      let allPass = true;
      const subjectMap = new Map<string, string>();

      for (const mk of stuMarks) {
        const subName = String(mk.subject || '').trim();
        if (subName) subjectsSet.add(subName);
        if (mk.is_absent) {
          allPass = false;
          if (subName) subjectMap.set(subName, 'AB');
          max += Number(mk.max_marks || 0);
        } else {
          const obt = Number(mk.obtained_marks || 0);
          const mx = Number(mk.max_marks || 0);
          obtained += obt;
          max += mx;
          if (mk.is_pass === false) allPass = false;
          if (subName) subjectMap.set(subName, mx > 0 ? `${obt}/${mx}` : `${obt}`);
        }
      }

      const pct = max > 0 ? Math.round((obtained / max) * 1000) / 10 : 0;
      const hasMarks = stuMarks.length > 0;
      if (hasMarks) {
        rankList.push({ sid, pct, obtained });
      }
      studentExamStats.set(`${sid}::${eid}`, {
        obtained,
        max,
        pct,
        hasMarks,
        allPass: hasMarks ? allPass : false,
        subjectMap,
      });
    }

    rankList.sort((a, b) => (b.pct !== a.pct ? b.pct - a.pct : b.obtained - a.obtained));
    rankList.forEach((entry, idx) => {
      const st = studentExamStats.get(`${entry.sid}::${eid}`);
      if (st) st.rank = idx + 1;
    });

    examSubjectsMap.set(eid, Array.from(subjectsSet).sort());
  }

  for (const exam of activeExams) {
    const eid = String(exam.id);
    const prefix = activeExams.length > 1 ? `${exam.title} - ` : '';
    if (columns.result_subject_wise) {
      const subs = examSubjectsMap.get(eid) || [];
      for (const sub of subs) {
        headers.push(`${prefix}${sub}`);
      }
    }
    if (columns.result_total_marks) headers.push(`${prefix}Marks (Obt/Max)`);
    if (columns.result_percentage) headers.push(`${prefix}Result %`);
    if (columns.result_grade_pass) headers.push(`${prefix}Grade / Result`);
    if (columns.result_rank) headers.push(`${prefix}Rank`);
  }

  const extraEmptyCount = Math.max(0, Math.min(10, Math.floor(Number(columns.extra_empty_columns) || 0)));
  const extraEmptyHeaders = Array.from({ length: extraEmptyCount }, (_, idx) =>
    String(columns.extra_empty_labels?.[idx] ?? '').trim()
  );

  // Fallback: if somehow zero columns checked and zero extra columns, keep Student Name so export isn't blank
  const noMainCols = headers.length === 0;
  if (noMainCols && extraEmptyCount === 0) {
    headers.push('Student Name');
  }
  headers.push(...extraEmptyHeaders);

  const rows: Array<Record<string, string | number>> = [];
  const matrix: Array<Array<string | number>> = [];

  for (const stu of sortedStudents) {
    const rowObj: Record<string, string | number> = {};
    const rowArr: Array<string | number> = [];
    const pushVal = (colHeader: string, val: string | number) => {
      rowObj[colHeader] = val;
      rowArr.push(val);
    };

    if (noMainCols && extraEmptyCount === 0) {
      pushVal('Student Name', stu.full_name || 'Student');
    } else {
      if (columns.roll_number) pushVal('Roll No.', stu.roll_number ?? '—');
      if (columns.full_name) pushVal('Student Name', stu.full_name || '—');
      if (columns.student_code) pushVal('Registration / Code', stu.student_code || '—');
      if (columns.class_section) pushVal('Class & Section', classLabel || `${stu.class_grade || ''}-${stu.section || ''}`);
      if (columns.student_email) pushVal('Email', stu.student_email || '—');
      if (columns.gender) pushVal('Gender', stu.gender || '—');
      if (columns.parent_name) pushVal('Parent / Guardian', stu.parent_name || '—');
      if (columns.parent_phone) pushVal('Parent Phone', stu.parent_phone || '—');

      if (columns.attendance_pct) {
        const pct = stu.attendance_metrics?.percentage;
        pushVal('Attendance %', pct !== null && pct !== undefined ? `${pct}%` : '—');
      }
      if (columns.attendance_days) {
        const att = stu.attendance_metrics;
        pushVal(
          'Present / Total Days',
          att && att.total_days > 0 ? `${att.present_days}/${att.total_days}` : '—'
        );
      }
      if (columns.assignments_attempted) {
        const attempted = stu.assignment_metrics?.attempted_count || 0;
        pushVal('Assignments Attempted', assignmentsCount > 0 ? `${attempted}/${assignmentsCount}` : attempted || '—');
      }
      if (columns.fee_status) {
        const due = Number(stu.fee_amount_due || 0);
        const status = stu.fee_status ? String(stu.fee_status).toUpperCase() : '—';
        pushVal('Fee Status', due > 0 ? `${status} (Due ₹${due.toLocaleString('en-IN')})` : status);
      }

      for (const exam of activeExams) {
        const eid = String(exam.id);
        const prefix = activeExams.length > 1 ? `${exam.title} - ` : '';
        const stat = studentExamStats.get(`${stu.id}::${eid}`);

        if (columns.result_subject_wise) {
          const subs = examSubjectsMap.get(eid) || [];
          for (const sub of subs) {
            pushVal(`${prefix}${sub}`, stat?.subjectMap.get(sub) || '—');
          }
        }
        if (columns.result_total_marks) {
          pushVal(`${prefix}Marks (Obt/Max)`, stat?.hasMarks ? `${stat.obtained}/${stat.max}` : '—');
        }
        if (columns.result_percentage) {
          pushVal(`${prefix}Result %`, stat?.hasMarks ? `${stat.pct}%` : '—');
        }
        if (columns.result_grade_pass) {
          pushVal(
            `${prefix}Grade / Result`,
            stat?.hasMarks ? `${calcGradeLabel(stat.pct)} (${stat.allPass ? 'PASS' : 'NEEDS WORK'})` : '—'
          );
        }
        if (columns.result_rank) {
          pushVal(`${prefix}Rank`, stat?.rank ? `#${stat.rank}` : '—');
        }
      }

      for (let idx = 0; idx < extraEmptyCount; idx++) {
        const label = extraEmptyHeaders[idx] || `Extra Column ${idx + 1}`;
        rowObj[label] = '';
        rowArr.push('');
      }
    }

    rows.push(rowObj);
    matrix.push(rowArr);
  }

  return { headers, rows, matrix };
}

export function downloadClassExportXlsx(params: {
  exportData: ClassExportMatrix;
  classLabel: string;
  institutionName?: string;
}) {
  const { exportData, classLabel, institutionName } = params;
  const safeSheetName = String(classLabel || 'Class Roster')
    .replace(/[:\\/?*\[\]]/g, '-')
    .slice(0, 31);
  const safeFile = `${institutionName ? `${institutionName.replace(/\s+/g, '_')}_` : ''}${String(classLabel || 'Class').replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  downloadXlsxFromMatrix({
    sheetName: safeSheetName || 'Class Sheet',
    headers: exportData.headers,
    matrix: exportData.matrix,
    fileName: safeFile,
  });
}

function escapeHtml(text: string | number): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadClassExportPdf(params: {
  exportData: ClassExportMatrix;
  classLabel: string;
  institutionName?: string;
  subtitle?: string;
}) {
  if (typeof document === 'undefined') return;
  const { exportData, classLabel, institutionName = '', subtitle = '' } = params;
  const landscape = exportData.headers.length > 6;

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(classLabel)} - Class Sheet</title>
<style>
  @page { size: ${landscape ? 'landscape' : 'portrait'}; margin: 14mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; font-size: 11px; }
  .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
  .title { font-size: 16px; font-weight: 700; margin: 0; }
  .sub { font-size: 11px; color: #475569; margin-top: 3px; }
  .meta { text-align: right; font-size: 10px; color: #475569; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { background: #f1f5f9; color: #0f172a; text-align: left; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.03em; padding: 7px 8px; border: 1px solid #cbd5e1; }
  td { padding: 6px 8px; border: 1px solid #e2e8f0; vertical-align: middle; }
  tr:nth-child(even) td { background: #f8fafc; }
  .footer { margin-top: 14px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">${institutionName ? `${escapeHtml(institutionName)} — ` : ''}${escapeHtml(classLabel)}</h1>
      <div class="sub">${escapeHtml(subtitle || `${exportData.matrix.length} Students • Class Report`)}</div>
    </div>
    <div class="meta">
      Generated: ${escapeHtml(new Date().toLocaleString())}<br/>
      Columns: ${exportData.headers.length}
    </div>
  </div>
  <table>
    <thead>
      <tr>${exportData.headers.map((h) => `<th>${h ? escapeHtml(h) : '&nbsp;'}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${
        exportData.matrix.length === 0
          ? `<tr><td colspan="${exportData.headers.length}" style="text-align:center;color:#64748b;padding:18px;">No active students in this class.</td></tr>`
          : exportData.matrix
              .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
              .join('')
      }
    </tbody>
  </table>
  <div class="footer">
    <span>Academic Records</span>
    <span>Total Rows: ${exportData.matrix.length}</span>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 1000);
    }
  }, 200);
}
