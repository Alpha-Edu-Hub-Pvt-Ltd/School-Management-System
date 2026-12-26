'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadXlsxFromMatrix } from '@/lib/spreadsheet-client';

export interface StudentExportColumnConfig {
  roll_number: boolean;
  full_name: boolean;
  student_code: boolean;
  class_section: boolean;
  gender: boolean;
  dob: boolean;
  blood_group: boolean;
  student_email: boolean;
  parent_name: boolean;
  parent_phone: boolean;
  parent_email: boolean;
  emergency_contact: boolean;
  address: boolean;
  attendance_pct: boolean;
  fee_status: boolean;
  fee_paid: boolean;
  fee_due: boolean;
  extra_empty_columns: number;
  extra_empty_labels: string[];
}

const DEFAULT_STUDENT_EXPORT_COLS: StudentExportColumnConfig = {
  roll_number: true,
  full_name: true,
  student_code: true,
  class_section: true,
  gender: false,
  dob: false,
  blood_group: false,
  student_email: false,
  parent_name: true,
  parent_phone: true,
  parent_email: false,
  emergency_contact: false,
  address: false,
  attendance_pct: true,
  fee_status: true,
  fee_paid: false,
  fee_due: true,
  extra_empty_columns: 0,
  extra_empty_labels: [],
};

interface StudentExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: any[];
  selectedIds: Set<string>;
  classOptions: Array<{ id: string; class_grade: string; section: string; class_label?: string }>;
  institutionName?: string;
  initialOnlySelected?: boolean;
  notify: (text: string, type?: 'success' | 'error') => void;
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractGradeNum(grade: string): number {
  const lower = String(grade || '').trim().toLowerCase();
  if (lower === 'nursery') return -2;
  if (lower === 'lkg') return -1;
  if (lower === 'ukg') return 0;
  const m = lower.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : -10;
}

function classLabelOf(s: any): string {
  const g = String(s.class_grade || '').trim();
  const sec = String(s.section || '').trim();
  if (!g) return 'Unassigned';
  return sec ? `${g} - ${sec}` : g;
}

export function StudentExportModal({
  isOpen,
  onClose,
  students,
  selectedIds,
  classOptions,
  institutionName,
  initialOnlySelected = false,
  notify,
}: StudentExportModalProps) {
  const [columns, setColumns] = useState<StudentExportColumnConfig>(DEFAULT_STUDENT_EXPORT_COLS);
  const [onlySelected, setOnlySelected] = useState(initialOnlySelected);
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [feeFilter, setFeeFilter] = useState<'all' | 'due' | 'partial' | 'paid'>('all');
  const [attendanceFilter, setAttendanceFilter] = useState<'all' | 'low75'>('all');
  const [organiseByClass, setOrganiseByClass] = useState<boolean>(true);
  const [reportTitle, setReportTitle] = useState<string>('Student Directory Sheet');

  useEffect(() => {
    if (isOpen) {
      setOnlySelected(initialOnlySelected && selectedIds.size > 0);
    }
  }, [isOpen, initialOnlySelected, selectedIds.size]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const classFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    (classOptions || []).forEach((c) => {
      const label = c.class_label || (c.section ? `${c.class_grade} - ${c.section}` : c.class_grade);
      map.set(label, label);
    });
    (students || []).forEach((s) => {
      const lbl = classLabelOf(s);
      if (lbl !== 'Unassigned') map.set(lbl, lbl);
    });
    return Array.from(map.values()).sort((a, b) => {
      const na = extractGradeNum(a);
      const nb = extractGradeNum(b);
      if (na !== nb) return nb - na;
      return a.localeCompare(b);
    });
  }, [classOptions, students]);

  const filteredStudents = useMemo(() => {
    let list = [...(students || [])];

    if (onlySelected && selectedIds.size > 0) {
      list = list.filter((s) => selectedIds.has(s.id));
    }

    if (classFilter !== 'ALL') {
      list = list.filter((s) => classLabelOf(s) === classFilter);
    }

    if (feeFilter === 'due') {
      list = list.filter(
        (s) => String(s.fee_status || '').toLowerCase() !== 'paid' || Number(s.fee_amount_due || 0) > 0
      );
    } else if (feeFilter === 'partial') {
      list = list.filter((s) => String(s.fee_status || '').toLowerCase() === 'partial');
    } else if (feeFilter === 'paid') {
      list = list.filter(
        (s) => String(s.fee_status || '').toLowerCase() === 'paid' && Number(s.fee_amount_due || 0) <= 0
      );
    }

    if (attendanceFilter === 'low75') {
      list = list.filter((s) => Number(s.attendance_percentage ?? 100) < 75);
    }

    // Sort cleanly: Class (desc grade, asc section) -> Roll Number (numeric asc) -> Name
    list.sort((a, b) => {
      if (organiseByClass) {
        const ga = extractGradeNum(a.class_grade);
        const gb = extractGradeNum(b.class_grade);
        if (ga !== gb) return gb - ga;
        const sa = String(a.section || '');
        const sb = String(b.section || '');
        if (sa !== sb) return sa.localeCompare(sb);
      }
      const ra = String(a.roll_number ?? '').trim();
      const rb = String(b.roll_number ?? '').trim();
      if (!ra && rb) return 1;
      if (ra && !rb) return -1;
      if (ra && rb) {
        const cmp = ra.localeCompare(rb, undefined, { numeric: true, sensitivity: 'base' });
        if (cmp !== 0) return cmp;
      }
      return String(a.full_name || '').localeCompare(String(b.full_name || ''), undefined, {
        sensitivity: 'base',
      });
    });

    return list;
  }, [students, onlySelected, selectedIds, classFilter, feeFilter, attendanceFilter, organiseByClass]);

  const exportData = useMemo(() => {
    const headers: string[] = [];
    if (columns.roll_number) headers.push('Roll No.');
    if (columns.full_name) headers.push('Student Name');
    if (columns.student_code) headers.push('Reg ID');
    if (columns.class_section) headers.push('Class & Section');
    if (columns.gender) headers.push('Gender');
    if (columns.dob) headers.push('Date of Birth');
    if (columns.blood_group) headers.push('Blood Group');
    if (columns.student_email) headers.push('Student Email');
    if (columns.parent_name) headers.push('Parent / Guardian');
    if (columns.parent_phone) headers.push('Parent Phone');
    if (columns.parent_email) headers.push('Parent Email');
    if (columns.emergency_contact) headers.push('Emergency Contact');
    if (columns.address) headers.push('Address');
    if (columns.attendance_pct) headers.push('Attendance %');
    if (columns.fee_status) headers.push('Fee Status');
    if (columns.fee_paid) headers.push('Fee Paid (₹)');
    if (columns.fee_due) headers.push('Fee Due (₹)');

    const extraCount = Math.max(0, Math.min(8, Math.floor(Number(columns.extra_empty_columns) || 0)));
    for (let i = 0; i < extraCount; i++) {
      headers.push(String(columns.extra_empty_labels?.[i] ?? '').trim());
    }
    if (headers.length === 0) headers.push('Student Name');

    const mapRow = (s: any): Array<string | number> => {
      const row: Array<string | number> = [];
      if (columns.roll_number) row.push(s.roll_number || '—');
      if (columns.full_name) row.push(s.full_name || '—');
      if (columns.student_code) row.push(s.student_code || '—');
      if (columns.class_section) row.push(classLabelOf(s));
      if (columns.gender) row.push(s.gender || '—');
      if (columns.dob) row.push(s.dob || '—');
      if (columns.blood_group) row.push(s.blood_group || '—');
      if (columns.student_email) row.push(s.student_email || '—');
      if (columns.parent_name) row.push(s.parent_name || '—');
      if (columns.parent_phone) row.push(s.parent_phone || '—');
      if (columns.parent_email) row.push(s.parent_email || '—');
      if (columns.emergency_contact) row.push(s.emergency_contact || '—');
      if (columns.address) row.push(s.address || '—');
      if (columns.attendance_pct) {
        row.push(
          s.attendance_percentage !== null && s.attendance_percentage !== undefined
            ? `${s.attendance_percentage}%`
            : '—'
        );
      }
      if (columns.fee_status) {
        const due = Number(s.fee_amount_due || 0);
        const st = String(s.fee_status || '').toLowerCase();
        row.push(st === 'paid' && due <= 0 ? 'Paid' : due > 0 ? 'Due' : st ? st.toUpperCase() : '—');
      }
      if (columns.fee_paid) row.push(Number(s.fee_amount_paid || 0));
      if (columns.fee_due) row.push(Number(s.fee_amount_due || 0));
      for (let i = 0; i < extraCount; i++) row.push('');
      if (row.length === 0) row.push(s.full_name || '—');
      return row;
    };

    const previewMatrix = filteredStudents.map(mapRow);

    // Group students by class for organised sheets & printouts
    const groups: Array<{ classLabel: string; students: any[]; rows: Array<Array<string | number>>; totalDue: number; totalPaid: number }> = [];
    if (organiseByClass) {
      const groupMap = new Map<string, any[]>();
      filteredStudents.forEach((s) => {
        const lbl = classLabelOf(s);
        const arr = groupMap.get(lbl) || [];
        arr.push(s);
        groupMap.set(lbl, arr);
      });
      groupMap.forEach((list, lbl) => {
        groups.push({
          classLabel: lbl,
          students: list,
          rows: list.map(mapRow),
          totalDue: list.reduce((sum, s) => sum + Number(s.fee_amount_due || 0), 0),
          totalPaid: list.reduce((sum, s) => sum + Number(s.fee_amount_paid || 0), 0),
        });
      });
    }

    const totalFeeDue = filteredStudents.reduce((sum, s) => sum + Number(s.fee_amount_due || 0), 0);
    const totalFeePaid = filteredStudents.reduce((sum, s) => sum + Number(s.fee_amount_paid || 0), 0);

    return { headers, previewMatrix, groups, totalFeeDue, totalFeePaid };
  }, [filteredStudents, columns, organiseByClass]);

  if (!isOpen) return null;

  const toggleCol = (key: keyof StudentExportColumnConfig) => {
    setColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPreset = (
    preset: 'fee_defaulters' | 'attendance_register' | 'exam_admit' | 'parent_directory' | 'master'
  ) => {
    if (preset === 'fee_defaulters') {
      setFeeFilter('due');
      setAttendanceFilter('all');
      setOrganiseByClass(true);
      setReportTitle('Fee Defaulters & Dues Register');
      setColumns({
        ...DEFAULT_STUDENT_EXPORT_COLS,
        roll_number: true,
        full_name: true,
        student_code: true,
        class_section: true,
        parent_name: true,
        parent_phone: true,
        attendance_pct: false,
        fee_status: true,
        fee_paid: true,
        fee_due: true,
        extra_empty_columns: 1,
        extra_empty_labels: ['Follow-up / Remarks'],
      });
    } else if (preset === 'attendance_register') {
      setFeeFilter('all');
      setAttendanceFilter('all');
      setOrganiseByClass(true);
      setReportTitle('Physical Attendance Register');
      setColumns({
        ...DEFAULT_STUDENT_EXPORT_COLS,
        roll_number: true,
        full_name: true,
        student_code: true,
        class_section: true,
        parent_name: false,
        parent_phone: false,
        attendance_pct: true,
        fee_status: false,
        fee_paid: false,
        fee_due: false,
        extra_empty_columns: 5,
        extra_empty_labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      });
    } else if (preset === 'exam_admit') {
      setFeeFilter('all');
      setAttendanceFilter('all');
      setOrganiseByClass(true);
      setReportTitle('Exam Eligibility & Admit Verification');
      setColumns({
        ...DEFAULT_STUDENT_EXPORT_COLS,
        roll_number: true,
        full_name: true,
        student_code: true,
        class_section: true,
        parent_name: false,
        parent_phone: false,
        attendance_pct: true,
        fee_status: true,
        fee_paid: false,
        fee_due: true,
        extra_empty_columns: 2,
        extra_empty_labels: ['Student Sign', 'Invigilator Sign'],
      });
    } else if (preset === 'parent_directory') {
      setFeeFilter('all');
      setAttendanceFilter('all');
      setOrganiseByClass(true);
      setReportTitle('Parent & Emergency Contact Directory');
      setColumns({
        ...DEFAULT_STUDENT_EXPORT_COLS,
        roll_number: true,
        full_name: true,
        student_code: true,
        class_section: true,
        blood_group: true,
        parent_name: true,
        parent_phone: true,
        parent_email: true,
        emergency_contact: true,
        address: true,
        attendance_pct: false,
        fee_status: false,
        fee_paid: false,
        fee_due: false,
        extra_empty_columns: 0,
        extra_empty_labels: [],
      });
    } else if (preset === 'master') {
      setFeeFilter('all');
      setAttendanceFilter('all');
      setOrganiseByClass(true);
      setReportTitle('Student Master Ledger');
      setColumns({
        roll_number: true,
        full_name: true,
        student_code: true,
        class_section: true,
        gender: true,
        dob: true,
        blood_group: true,
        student_email: true,
        parent_name: true,
        parent_phone: true,
        parent_email: true,
        emergency_contact: true,
        address: true,
        attendance_pct: true,
        fee_status: true,
        fee_paid: true,
        fee_due: true,
        extra_empty_columns: 0,
        extra_empty_labels: [],
      });
    }
  };

  const handleDownloadExcel = () => {
    if (filteredStudents.length === 0) return;

    const matrix: Array<Array<string | number>> = [];
    const colLen = exportData.headers.length;
    const padRow = (firstCell: string, lastCell = ''): Array<string | number> => {
      const r = Array.from({ length: colLen }, () => '' as string | number);
      r[0] = firstCell;
      if (lastCell && colLen > 1) r[colLen - 1] = lastCell;
      return r;
    };

    if (organiseByClass && exportData.groups.length > 0) {
      exportData.groups.forEach((grp, idx) => {
        if (idx > 0) matrix.push(padRow(''));
        const summaryNote =
          columns.fee_due && grp.totalDue > 0
            ? `Total Due: ₹${grp.totalDue.toLocaleString('en-IN')}`
            : `${grp.students.length} Students`;
        matrix.push(padRow(`${grp.classLabel} (${grp.students.length})`, summaryNote));
        grp.rows.forEach((r) => matrix.push(r));
      });
      if (columns.fee_due || columns.fee_paid) {
        matrix.push(padRow(''));
        matrix.push(
          padRow(
            `GRAND TOTAL (${filteredStudents.length} Students)`,
            `Paid: ₹${exportData.totalFeePaid.toLocaleString('en-IN')} | Due: ₹${exportData.totalFeeDue.toLocaleString('en-IN')}`
          )
        );
      }
    } else {
      exportData.previewMatrix.forEach((r) => matrix.push(r));
    }

    const safeTitle = reportTitle.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    downloadXlsxFromMatrix({
      sheetName: 'Students',
      headers: exportData.headers,
      matrix,
      fileName: `${safeTitle || 'Students_Export'}_${new Date().toISOString().slice(0, 10)}.xlsx`,
    });
    notify(`Downloaded ${reportTitle} (${filteredStudents.length} students)`);
  };

  const handlePrintPdf = () => {
    if (filteredStudents.length === 0 || typeof window === 'undefined') return;
    const win = window.open('', '_blank', 'width=1100,height=800');
    if (!win) return;

    const thead = `<tr>${exportData.headers
      .map((h) => `<th>${escapeHtml(h || ' ')}</th>`)
      .join('')}</tr>`;

    const renderRows = (rows: Array<Array<string | number>>) =>
      rows
        .map(
          (row) =>
            `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
        )
        .join('');

    const sectionsHtml =
      organiseByClass && exportData.groups.length > 0
        ? exportData.groups
            .map(
              (grp) => `
          <div class="group-block">
            <div class="group-hdr">
              <span>${escapeHtml(grp.classLabel)} · ${grp.students.length} Student${grp.students.length === 1 ? '' : 's'}</span>
              ${
                columns.fee_due || columns.fee_paid
                  ? `<span class="group-meta">Paid: ₹${grp.totalPaid.toLocaleString('en-IN')} &nbsp;|&nbsp; Due: ₹${grp.totalDue.toLocaleString('en-IN')}</span>`
                  : ''
              }
            </div>
            <table>
              <thead>${thead}</thead>
              <tbody>${renderRows(grp.rows)}</tbody>
            </table>
          </div>`
            )
            .join('')
        : `<table><thead>${thead}</thead><tbody>${renderRows(exportData.previewMatrix)}</tbody></table>`;

    const filterChips = [
      classFilter !== 'ALL' ? `Class: ${classFilter}` : 'All Classes',
      feeFilter !== 'all' ? `Fee: ${feeFilter.toUpperCase()}` : '',
      attendanceFilter === 'low75' ? 'Attendance <75%' : '',
      `${filteredStudents.length} Students`,
    ]
      .filter(Boolean)
      .join(' • ');

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(reportTitle)} - ${escapeHtml(institutionName || 'Campus')}</title>
  <style>
    @page { size: landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 16px; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
    .hdr h1 { margin: 0; font-size: 16px; font-weight: 700; }
    .hdr .sub { font-size: 11px; color: #475569; margin-top: 3px; }
    .hdr .meta { text-align: right; font-size: 11px; color: #475569; }
    .group-block { margin-bottom: 16px; page-break-inside: avoid; }
    .group-hdr { display: flex; justify-content: space-between; align-items: center; background: #f1f5f9; border: 1px solid #cbd5e1; border-bottom: none; padding: 6px 10px; font-size: 11px; font-weight: 700; color: #0f172a; }
    .group-meta { font-weight: 600; color: #334155; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
    th { background: #f8fafc; font-weight: 700; font-size: 10px; text-transform: uppercase; color: #334155; }
    tr:nth-child(even) td { background: #fafafa; }
    .summary { margin-top: 14px; padding: 8px 12px; border: 1px solid #cbd5e1; background: #f8fafc; display: flex; justify-content: space-between; font-size: 11px; font-weight: 600; }
    .sign-row { margin-top: 28px; display: flex; justify-content: space-between; font-size: 11px; color: #475569; }
    .sign-box { width: 180px; border-top: 1px solid #64748b; padding-top: 4px; text-align: center; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>${escapeHtml(institutionName || 'Alpha Edu Hub')} — ${escapeHtml(reportTitle)}</h1>
      <div class="sub">${escapeHtml(filterChips)}</div>
    </div>
    <div class="meta">
      <div>Generated: ${new Date().toLocaleDateString('en-IN')}</div>
    </div>
  </div>
  ${sectionsHtml}
  ${
    columns.fee_due || columns.fee_paid
      ? `<div class="summary">
          <span>Total Students: ${filteredStudents.length}</span>
          <span>Total Fee Paid: ₹${exportData.totalFeePaid.toLocaleString('en-IN')} &nbsp;|&nbsp; Total Fee Due: ₹${exportData.totalFeeDue.toLocaleString('en-IN')}</span>
        </div>`
      : ''
  }
  <div class="sign-row">
    <div class="sign-box">Prepared By</div>
    <div class="sign-box">Accounts / Office Seal</div>
    <div class="sign-box">Principal / Head</div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              Export Students &amp; School Paperwork
            </h3>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'fee_defaulters', label: 'Fee Defaulters' },
              { id: 'attendance_register', label: 'Attendance Register' },
              { id: 'exam_admit', label: 'Exam Verification' },
              { id: 'parent_directory', label: 'Parent Contacts' },
              { id: 'master', label: 'Master Ledger' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id as any)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white hover:border-[#185adb] text-slate-700 text-xs font-medium cursor-pointer transition-colors"
              >
                {p.label}
              </button>
            ))}

            <button
              type="button"
              onClick={onClose}
              className="ml-1 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Close export modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Scope & Filters Bar */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Class Filter</label>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#185adb]"
              >
                <option value="ALL">All Classes</option>
                {classFilterOptions.map((lbl) => (
                  <option key={lbl} value={lbl}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Fee Status</label>
              <select
                value={feeFilter}
                onChange={(e) => setFeeFilter(e.target.value as any)}
                className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#185adb]"
              >
                <option value="all">All Students</option>
                <option value="due">Unpaid / Fee Due Only</option>
                <option value="partial">Partial Payment</option>
                <option value="paid">Fully Paid</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Attendance</label>
              <select
                value={attendanceFilter}
                onChange={(e) => setAttendanceFilter(e.target.value as any)}
                className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#185adb]"
              >
                <option value="all">All Attendance</option>
                <option value="low75">Shortage (&lt; 75%)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Sheet Title</label>
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder="Sheet title"
                className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#185adb]"
              />
            </div>

            <div className="flex flex-col gap-1.5 pb-0.5">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={organiseByClass}
                  onChange={(e) => setOrganiseByClass(e.target.checked)}
                  className="rounded border-slate-300 text-[#185adb]"
                />
                <span>Organise by Class</span>
              </label>

              {selectedIds.size > 0 && (
                <label className="flex items-center gap-2 text-xs font-medium text-[#185adb] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlySelected}
                    onChange={(e) => setOnlySelected(e.target.checked)}
                    className="rounded border-slate-300 text-[#185adb]"
                  />
                  <span>Selected Only ({selectedIds.size})</span>
                </label>
              )}
            </div>
          </div>

          {/* 3-Column Field Selector */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {/* 1. Identity */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                1. Student Identity
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: 'roll_number', label: 'Roll Number' },
                    { key: 'full_name', label: 'Student Name' },
                    { key: 'student_code', label: 'Reg ID' },
                    { key: 'class_section', label: 'Class & Sec' },
                    { key: 'gender', label: 'Gender' },
                    { key: 'dob', label: 'Date of Birth' },
                    { key: 'blood_group', label: 'Blood Group' },
                    { key: 'student_email', label: 'Email' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-white border border-slate-200/80 hover:border-[#185adb]/50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={columns[item.key]}
                      onChange={() => toggleCol(item.key)}
                      className="rounded border-slate-300 text-[#185adb]"
                    />
                    <span className="text-xs font-medium text-slate-700 truncate">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* 2. Guardian & Address */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                2. Guardian &amp; Contact
              </div>
              <div className="space-y-1.5">
                {(
                  [
                    { key: 'parent_name', label: 'Parent / Guardian Name' },
                    { key: 'parent_phone', label: 'Parent Phone' },
                    { key: 'parent_email', label: 'Parent Email' },
                    { key: 'emergency_contact', label: 'Emergency Contact' },
                    { key: 'address', label: 'Residential Address' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/80 hover:border-[#185adb]/50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={columns[item.key]}
                      onChange={() => toggleCol(item.key)}
                      className="rounded border-slate-300 text-[#185adb]"
                    />
                    <span className="text-xs font-medium text-slate-700">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* 3. Fees & Attendance */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                3. Attendance &amp; Fees
              </div>
              <div className="space-y-1.5">
                {(
                  [
                    { key: 'attendance_pct', label: 'Attendance (%)' },
                    { key: 'fee_status', label: 'Fee Status' },
                    { key: 'fee_paid', label: 'Fee Paid (₹)' },
                    { key: 'fee_due', label: 'Fee Due (₹)' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/80 hover:border-[#185adb]/50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={columns[item.key]}
                      onChange={() => toggleCol(item.key)}
                      className="rounded border-slate-300 text-[#185adb]"
                    />
                    <span className="text-xs font-medium text-slate-700">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Extra Blank Columns for Paperwork */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                  4. Extra Blank Columns
                </span>
                <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[#185adb] font-mono text-[11px] font-semibold">
                  +{columns.extra_empty_columns}
                </span>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-64">
                <span className="text-[11px] font-mono text-slate-400">0</span>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={1}
                  value={columns.extra_empty_columns}
                  onChange={(e) =>
                    setColumns((prev) => ({
                      ...prev,
                      extra_empty_columns: Number(e.target.value) || 0,
                    }))
                  }
                  aria-label="Extra empty columns slider"
                  className="flex-1 accent-[#185adb] cursor-pointer"
                />
                <span className="text-[11px] font-mono text-slate-400">8</span>
              </div>
            </div>

            {columns.extra_empty_columns > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/70">
                {Array.from({ length: columns.extra_empty_columns }, (_, idx) => (
                  <input
                    key={idx}
                    type="text"
                    placeholder={`Column ${idx + 1} header`}
                    value={columns.extra_empty_labels?.[idx] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setColumns((prev) => {
                        const nextLabels = [...(prev.extra_empty_labels || [])];
                        nextLabels[idx] = val;
                        return { ...prev, extra_empty_labels: nextLabels };
                      });
                    }}
                    className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-[#185adb]"
                  />
                ))}
              </div>
            )}
          </div>

          {/* Live Preview */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                Preview · {filteredStudents.length} students × {exportData.headers.length} columns
                {organiseByClass && exportData.groups.length > 0 ? ` · ${exportData.groups.length} class group(s)` : ''}
              </span>
              {(columns.fee_due || columns.fee_paid) && filteredStudents.length > 0 && (
                <span className="text-xs font-medium text-slate-600 tabular-nums">
                  Total Due: <strong className="text-rose-700">₹{exportData.totalFeeDue.toLocaleString('en-IN')}</strong>
                </span>
              )}
            </div>
            <div className="overflow-x-auto max-h-48">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase sticky top-0">
                  <tr>
                    {exportData.headers.map((hdr, hIdx) => (
                      <th
                        key={`${hdr}-${hIdx}`}
                        className="px-3 py-2 whitespace-nowrap border-r border-slate-100 last:border-r-0 min-w-[84px]"
                      >
                        {hdr || <span className="text-slate-300 italic font-normal">(Empty)</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {exportData.previewMatrix.length === 0 ? (
                    <tr>
                      <td colSpan={exportData.headers.length} className="py-6 text-center text-slate-400">
                        No students match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    exportData.previewMatrix.slice(0, 6).map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/60">
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3 py-1.5 whitespace-nowrap border-r border-slate-100 last:border-r-0 text-slate-700"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200/80 bg-slate-50/60 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={filteredStudents.length === 0}
            onClick={handleDownloadExcel}
            className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={filteredStudents.length === 0}
            onClick={handlePrintPdf}
            className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
