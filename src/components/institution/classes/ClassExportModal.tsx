'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  buildClassExportMatrix,
  ClassExportColumnConfig,
  DEFAULT_CLASS_EXPORT_COLUMNS,
  downloadClassExportPdf,
  downloadClassExportXlsx,
} from '@/lib/classExportUtils';

interface ClassExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentClass: any;
  institutionName?: string;
  activeRosterStudents: any[];
  examinations: any[];
  studentExamMarks: any[];
  notify: (text: string, type?: 'success' | 'error') => void;
}

function normGradeToken(raw?: string | null): string {
  return String(raw || '')
    .replace(/^Class\s*/i, '')
    .trim()
    .toLowerCase();
}

export function ClassExportModal({
  isOpen,
  onClose,
  currentClass,
  institutionName,
  activeRosterStudents,
  examinations,
  studentExamMarks,
  notify,
}: ClassExportModalProps) {
  const [columns, setColumns] = useState<ClassExportColumnConfig>(DEFAULT_CLASS_EXPORT_COLUMNS);
  const [selectedExamIds, setSelectedExamIds] = useState<string[]>([]);

  const classLabel =
    currentClass?.class_label || `${currentClass?.class_grade || 'Class'}-${currentClass?.section || 'A'}`;

  const classStudentIds = useMemo(
    () => new Set(activeRosterStudents.map((s) => String(s.id))),
    [activeRosterStudents]
  );

  const classAssignmentsCount = Array.isArray(currentClass?.class_assignments)
    ? currentClass.class_assignments.length
    : Number(currentClass?.assignments_count || 0);

  const classExams = useMemo(() => {
    const cg = normGradeToken(currentClass?.class_grade);
    const cs = String(currentClass?.section || '').trim().toUpperCase();
    const matched = (examinations || []).filter((ex) => {
      const hasMarksHere = studentExamMarks.some(
        (m) => String(m.exam_id) === String(ex.id) && classStudentIds.has(String(m.student_id))
      );
      if (hasMarksHere) return true;
      const tGrades = Array.isArray(ex.target_grades) ? ex.target_grades : [];
      const tSecs = Array.isArray(ex.sections) ? ex.sections : [];
      const gradeHit =
        tGrades.length === 0 || tGrades.some((g: string) => normGradeToken(g) === cg);
      const secHit =
        tSecs.length === 0 || tSecs.some((s: string) => String(s).trim().toUpperCase() === cs);
      return gradeHit && secHit;
    });
    return matched.length > 0 ? matched : examinations || [];
  }, [examinations, currentClass, studentExamMarks, classStudentIds]);

  useEffect(() => {
    setSelectedExamIds((prev) => {
      const validIds = prev.filter((id) => classExams.some((e) => String(e.id) === id));
      if (validIds.length > 0) return validIds;
      return classExams[0]?.id ? [String(classExams[0].id)] : [];
    });
  }, [currentClass?.id, classExams]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const exportMatrix = useMemo(
    () =>
      buildClassExportMatrix({
        students: activeRosterStudents,
        classLabel,
        assignmentsCount: classAssignmentsCount,
        columns,
        selectedExamIds,
        examinations: classExams,
        studentExamMarks,
      }),
    [activeRosterStudents, classLabel, classAssignmentsCount, columns, selectedExamIds, classExams, studentExamMarks]
  );

  if (!isOpen) return null;

  const toggleCol = (key: keyof ClassExportColumnConfig) => {
    setColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPreset = (preset: 'minimal' | 'attendance' | 'directory' | 'results') => {
    if (preset === 'minimal') {
      setColumns((prev) => ({
        roll_number: true,
        full_name: true,
        student_code: false,
        class_section: false,
        student_email: false,
        gender: false,
        parent_name: false,
        parent_phone: false,
        attendance_pct: false,
        attendance_days: false,
        assignments_attempted: false,
        fee_status: false,
        include_results: false,
        result_total_marks: false,
        result_percentage: false,
        result_grade_pass: false,
        result_rank: false,
        result_subject_wise: false,
        extra_empty_columns: prev.extra_empty_columns || 0,
        extra_empty_labels: prev.extra_empty_labels || [],
      }));
    } else if (preset === 'attendance') {
      setColumns((prev) => ({
        ...DEFAULT_CLASS_EXPORT_COLUMNS,
        roll_number: true,
        full_name: true,
        student_code: true,
        attendance_pct: true,
        attendance_days: true,
        assignments_attempted: false,
        include_results: false,
        extra_empty_columns: prev.extra_empty_columns || 0,
        extra_empty_labels: prev.extra_empty_labels || [],
      }));
    } else if (preset === 'directory') {
      setColumns((prev) => ({
        ...DEFAULT_CLASS_EXPORT_COLUMNS,
        roll_number: true,
        full_name: true,
        student_code: true,
        class_section: true,
        student_email: true,
        gender: true,
        parent_name: true,
        parent_phone: true,
        attendance_pct: true,
        assignments_attempted: true,
        fee_status: true,
        include_results: false,
        extra_empty_columns: prev.extra_empty_columns || 0,
        extra_empty_labels: prev.extra_empty_labels || [],
      }));
    } else if (preset === 'results') {
      setColumns((prev) => ({
        ...DEFAULT_CLASS_EXPORT_COLUMNS,
        roll_number: true,
        full_name: true,
        student_code: true,
        attendance_pct: true,
        assignments_attempted: false,
        include_results: true,
        result_total_marks: true,
        result_percentage: true,
        result_grade_pass: true,
        result_rank: true,
        result_subject_wise: true,
        extra_empty_columns: prev.extra_empty_columns || 0,
        extra_empty_labels: prev.extra_empty_labels || [],
      }));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Export {classLabel} Sheet &amp; Results
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {[
              { id: 'minimal', label: 'Roll & Name' },
              { id: 'attendance', label: 'Attendance' },
              { id: 'directory', label: 'Full Roster' },
              { id: 'results', label: 'Result Sheet' },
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
          {/* 3-Column Configurator */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {/* 1. Student Identity */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                1. Student Identity
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: 'roll_number', label: 'Roll Number' },
                    { key: 'full_name', label: 'Student Name' },
                    { key: 'student_code', label: 'Reg / Code' },
                    { key: 'class_section', label: 'Class & Sec' },
                    { key: 'student_email', label: 'Email' },
                    { key: 'gender', label: 'Gender' },
                    { key: 'parent_name', label: 'Parent Name' },
                    { key: 'parent_phone', label: 'Parent Phone' },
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

            {/* 2. Attendance, Tasks & Fees */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                2. Telemetry &amp; Fees
              </div>
              <div className="space-y-1.5">
                {(
                  [
                    { key: 'attendance_pct', label: 'Attendance (%)' },
                    { key: 'attendance_days', label: 'Present / Total Days' },
                    { key: 'assignments_attempted', label: 'Assignments Submitted' },
                    { key: 'fee_status', label: 'Fee Status & Due (₹)' },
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

            {/* 3. Results & Exam Data */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                  3. Exam Results
                </span>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#185adb] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={columns.include_results}
                    onChange={() => toggleCol('include_results')}
                    className="rounded border-slate-300 text-[#185adb]"
                  />
                  <span>Include</span>
                </label>
              </div>

              {columns.include_results ? (
                <div className="space-y-2">
                  {classExams.length === 0 ? (
                    <div className="text-xs text-slate-400 bg-white px-2.5 py-2 rounded-lg border border-slate-200">
                      No exams configured for this class.
                    </div>
                  ) : (
                    <div className="max-h-20 overflow-y-auto space-y-1">
                      {classExams.map((ex) => {
                        const checked = selectedExamIds.includes(String(ex.id));
                        return (
                          <label
                            key={ex.id}
                            className="flex items-center gap-2 px-2 py-1 rounded-lg bg-white border border-slate-200/80 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const eid = String(ex.id);
                                setSelectedExamIds((prev) =>
                                  prev.includes(eid) ? prev.filter((x) => x !== eid) : [...prev, eid]
                                );
                              }}
                              className="rounded border-slate-300 text-[#185adb]"
                            />
                            <span className="text-xs font-medium text-slate-700 truncate">{ex.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { key: 'result_total_marks', label: 'Obt / Max' },
                        { key: 'result_percentage', label: 'Percentage' },
                        { key: 'result_grade_pass', label: 'Grade & Pass' },
                        { key: 'result_rank', label: 'Class Rank' },
                        { key: 'result_subject_wise', label: 'Subject-wise' },
                      ] as const
                    ).map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-slate-200/80 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={columns[item.key]}
                          onChange={() => toggleCol(item.key)}
                          className="rounded border-slate-300 text-[#185adb]"
                        />
                        <span className="text-[11px] font-medium text-slate-700 truncate">{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400 bg-white rounded-lg px-3 py-2.5 border border-slate-200/80">
                  Enable <strong>Include</strong> to append exam scores, grades, and rank.
                </div>
              )}
            </div>
          </div>

          {/* 4. Extra Empty Columns */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                  4. Extra Blank Columns
                </span>
                <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[#185adb] font-mono text-[11px] font-semibold">
                  +{columns.extra_empty_columns || 0}
                </span>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-64">
                <span className="text-[11px] font-mono text-slate-400">0</span>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={1}
                  value={columns.extra_empty_columns || 0}
                  onChange={(e) => {
                    const nextCount = Number(e.target.value) || 0;
                    setColumns((prev) => ({
                      ...prev,
                      extra_empty_columns: nextCount,
                    }));
                  }}
                  aria-label="Extra empty columns slider"
                  className="flex-1 accent-[#185adb] cursor-pointer"
                />
                <span className="text-[11px] font-mono text-slate-400">8</span>
              </div>
            </div>

            {(columns.extra_empty_columns || 0) > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/70">
                {Array.from({ length: columns.extra_empty_columns || 0 }, (_, idx) => (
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
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">
                Preview · {activeRosterStudents.length} students × {exportMatrix.headers.length} columns
              </span>
              {exportMatrix.matrix.length > 6 && (
                <span className="text-[11px] text-slate-400">Showing first 6 rows</span>
              )}
            </div>
            <div className="overflow-x-auto max-h-48">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase sticky top-0">
                  <tr>
                    {exportMatrix.headers.map((hdr, hIdx) => (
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
                  {exportMatrix.matrix.length === 0 ? (
                    <tr>
                      <td colSpan={exportMatrix.headers.length} className="py-6 text-center text-slate-400">
                        No students in {classLabel} to export.
                      </td>
                    </tr>
                  ) : (
                    exportMatrix.matrix.slice(0, 6).map((row, idx) => (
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
            disabled={activeRosterStudents.length === 0}
            onClick={() => {
              downloadClassExportXlsx({
                exportData: exportMatrix,
                classLabel,
                institutionName,
              });
              notify(`Downloaded ${classLabel} Excel sheet`);
            }}
            className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={activeRosterStudents.length === 0}
            onClick={() => {
              downloadClassExportPdf({
                exportData: exportMatrix,
                classLabel,
                institutionName,
                subtitle: `${activeRosterStudents.length} Students • ${exportMatrix.headers.length} Selected Columns`,
              });
            }}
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
