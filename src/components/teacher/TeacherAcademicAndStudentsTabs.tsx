'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  CalendarCheck,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { uploadToR2, getDownloadUrl, StorageError } from '@/lib/storage/client';
import { isR2Key } from '@/lib/storage/keys';

interface TeacherAcademicAndStudentsTabsProps {
  activeNav: string;
  teacher?: any;
  data: any;
  classes: any[];
  allStudents: any[];
  filteredStudents: any[];
  selectedMarksClass: string;
  setSelectedMarksClass: (cls: string) => void;
  studentSearchTerm: string;
  setStudentSearchTerm: (q: string) => void;
  studentClassFilter: string;
  setStudentClassFilter: (cls: string) => void;
  setActiveNav: (nav: any) => void;
}

export function TeacherAcademicAndStudentsTabs({
  activeNav,
  teacher,
  data,
  classes,
  allStudents,
  filteredStudents,
  selectedMarksClass,
  setSelectedMarksClass,
  studentSearchTerm,
  setStudentSearchTerm,
  studentClassFilter,
  setStudentClassFilter,
  setActiveNav,
}: TeacherAcademicAndStudentsTabsProps) {
  const defaultMaterialSubject = String(teacher?.primary_subjects?.[0] || teacher?.department || '').trim();
  const defaultMaterialGrade = String(classes[0]?.class_grade || classes[0]?.grade || '').trim();
  const defaultMaterialSection = String(classes[0]?.section || '').trim();

  const [materialsList, setMaterialsList] = useState<any[]>([]);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadingMaterial, setUploadingMaterial] = useState(false);
  const [materialError, setMaterialError] = useState<string | null>(null);
  const [materialForm, setMaterialForm] = useState({
    title: '',
    subject: defaultMaterialSubject,
    class_grade: defaultMaterialGrade,
    section: defaultMaterialSection,
    description: '',
    file_url: '',
  });

  // Live Marks Entry State (wired to /api/teacher/marks)
  const examinations = useMemo<any[]>(
    () => (Array.isArray(data?.examinations) ? data.examinations : []),
    [data?.examinations]
  );
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedMarksSubject, setSelectedMarksSubject] = useState<string>('');
  const [availableSubjects, setAvailableSubjects] = useState<any[]>([]);
  const [marksRoster, setMarksRoster] = useState<any[]>([]);
  const [marksEdits, setMarksEdits] = useState<Record<string, { marks_obtained: string; is_absent: boolean; remarks: string }>>({});
  const [marksLoading, setMarksLoading] = useState(false);
  const [marksSaving, setMarksSaving] = useState(false);
  const [marksSaved, setMarksSaved] = useState(false);
  const [marksError, setMarksError] = useState<string | null>(null);
  const [marksExamLocked, setMarksExamLocked] = useState(false);

  useEffect(() => {
    if (!selectedExamId && examinations.length > 0) {
      setSelectedExamId(examinations[0].id);
    }
  }, [examinations, selectedExamId]);

  const activeMarksClassObj = classes.find((c) => c.name === selectedMarksClass) || classes[0] || null;
  const activeMarksGrade = activeMarksClassObj ? String(activeMarksClassObj.class_grade || activeMarksClassObj.grade || '').trim() : '';
  const activeMarksSection = activeMarksClassObj ? String(activeMarksClassObj.section || '').trim() : '';

  useEffect(() => {
    if (activeNav !== 'marks' || !selectedExamId || !teacher?.id) return;
    let active = true;
    setMarksLoading(true);
    setMarksError(null);
    const params = new URLSearchParams({
      exam_id: selectedExamId,
      staff_id: teacher.id,
    });
    if (activeMarksGrade) params.set('class_grade', activeMarksGrade);
    if (activeMarksSection) params.set('section', activeMarksSection);
    if (selectedMarksSubject) params.set('subject', selectedMarksSubject);

    fetch(`/api/teacher/marks?${params.toString()}`)
      .then(async (r) => ({ ok: r.ok, json: await r.json() }))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json.success) {
          setMarksError(json.error || 'Failed to load marks roster.');
          setMarksRoster([]);
          return;
        }
        setMarksExamLocked(Boolean(json.exam?.is_locked));
        const subs = Array.isArray(json.availableSubjects) ? json.availableSubjects : [];
        setAvailableSubjects(subs);
        if (!selectedMarksSubject && json.activeSubject) {
          setSelectedMarksSubject(json.activeSubject);
        }
        const rows = Array.isArray(json.roster) ? json.roster : [];
        setMarksRoster(rows);
        const edits: Record<string, { marks_obtained: string; is_absent: boolean; remarks: string }> = {};
        rows.forEach((row: any) => {
          edits[row.student_id] = {
            marks_obtained: row.marks_obtained != null ? String(row.marks_obtained) : '',
            is_absent: Boolean(row.is_absent),
            remarks: row.remarks || '',
          };
        });
        setMarksEdits(edits);
      })
      .catch(() => {
        if (active) setMarksError('Network error while loading marks roster.');
      })
      .finally(() => {
        if (active) setMarksLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeNav, selectedExamId, teacher?.id, activeMarksGrade, activeMarksSection, selectedMarksSubject]);

  const handleSaveMarks = async () => {
    if (!selectedExamId || marksRoster.length === 0) return;
    const subjectName = selectedMarksSubject || availableSubjects[0]?.name || marksRoster[0]?.subject;
    if (!subjectName) {
      setMarksError('Select a subject before saving marks.');
      return;
    }

    const payloadMarks = marksRoster.map((row: any) => {
      const edit = marksEdits[row.student_id] || { marks_obtained: '', is_absent: false, remarks: '' };
      return {
        student_id: row.student_id,
        subject: subjectName,
        subject_id: row.subject_id || null,
        marks_obtained: edit.is_absent || edit.marks_obtained === '' ? null : Number(edit.marks_obtained),
        max_marks: Number(row.max_marks || 100),
        passing_marks: Number(row.passing_marks || 33),
        is_absent: edit.is_absent,
        remarks: edit.remarks || null,
      };
    });

    try {
      setMarksSaving(true);
      setMarksError(null);
      const res = await fetch('/api/teacher/marks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staff_id: teacher?.id,
          exam_id: selectedExamId,
          marks: payloadMarks,
          status: 'submitted',
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setMarksSaved(true);
        setTimeout(() => setMarksSaved(false), 2500);
      } else {
        setMarksError(json.error || 'Failed to save marks.');
      }
    } catch {
      setMarksError('Network error while saving marks.');
    } finally {
      setMarksSaving(false);
    }
  };

  const [materialFile, setMaterialFile] = useState<File | null>(null);
  const [materialProgress, setMaterialProgress] = useState(0);
  const materialFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeNav !== 'materials' || !teacher?.id) return;
    let active = true;
    setMaterialsLoading(true);
    fetch(`/api/teacher/materials?staff_id=${encodeURIComponent(teacher.id)}`)
      .then((r) => r.json())
      .then((res) => {
        if (active && res.success && Array.isArray(res.materials)) {
          setMaterialsList(res.materials);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setMaterialsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeNav, teacher?.id]);

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setMaterialError(null);
    setUploadingMaterial(true);
    try {
      let fileKey = materialForm.file_url.trim();
      let fileMeta: Record<string, unknown> = {};
      if (materialFile) {
        const uploaded = await uploadToR2(materialFile, 'documents', setMaterialProgress);
        fileKey = uploaded.key;
        fileMeta = {
          file_name: uploaded.filename,
          file_size_bytes: uploaded.size,
          file_type: uploaded.contentType,
        };
      }
      if (!fileKey) {
        setMaterialError('Please choose a file to upload.');
        return;
      }      
      const res = await fetch('/api/teacher/materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staff_id: teacher?.id,
          teacher_name: teacher?.full_name,
          ...materialForm,
          file_url: fileKey,
          ...fileMeta,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMaterialError(json.error || 'Failed to upload document.');
        return;
      }
      if (json.material) {
        setMaterialsList((prev) => [json.material, ...prev]);
      }
      setShowUploadModal(false);
      setMaterialFile(null);
      setMaterialProgress(0);      
      setMaterialForm({
        title: '',
        subject: defaultMaterialSubject,
        class_grade: defaultMaterialGrade,
        section: defaultMaterialSection,
        description: '',
        file_url: '',
      });
    } catch (err) {
      setMaterialError(
        err instanceof StorageError ? err.message : 'Network error while saving study material.'
      );
    } finally {
      setUploadingMaterial(false);
    }
  };

  const handleDownloadMaterial = async (m: any) => {
    const url = String(m.fileUrl || m.file_url || '').trim();
    if (isR2Key(url)) {
      // Open the tab first so the browser doesn't block it, then point it at the signed link
      const win = window.open('', '_blank');
      try {
        const signed = await getDownloadUrl(url);
        if (win) {
          win.opener = null;
          win.location.href = signed;
        } else {
          window.location.href = signed;
        }
      } catch {
        win?.close();
        setMaterialError(
          'Could not open this file. Storage may not be configured in this environment.'
        );
      }
      return;
    }
    if (url && /^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    const content = `${m.title}\nClass: ${m.classGrade || m.class_grade || 'Class'} ${m.section || ''}\nSubject: ${m.subject || 'General'}\n\n${m.description || 'Study resource prepared by faculty.'}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${String(m.title || 'study-material').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(blobUrl);
  };
  if (activeNav === 'examinations') {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Live Examination Roster
            </span>
            <span className="text-xs font-bold text-slate-800">
              {data?.examDuties?.length || 0} Invigilation Duties Assigned
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            Official examination hall invigilation &amp; paper evaluation
          </span>
        </div>

        <div>
          <h4 className="text-xs font-bold text-slate-900 mb-2.5 flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-blue-600" />
            <span>Your Scheduled Examination Duties</span>
          </h4>
          {!data?.examDuties || data.examDuties.length === 0 ? (
            <div className="bg-white rounded-xl p-6 border border-slate-200/80 text-center">
              <Award className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">No Invigilation Duties Assigned</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Campus Administration has not assigned any hall supervision duties for your profile yet.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs divide-y divide-slate-100">
              {data.examDuties.map((duty: any, idx: number) => (
                <div
                  key={duty.id || idx}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                      <Award className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h5 className="text-xs font-bold text-slate-900">
                          {duty.exam_title || 'Academic Examination'}
                        </h5>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 text-slate-700">
                          {duty.role || 'Invigilator'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Hall / Room:{' '}
                        <span className="font-semibold text-slate-800">
                          {duty.room_number || 'Main Examination Hall'}
                        </span>
                        {duty.exam_phase ? ` • Phase: ${duty.exam_phase}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    <span className="text-[10px] font-semibold text-slate-700 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-md flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      <span>
                        {duty.exam_date
                          ? new Date(duty.exam_date).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })
                          : 'Scheduled'}
                      </span>
                      <span>•</span>
                      <span>
                        {duty.start_time && duty.end_time
                          ? `${duty.start_time} - ${duty.end_time}`
                          : duty.start_time || 'Time TBD'}
                      </span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Active Institutional Examinations ({data?.examinations?.length || 0})</span>
            </h4>
            <button
              type="button"
              onClick={() => setActiveNav('marks')}
              className="text-[11px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
            >
              <span>Jump to Marks Entry Register</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!data?.examinations || data.examinations.length === 0 ? (
            <div className="bg-white rounded-xl p-6 border border-slate-200/80 text-center">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">No Published Examinations</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Upcoming unit tests, periodic assessments, and term examinations will appear here
                once published by Campus Admin.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.examinations.map((ex: any) => (
                <div
                  key={ex.id}
                  className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {ex.phase}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {ex.status}
                      </span>
                    </div>
                    <h5 className="text-xs font-bold text-slate-900 mt-2 line-clamp-1">{ex.title}</h5>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {ex.academic_year} • Classes:{' '}
                      <span className="font-semibold text-slate-700">
                        {Array.isArray(ex.target_grades) ? ex.target_grades.join(', ') : 'All'}
                      </span>
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 text-[10px]">
                      {ex.start_date
                        ? new Date(ex.start_date).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })
                        : 'TBD'}{' '}
                      -{' '}
                      {ex.end_date
                        ? new Date(ex.end_date).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })
                        : 'TBD'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveNav('marks')}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px] transition-colors cursor-pointer"
                    >
                      Grade Papers
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeNav === 'marks') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedExamId}
              onChange={(e) => {
                setSelectedExamId(e.target.value);
                setSelectedMarksSubject('');
              }}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
            >
              {examinations.length === 0 ? (
                <option value="">No examinations published</option>
              ) : (
                examinations.map((ex: any) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                  </option>
                ))
              )}
            </select>

            <select
              value={selectedMarksClass}
              onChange={(e) => {
                setSelectedMarksClass(e.target.value);
                setSelectedMarksSubject('');
              }}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            {availableSubjects.length > 0 && (
              <select
                value={selectedMarksSubject}
                onChange={(e) => setSelectedMarksSubject(e.target.value)}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
              >
                {availableSubjects.map((s: any) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveMarks}
            disabled={marksSaving || marksExamLocked || marksRoster.length === 0 || !selectedExamId}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            {marksSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
            <span>{marksSaved ? 'Marks Saved!' : marksExamLocked ? 'Exam Locked' : 'Save Scores'}</span>
          </button>
        </div>

        {marksError && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            {marksError}
          </div>
        )}

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs overflow-x-auto">
          {examinations.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No published examinations available for marks entry yet.
            </div>
          ) : marksLoading ? (
            <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>Loading marks roster...</span>
            </div>
          ) : marksRoster.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No students found for the selected class and examination.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[11px]">
                  <th className="pb-2 px-2">Roll #</th>
                  <th className="pb-2 px-2">Student Name</th>
                  <th className="pb-2 px-2">Class</th>
                  <th className="pb-2 px-2 text-center">Absent</th>
                  <th className="pb-2 px-2">Score</th>
                  <th className="pb-2 px-2">Remarks</th>
                  <th className="pb-2 px-2">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {marksRoster.map((s: any) => {
                  const edit = marksEdits[s.student_id] || { marks_obtained: '', is_absent: false, remarks: '' };
                  const maxMarks = Number(s.max_marks || 100);
                  const numericScore = edit.marks_obtained === '' ? null : Number(edit.marks_obtained);
                  const pct = !edit.is_absent && numericScore !== null && Number.isFinite(numericScore)
                    ? (numericScore / maxMarks) * 100
                    : null;
                  const displayGrade = edit.is_absent
                    ? 'AB'
                    : pct !== null
                      ? pct >= 91 ? 'A1' : pct >= 81 ? 'A2' : pct >= 71 ? 'B1' : pct >= 61 ? 'B2' : pct >= 51 ? 'C1' : pct >= 41 ? 'C2' : pct >= 33 ? 'D' : 'E'
                      : (s.grade || 'Yet to mark');

                  return (
                    <tr key={s.student_id} className="hover:bg-slate-50">
                      <td className="py-2 px-2 font-bold text-slate-700">{s.roll_number || '—'}</td>
                      <td className="py-2 px-2 font-semibold text-slate-900">{s.student_name}</td>
                      <td className="py-2 px-2 text-slate-600">
                        {s.class_grade} - {s.section}
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="checkbox"
                          disabled={marksExamLocked}
                          checked={edit.is_absent}
                          onChange={(e) => {
                            setMarksSaved(false);
                            setMarksEdits((prev) => ({
                              ...prev,
                              [s.student_id]: { ...edit, is_absent: e.target.checked },
                            }));
                          }}
                          className="rounded text-rose-600"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max={maxMarks}
                            disabled={marksExamLocked || edit.is_absent}
                            placeholder="—"
                            value={edit.is_absent ? '' : edit.marks_obtained}
                            onChange={(e) => {
                              setMarksSaved(false);
                              setMarksEdits((prev) => ({
                                ...prev,
                                [s.student_id]: { ...edit, marks_obtained: e.target.value },
                              }));
                            }}
                            className="w-20 px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-center font-bold text-xs disabled:opacity-50"
                          />
                          <span className="text-[10px] text-slate-400">/ {maxMarks}</span>
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          disabled={marksExamLocked}
                          placeholder="Optional remarks"
                          value={edit.remarks}
                          onChange={(e) => {
                            setMarksSaved(false);
                            setMarksEdits((prev) => ({
                              ...prev,
                              [s.student_id]: { ...edit, remarks: e.target.value },
                            }));
                          }}
                          className="w-36 px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-[11px]"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-[9px] font-bold border',
                            edit.is_absent
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : numericScore !== null || s.grade
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                          )}
                        >
                          {displayGrade}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  if (activeNav === 'materials') {
    const displayedMaterials = materialsList.length > 0
      ? materialsList
      : (Array.isArray(data?.materials) ? data.materials : []);

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
            Digital Problem Sets &amp; Resources ({displayedMaterials.length})
          </span>
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Upload Document</span>
          </button>
        </div>
              {materialError && !showUploadModal && (
          <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-[11px]">
            {materialError}
          </div>
        )}

        {materialsLoading ? (
          <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
            <span>Loading study materials...</span>
          </div>
        ) : displayedMaterials.length === 0 ? (
          <div className="bg-white rounded-xl p-8 border border-slate-200/80 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-700">No study materials uploaded yet</p>
            <p className="text-[11px] text-slate-400">Upload lecture notes, formula banks, or worksheet links for your students.</p>
            <button
              type="button"
              onClick={() => { setMaterialError(null); setShowUploadModal(true); }}
              className="mt-2 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-100 cursor-pointer"
            >
              Upload First Resource
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {displayedMaterials.map((m: any) => (
              <div key={m.id || m.title} className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                <div>
                  <span className="text-[9px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                    {m.classGrade || m.class_grade || 'All Classes'}{m.section ? `-${m.section}` : ''} • {m.subject || 'Resource'}
                  </span>
                  <h4 className="text-xs font-bold text-slate-900 mt-2">{m.title}</h4>
                  <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">
                    {m.description || m.fileName || m.file_name || 'Digital Resource'}
                  </p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-xs">
                  <span className="text-[10px] text-slate-400 truncate max-w-[120px]">
                    {m.teacherName || teacher?.full_name || 'Faculty'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDownloadMaterial(m)}
                    className="text-indigo-600 font-semibold hover:underline flex items-center gap-1 text-[11px] cursor-pointer"
                  >
                    {/^https?:\/\//i.test(String(m.fileUrl || m.file_url || '')) ? (
                      <>
                        <ExternalLink className="w-3 h-3" /> Open Link
                      </>
                    ) : (
                      <>
                        <Download className="w-3 h-3" /> Download
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {showUploadModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-md p-5 border border-slate-200 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-slate-900">Upload Study Material</h3>
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {materialError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {materialError}
                </div>
              )}
              <form onSubmit={handleUploadMaterial} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Resource Title *</label>
                  <input
                    type="text"
                    required
                    value={materialForm.title}
                    onChange={(e) => setMaterialForm({ ...materialForm, title: e.target.value })}
                    placeholder="Quadratic Equations Formula Bank"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Class</label>
                    <input
                      type="text"
                      value={materialForm.class_grade}
                      onChange={(e) => setMaterialForm({ ...materialForm, class_grade: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Section</label>
                    <input
                      type="text"
                      value={materialForm.section}
                      onChange={(e) => setMaterialForm({ ...materialForm, section: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                    <input
                      type="text"
                      value={materialForm.subject}
                      onChange={(e) => setMaterialForm({ ...materialForm, subject: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                          <div>
                  <label className="block font-semibold text-slate-700 mb-1">Study File *</label>
                  <input
                    ref={materialFileRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xls,.xlsx,.docx,.pptx,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] || null;
                      e.target.value = '';
                      setMaterialFile(picked);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => materialFileRef.current?.click()}
                    className="w-full px-3 py-2 border border-dashed border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span className="truncate">
                      {materialFile ? materialFile.name : 'Choose a file (PDF, Word, PowerPoint, image or text, up to 10 MB)'}
                    </span>
                  </button>
                  {uploadingMaterial && materialFile && (
                    <p className="text-[10px] text-slate-500 mt-1">Uploading {materialProgress}%</p>
                  )}
                  <input
                    type="url"
                    value={materialForm.file_url}
                    onChange={(e) => setMaterialForm({ ...materialForm, file_url: e.target.value })}
                    placeholder="Or paste a link (https://...)"
                    className="w-full mt-2 px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Summary / Notes</label>
                  <textarea
                    rows={2}
                    value={materialForm.description}
                    onChange={(e) => setMaterialForm({ ...materialForm, description: e.target.value })}
                    placeholder="Key instructions or chapter coverage..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingMaterial}
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {uploadingMaterial && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{uploadingMaterial ? 'Publishing...' : 'Publish Material'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeNav === 'students') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
              {filteredStudents.length} Students Listed
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={studentSearchTerm}
              onChange={(e) => setStudentSearchTerm(e.target.value)}
              placeholder="Search name or roll #..."
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs w-44"
            />
            <select
              value={studentClassFilter}
              onChange={(e) => setStudentClassFilter(e.target.value)}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs"
            >
              <option value="all">All Grades</option>
              {Array.from(
                new Set(
                  allStudents
                    .map((s: any) => String(s.class_grade || '').replace(/\D/g, ''))
                    .filter(Boolean)
                )
              )
                .sort((a, b) => Number(a) - Number(b))
                .map((grade) => (
                  <option key={grade} value={grade}>
                    Class {grade}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[11px]">
                <th className="pb-2 px-2">Roll #</th>
                <th className="pb-2 px-2">Student Name</th>
                <th className="pb-2 px-2">Code</th>
                <th className="pb-2 px-2">Class &amp; Section</th>
                <th className="pb-2 px-2">Attendance</th>
                <th className="pb-2 px-2">Fee Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.map((s: any) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-2 font-bold text-slate-700">{s.roll_number || '—'}</td>
                  <td className="py-2.5 px-2 font-semibold text-slate-900">{s.full_name}</td>
                  <td className="py-2.5 px-2 text-slate-400 font-mono text-[10px]">
                    {s.student_code}
                  </td>
                  <td className="py-2.5 px-2 text-slate-700">
                    {s.class_grade} - {s.section}
                  </td>
                  <td className="py-2.5 px-2 font-semibold text-emerald-600">
                    {s.attendance_percentage ? `${s.attendance_percentage}%` : 'Yet to mark'}
                  </td>
                  <td className="py-2.5 px-2">
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {s.fee_status || 'Not specified'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return null;
}
