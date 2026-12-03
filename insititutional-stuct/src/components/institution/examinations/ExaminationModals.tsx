'use client';

import React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const EXAM_PHASES = [
  'Unit Test',
  'Periodic Assessment',
  'Mid-Term Examination',
  'Half-Yearly Examination',
  'Pre-Board Examination',
  'Annual Examination',
  'Final Examination',
];

export const EXAM_STATUSES = [
  'Draft',
  'Scheduled',
  'Ongoing',
  'Completed',
  'Evaluating',
  'Published',
] as const;

export interface ExamFormState {
  title: string;
  academic_year: string;
  phase: string;
  grading_scale_name: string;
  start_date: string;
  end_date: string;
  instructions: string;
  status: string;
  target_grades: string[];
  sections: string[];
  subjects: { name: string; code: string; max_marks: number; passing_marks: number }[];
}

export interface PaperFormState {
  class_grade: string;
  section: string;
  subject: string;
  paper_code: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  max_marks: number;
  passing_marks: number;
  exam_mode: string;
  room_number: string;
}

export interface RoomFormState {
  name: string;
  room_number: string;
  building: string;
  floor: string;
  capacity: number;
  bench_count: number;
  students_per_bench: number;
  row_count: number;
  col_count: number;
  arrangement_type: string;
}

export interface DutyFormState {
  staff_id: string;
  room_number: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  role: string;
}

interface ExaminationModalsProps {
  busyAction: string | null;
  yearOptions: string[];
  gradingScales: any[];
  availableClasses: string[];
  availableSections: string[];
  suggestedClassSubjects: string[];
  classSubjects: any[];
  subjectsCatalog: any[];
  rooms: any[];
  faculty: any[];

  isExamModalOpen: boolean;
  setIsExamModalOpen: (open: boolean) => void;
  editingExamId: string | null;
  examForm: ExamFormState;
  setExamForm: React.Dispatch<React.SetStateAction<ExamFormState>>;
  newSubjectInput: { name: string; max_marks: number; passing_marks: number };
  setNewSubjectInput: React.Dispatch<
    React.SetStateAction<{ name: string; max_marks: number; passing_marks: number }>
  >;
  handleSaveExam: (e: React.FormEvent) => void;

  isPaperModalOpen: boolean;
  setIsPaperModalOpen: (open: boolean) => void;
  editingPaperId: string | null;
  paperForm: PaperFormState;
  setPaperForm: React.Dispatch<React.SetStateAction<PaperFormState>>;
  handleSavePaper: (e: React.FormEvent) => void;

  isRoomModalOpen: boolean;
  setIsRoomModalOpen: (open: boolean) => void;
  roomForm: RoomFormState;
  setRoomForm: React.Dispatch<React.SetStateAction<RoomFormState>>;
  handleCreateRoom: (e: React.FormEvent) => void;

  isDutyModalOpen: boolean;
  setIsDutyModalOpen: (open: boolean) => void;
  dutyForm: DutyFormState;
  setDutyForm: React.Dispatch<React.SetStateAction<DutyFormState>>;
  handleAssignDuty: (e: React.FormEvent) => void;
}

export function ExaminationModals({
  busyAction,
  yearOptions,
  gradingScales,
  availableClasses,
  availableSections,
  suggestedClassSubjects,
  classSubjects,
  subjectsCatalog,
  rooms,
  faculty,
  isExamModalOpen,
  setIsExamModalOpen,
  editingExamId,
  examForm,
  setExamForm,
  newSubjectInput,
  setNewSubjectInput,
  handleSaveExam,
  isPaperModalOpen,
  setIsPaperModalOpen,
  editingPaperId,
  paperForm,
  setPaperForm,
  handleSavePaper,
  isRoomModalOpen,
  setIsRoomModalOpen,
  roomForm,
  setRoomForm,
  handleCreateRoom,
  isDutyModalOpen,
  setIsDutyModalOpen,
  dutyForm,
  setDutyForm,
  handleAssignDuty,
}: ExaminationModalsProps) {
  return (
    <>
      {isExamModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingExamId ? 'Edit Examination' : 'Create Examination'}
              </h3>
              <button
                type="button"
                onClick={() => setIsExamModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExam} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={examForm.title}
                  onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                  placeholder="e.g. Mid-Term Examination 2026"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Session</label>
                  <select
                    value={examForm.academic_year}
                    onChange={(e) => setExamForm({ ...examForm, academic_year: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phase</label>
                  <select
                    value={examForm.phase}
                    onChange={(e) => setExamForm({ ...examForm, phase: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {EXAM_PHASES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Grading Scale</label>
                  <select
                    value={examForm.grading_scale_name}
                    onChange={(e) => setExamForm({ ...examForm, grading_scale_name: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="CBSE 9-Point Scale">CBSE 9-Point Scale</option>
                    {gradingScales.map((gs) => (
                      <option key={gs.id} value={gs.scale_name}>
                        {gs.scale_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Start Date {examForm.status !== 'Draft' && '*'}
                  </label>
                  <input
                    type="date"
                    required={examForm.status !== 'Draft'}
                    value={examForm.start_date}
                    onChange={(e) => setExamForm({ ...examForm, start_date: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    End Date {examForm.status !== 'Draft' && '*'}
                  </label>
                  <input
                    type="date"
                    required={examForm.status !== 'Draft'}
                    value={examForm.end_date}
                    onChange={(e) => setExamForm({ ...examForm, end_date: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={examForm.status}
                    onChange={(e) => setExamForm({ ...examForm, status: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    {EXAM_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">
                    Target Classes * ({examForm.target_grades.length})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setExamForm({
                        ...examForm,
                        target_grades:
                          examForm.target_grades.length === availableClasses.length
                            ? []
                            : [...availableClasses],
                      })
                    }
                    className="text-[11px] font-semibold text-emerald-600 hover:underline cursor-pointer"
                  >
                    {examForm.target_grades.length === availableClasses.length ? 'Clear' : 'Select All'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableClasses.map((cls) => {
                    const active = examForm.target_grades.includes(cls);
                    return (
                      <button
                        type="button"
                        key={cls}
                        onClick={() =>
                          setExamForm({
                            ...examForm,
                            target_grades: active
                              ? examForm.target_grades.filter((g) => g !== cls)
                              : [...examForm.target_grades, cls],
                          })
                        }
                        className={cn(
                          'px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer',
                          active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        )}
                      >
                        {cls}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Sections * ({examForm.sections.length})
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {availableSections.map((sec) => {
                    const active = examForm.sections.includes(sec);
                    return (
                      <button
                        type="button"
                        key={sec}
                        onClick={() =>
                          setExamForm({
                            ...examForm,
                            sections: active
                              ? examForm.sections.filter((s) => s !== sec)
                              : [...examForm.sections, sec],
                          })
                        }
                        className={cn(
                          'px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer',
                          active
                            ? 'bg-blue-50 text-blue-700 border-blue-300'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        )}
                      >
                        {sec}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="block font-semibold text-slate-700">
                  Subjects {examForm.status !== 'Draft' && '*'} (Name, Max, Pass)
                </label>
                {suggestedClassSubjects.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {suggestedClassSubjects.map((subName) => {
                      const exists = examForm.subjects.some(
                        (s) => s.name.toLowerCase() === subName.toLowerCase()
                      );
                      if (exists) return null;
                      return (
                        <button
                          key={subName}
                          type="button"
                          onClick={() =>
                            setExamForm({
                              ...examForm,
                              subjects: [
                                ...examForm.subjects,
                                {
                                  name: subName,
                                  code: subName.slice(0, 4).toUpperCase(),
                                  max_marks: 100,
                                  passing_marks: 33,
                                },
                              ],
                            })
                          }
                          className="px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-medium cursor-pointer"
                        >
                          + {subName}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Subject name"
                    value={newSubjectInput.name}
                    onChange={(e) => setNewSubjectInput({ ...newSubjectInput, name: e.target.value })}
                    className="col-span-6 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Max"
                    title="Max Marks"
                    value={newSubjectInput.max_marks}
                    onChange={(e) =>
                      setNewSubjectInput({ ...newSubjectInput, max_marks: Number(e.target.value) })
                    }
                    className="col-span-2 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Pass"
                    title="Passing Marks"
                    value={newSubjectInput.passing_marks}
                    onChange={(e) =>
                      setNewSubjectInput({
                        ...newSubjectInput,
                        passing_marks: Number(e.target.value),
                      })
                    }
                    className="col-span-2 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSubjectInput.name.trim()) return;
                      const name = newSubjectInput.name.trim();
                      setExamForm({
                        ...examForm,
                        subjects: [
                          ...examForm.subjects,
                          {
                            name,
                            code: name.slice(0, 4).toUpperCase(),
                            max_marks: newSubjectInput.max_marks || 100,
                            passing_marks: newSubjectInput.passing_marks ?? 33,
                          },
                        ],
                      });
                      setNewSubjectInput({ name: '', max_marks: 100, passing_marks: 33 });
                    }}
                    className="col-span-2 px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {examForm.subjects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {examForm.subjects.map((s, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium"
                      >
                        {s.name} ({s.passing_marks}/{s.max_marks})
                        <button
                          type="button"
                          onClick={() =>
                            setExamForm({
                              ...examForm,
                              subjects: examForm.subjects.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <label className="block font-semibold text-slate-700 mb-1">
                  Admit Card Instructions
                </label>
                <textarea
                  rows={2}
                  value={examForm.instructions}
                  onChange={(e) => setExamForm({ ...examForm, instructions: e.target.value })}
                  placeholder="Optional hall ticket rules shown on Student Admit Cards..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsExamModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'create_exam'}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === 'create_exam'
                    ? 'Saving...'
                    : editingExamId
                    ? 'Update Exam'
                    : 'Save Exam'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isPaperModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingPaperId ? 'Edit Paper Schedule' : 'Schedule Paper'}
              </h3>
              <button
                type="button"
                onClick={() => setIsPaperModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePaper} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Class *</label>
                  <select
                    value={paperForm.class_grade}
                    onChange={(e) => setPaperForm({ ...paperForm, class_grade: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {availableClasses.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Section *</label>
                  <select
                    value={paperForm.section}
                    onChange={(e) => setPaperForm({ ...paperForm, section: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {availableSections.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
                  <input
                    type="text"
                    required
                    list="exam-paper-subjects"
                    value={paperForm.subject}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matchCatalog = subjectsCatalog.find(
                        (s) => s.name.toLowerCase() === val.toLowerCase()
                      );
                      setPaperForm((prev) => ({
                        ...prev,
                        subject: val,
                        paper_code:
                          matchCatalog && !prev.paper_code
                            ? `${matchCatalog.code}-${prev.class_grade.replace(/\D/g, '') || '01'}`
                            : prev.paper_code,
                        max_marks: matchCatalog
                          ? Number(matchCatalog.default_max_marks) || prev.max_marks
                          : prev.max_marks,
                        passing_marks: matchCatalog
                          ? Number(matchCatalog.default_passing_marks) ?? prev.passing_marks
                          : prev.passing_marks,
                      }));
                    }}
                    placeholder="e.g. Mathematics"
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                  <datalist id="exam-paper-subjects">
                    {Array.from(
                      new Set([
                        ...classSubjects.map((cs) => cs.subject_name),
                        ...subjectsCatalog.map((s) => s.name),
                      ])
                    ).map((subName) => (
                      <option key={subName} value={subName} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Paper Code</label>
                  <input
                    type="text"
                    value={paperForm.paper_code}
                    onChange={(e) => setPaperForm({ ...paperForm, paper_code: e.target.value })}
                    placeholder="MATH-10"
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Exam Date *</label>
                  <input
                    type="date"
                    required
                    value={paperForm.exam_date}
                    onChange={(e) => setPaperForm({ ...paperForm, exam_date: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Time</label>
                  <input
                    type="text"
                    value={paperForm.start_time}
                    onChange={(e) => setPaperForm({ ...paperForm, start_time: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Time</label>
                  <input
                    type="text"
                    value={paperForm.end_time}
                    onChange={(e) => setPaperForm({ ...paperForm, end_time: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mins</label>
                  <input
                    type="number"
                    min={15}
                    value={paperForm.duration_minutes}
                    onChange={(e) =>
                      setPaperForm({ ...paperForm, duration_minutes: Number(e.target.value) })
                    }
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mode</label>
                  <select
                    value={paperForm.exam_mode}
                    onChange={(e) => setPaperForm({ ...paperForm, exam_mode: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Written">Written</option>
                    <option value="Practical">Practical</option>
                    <option value="Viva">Viva</option>
                    <option value="Online">Online</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max</label>
                  <input
                    type="number"
                    value={paperForm.max_marks}
                    onChange={(e) =>
                      setPaperForm({ ...paperForm, max_marks: Number(e.target.value) })
                    }
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pass</label>
                  <input
                    type="number"
                    value={paperForm.passing_marks}
                    onChange={(e) =>
                      setPaperForm({ ...paperForm, passing_marks: Number(e.target.value) })
                    }
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Room</label>
                  <select
                    value={paperForm.room_number}
                    onChange={(e) => setPaperForm({ ...paperForm, room_number: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="">TBD</option>
                    {rooms.map((r) => (
                      <option key={r.id} value={r.room_number}>
                        {r.room_number}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsPaperModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'add_paper'}
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  {busyAction === 'add_paper'
                    ? 'Saving...'
                    : editingPaperId
                    ? 'Update Paper'
                    : 'Add Paper'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isRoomModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Add Examination Room</h3>
              <button
                type="button"
                onClick={() => setIsRoomModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRoom} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Hall Name *</label>
                <input
                  type="text"
                  required
                  value={roomForm.name}
                  onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                  placeholder="e.g. Examination Hall A"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Room Code *</label>
                  <input
                    type="text"
                    required
                    value={roomForm.room_number}
                    onChange={(e) => setRoomForm({ ...roomForm, room_number: e.target.value })}
                    placeholder="e.g. HALL-A"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Capacity</label>
                  <input
                    type="number"
                    value={roomForm.capacity}
                    onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Rows</label>
                  <input
                    type="number"
                    value={roomForm.row_count}
                    onChange={(e) => setRoomForm({ ...roomForm, row_count: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Cols</label>
                  <input
                    type="number"
                    value={roomForm.col_count}
                    onChange={(e) => setRoomForm({ ...roomForm, col_count: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Per Bench</label>
                  <input
                    type="number"
                    min={1}
                    max={3}
                    value={roomForm.students_per_bench}
                    onChange={(e) =>
                      setRoomForm({ ...roomForm, students_per_bench: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRoomModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'add_room'}
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold"
                >
                  Save Room
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDutyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Assign Faculty Invigilator</h3>
              <button
                type="button"
                onClick={() => setIsDutyModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignDuty} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Faculty Member *</label>
                <select
                  required
                  value={dutyForm.staff_id}
                  onChange={(e) => setDutyForm({ ...dutyForm, staff_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="">Select faculty...</option>
                  {faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.full_name} ({f.staff_code} • {f.designation})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hall / Room *</label>
                  <select
                    required
                    value={dutyForm.room_number}
                    onChange={(e) => setDutyForm({ ...dutyForm, room_number: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="">Select room...</option>
                    {rooms.map((r) => (
                      <option key={r.id} value={r.room_number}>
                        {r.name} ({r.room_number})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Role</label>
                  <select
                    value={dutyForm.role}
                    onChange={(e) => setDutyForm({ ...dutyForm, role: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Room Invigilator">Room Invigilator</option>
                    <option value="Chief Invigilator">Chief Invigilator</option>
                    <option value="Flying Squad">Flying Squad</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={dutyForm.exam_date}
                    onChange={(e) => setDutyForm({ ...dutyForm, exam_date: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Start</label>
                  <input
                    type="text"
                    value={dutyForm.start_time}
                    onChange={(e) => setDutyForm({ ...dutyForm, start_time: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">End</label>
                  <input
                    type="text"
                    value={dutyForm.end_time}
                    onChange={(e) => setDutyForm({ ...dutyForm, end_time: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsDutyModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'add_duty'}
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold"
                >
                  Assign Duty
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
