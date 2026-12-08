'use client';

import React from 'react';
import Link from 'next/link';
import {
  Check, Search, X, Activity, CalendarCheck2, FileCheck2,
  Award, CreditCard, AlertTriangle, ExternalLink, MessageSquare, Clock
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const STANDARD_GRADES = [
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
];

export interface ClassWorkspaceModalsProps {
  currentClass: any | null;
  classes: any[];
  teachers: any[];
  busy: string | null;

  // Add Students Drawer
  isAddDrawerOpen: boolean;
  setIsAddDrawerOpen: (open: boolean) => void;
  addSearch: string;
  setAddSearch: (q: string) => void;
  unassignedStudents: any[];
  selectedAddIds: Record<string, boolean>;
  setSelectedAddIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  selectedAddList: any[];
  handleAddStudentsAction: (mode: 'invite' | 'direct') => void;

  // Timetable Cell Modal
  editingCell: { day: string; period: any; existing?: any } | null;
  setEditingCell: (cell: { day: string; period: any; existing?: any } | null) => void;
  slotForm: {
    subject: string;
    subject_id: string;
    teacher_id: string;
    room_number: string;
    status: 'draft' | 'published';
  };
  setSlotForm: React.Dispatch<
    React.SetStateAction<{
      subject: string;
      subject_id: string;
      teacher_id: string;
      room_number: string;
      status: 'draft' | 'published';
    }>
  >;
  currentClassSubjects: any[];
  academicsSubjects: string[];
  classTimetableSlots?: any[];
  slotOccupancy: { busyTeachers: Map<string, string>; busyRooms: Map<string, string> };
  distinctRooms: string[];
  handleSaveSlot: (e: React.FormEvent) => void;
  handleClearSlot: () => void;

  // Transfer Students Modal
  isTransferOpen: boolean;
  setIsTransferOpen: (open: boolean) => void;
  selectedTransferIds: string[];
  transferTargetClassId: string;
  setTransferTargetClassId: (id: string) => void;
  handleTransferStudents: (e: React.FormEvent) => void;

  // Configure Grades Modal
  isGradeSetupOpen: boolean;
  setIsGradeSetupOpen: (open: boolean) => void;
  existingGradesSet: Set<string>;
  selectedSetupGrades: Record<string, boolean>;
  setSelectedSetupGrades: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  handleConfigureGrades: (e: React.FormEvent) => void;

  // Delete Confirmation Modal
  deleteTarget: any | null;
  setDeleteTarget: (cls: any | null) => void;
  handleConfirmDelete: () => void;

  // Student Class Pulse Slide-Over
  inspectedStudent: any | null;
  setInspectedStudent: (stu: any | null) => void;
}

export function ClassWorkspaceModals(props: ClassWorkspaceModalsProps) {
  const {
    currentClass,
    classes,
    teachers,
    busy,
    isAddDrawerOpen,
    setIsAddDrawerOpen,
    addSearch,
    setAddSearch,
    unassignedStudents,
    selectedAddIds,
    setSelectedAddIds,
    selectedAddList,
    handleAddStudentsAction,
    editingCell,
    setEditingCell,
    slotForm,
    setSlotForm,
    currentClassSubjects,
    academicsSubjects,
    classTimetableSlots = [],
    slotOccupancy,
    handleSaveSlot,
    handleClearSlot,
    isTransferOpen,
    setIsTransferOpen,
    selectedTransferIds,
    transferTargetClassId,
    setTransferTargetClassId,
    handleTransferStudents,
    isGradeSetupOpen,
    setIsGradeSetupOpen,
    existingGradesSet,
    selectedSetupGrades,
    setSelectedSetupGrades,
    handleConfigureGrades,
    deleteTarget,
    setDeleteTarget,
    handleConfirmDelete,
    inspectedStudent,
    setInspectedStudent,
  } = props;

  return (
    <>
      {/* SLIDE-OVER DRAWER: ADD STUDENTS (Unassigned Students) */}
      {isAddDrawerOpen && currentClass && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Add Students</h3>
                <span className="text-[11px] text-slate-500">
                  {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`}
                </span>
              </div>
              <button onClick={() => setIsAddDrawerOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder="Search unassigned students..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#185adb]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const allChecked = unassignedStudents.length > 0 && unassignedStudents.every((s) => selectedAddIds[s.id]);
                  const next: Record<string, boolean> = {};
                  if (!allChecked) unassignedStudents.forEach((s) => { next[s.id] = true; });
                  setSelectedAddIds(next);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Select All
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {unassignedStudents.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400">No Unassigned Students</div>
              ) : (
                unassignedStudents.map((stu) => (
                  <label
                    key={stu.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedAddIds[stu.id])}
                        onChange={(e) => setSelectedAddIds({ ...selectedAddIds, [stu.id]: e.target.checked })}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{stu.full_name}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{stu.student_code}</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-medium shrink-0">
                      Unassigned
                    </span>
                  </label>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">{selectedAddList.length} Selected</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedAddList.length === 0 || busy === 'direct'}
                  onClick={() => handleAddStudentsAction('direct')}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {busy === 'direct' ? 'Assigning...' : 'Assign to Class'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TIMETABLE SLOT EDITOR */}
      {editingCell && currentClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Assign Subject &amp; Faculty</h3>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap text-[11px] text-slate-500">
                  <span>
                    {editingCell.day} • {editingCell.period.label} ({editingCell.period.start_time} – {editingCell.period.end_time})
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold">
                    {currentClass.room_number ? `Room ${currentClass.room_number} (Year-long)` : 'Room set in Academics'}
                  </span>
                </div>
              </div>
              <button onClick={() => setEditingCell(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="p-5 space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-700">Subject *</label>
                  {currentClassSubjects.length > 0 && (
                    <span className="text-[10px] text-slate-400">
                      Scheduled / Target weekly periods
                    </span>
                  )}
                </div>

                {currentClassSubjects.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {currentClassSubjects.map((cs) => {
                        const scheduledCount = classTimetableSlots.filter(
                          (s) =>
                            !s.is_break &&
                            ((s.subject_id && s.subject_id === cs.subject_id) ||
                              String(s.subject || '').toLowerCase() === String(cs.subject_name || '').toLowerCase())
                        ).length;
                        const targetCount = Number(cs.periods_per_week) || 5;
                        const selected =
                          slotForm.subject_id === cs.subject_id ||
                          String(slotForm.subject || '').toLowerCase() === String(cs.subject_name || '').toLowerCase();
                        const quotaMet = scheduledCount >= targetCount;

                        return (
                          <button
                            key={cs.id || cs.subject_id}
                            type="button"
                            onClick={() => {
                              const matchedTeachers = teachers.filter(
                                (t) =>
                                  (Array.isArray(t.subject_ids) && t.subject_ids.includes(cs.subject_id)) ||
                                  (Array.isArray(t.subjects) &&
                                    t.subjects.some((sn: string) => sn.toLowerCase().includes(String(cs.subject_name || '').toLowerCase())))
                              );
                              const freeMatched = matchedTeachers.find((t) => !slotOccupancy.busyTeachers.has(t.id));
                              const nextTeacherId =
                                cs.teacher_id && !slotOccupancy.busyTeachers.has(cs.teacher_id)
                                  ? cs.teacher_id
                                  : freeMatched?.id || slotForm.teacher_id;

                              setSlotForm((prev) => ({
                                ...prev,
                                subject_id: cs.subject_id,
                                subject: cs.subject_name,
                                teacher_id: nextTeacherId,
                              }));
                            }}
                            className={cn(
                              'px-2.5 py-1.5 rounded-xl border text-left transition-all flex items-center gap-1.5 cursor-pointer',
                              selected
                                ? 'bg-[#185adb] text-white border-[#185adb] shadow-xs'
                                : quotaMet
                                ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:border-emerald-300'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-sky-300 hover:bg-sky-50/60'
                            )}
                          >
                            <span className="font-semibold">{cs.subject_name}</span>
                            <span
                              className={cn(
                                'text-[10px] font-mono px-1.5 py-0.2 rounded-md',
                                selected
                                  ? 'bg-white/20 text-white'
                                  : quotaMet
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-white text-slate-500 border border-slate-200/70'
                              )}
                            >
                              {scheduledCount}/{targetCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <select
                      required
                      value={slotForm.subject_id || slotForm.subject}
                      onChange={(e) => {
                        const val = e.target.value;
                        const mapped = currentClassSubjects.find((cs) => cs.subject_id === val || cs.subject_name === val);
                        if (mapped) {
                          setSlotForm((prev) => ({
                            ...prev,
                            subject_id: mapped.subject_id,
                            subject: mapped.subject_name,
                            teacher_id:
                              mapped.teacher_id && !slotOccupancy.busyTeachers.has(mapped.teacher_id)
                                ? mapped.teacher_id
                                : prev.teacher_id,
                          }));
                        } else {
                          setSlotForm((prev) => ({ ...prev, subject_id: '', subject: val }));
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    >
                      <option value="">Or pick class subject...</option>
                      {currentClassSubjects.map((cs) => (
                        <option key={cs.id} value={cs.subject_id}>
                          {cs.subject_name} ({cs.subject_code})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {academicsSubjects.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {academicsSubjects.map((sub) => {
                          const active = String(slotForm.subject || '').toLowerCase() === sub.toLowerCase();
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => setSlotForm((prev) => ({ ...prev, subject: sub, subject_id: '' }))}
                              className={cn(
                                'px-2.5 py-1 rounded-xl border font-medium cursor-pointer transition-colors',
                                active
                                  ? 'bg-[#185adb] text-white border-[#185adb]'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-sky-300'
                              )}
                            >
                              {sub}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <input
                      type="text"
                      required
                      list="class-subjects-list"
                      value={slotForm.subject}
                      onChange={(e) => setSlotForm({ ...slotForm, subject: e.target.value, subject_id: '' })}
                      placeholder="Type or pick subject (e.g. Mathematics)"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                    <datalist id="class-subjects-list">
                      {academicsSubjects.map((sub) => (
                        <option key={sub} value={sub} />
                      ))}
                    </datalist>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Faculty *</label>
                <select
                  required
                  value={slotForm.teacher_id}
                  onChange={(e) => setSlotForm({ ...slotForm, teacher_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                >
                  <option value="">Select Faculty</option>
                  {(() => {
                    const subLower = String(slotForm.subject || '').toLowerCase();
                    const matched =
                      slotForm.subject_id || subLower
                        ? teachers.filter(
                            (t) =>
                              (slotForm.subject_id && Array.isArray(t.subject_ids) && t.subject_ids.includes(slotForm.subject_id)) ||
                              (subLower &&
                                Array.isArray(t.subjects) &&
                                t.subjects.some((sn: string) => sn.toLowerCase().includes(subLower) || subLower.includes(sn.toLowerCase())))
                          )
                        : [];
                    const list = matched.length > 0 ? matched : teachers;
                    return list.map((t) => {
                      const bookedIn = slotOccupancy.busyTeachers.get(t.id);
                      return (
                        <option key={t.id} value={t.id} disabled={Boolean(bookedIn)}>
                          {t.full_name}{matched.length > 0 ? ' ✓' : ''}{bookedIn ? ` (Booked: ${bookedIn})` : ''}
                        </option>
                      );
                    });
                  })()}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                {editingCell.existing?.id ? (
                  <button
                    type="button"
                    disabled={busy === 'clear_slot'}
                    onClick={handleClearSlot}
                    className="px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditingCell(null)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy === 'save_slot'}
                    className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'save_slot' ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TRANSFER STUDENTS */}
      {isTransferOpen && currentClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Transfer Students</h3>
              <button onClick={() => setIsTransferOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTransferStudents} className="p-5 space-y-4 text-xs">
              <div className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 font-medium">
                Moving {selectedTransferIds.length} student(s) from {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`}
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Target Class *</label>
                <select
                  required
                  value={transferTargetClassId}
                  onChange={(e) => setTransferTargetClassId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                >
                  <option value="">Select Class</option>
                  {classes
                    .filter((c) => c.id !== currentClass.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.class_label || `${c.class_grade}-${c.section}`}
                      </option>
                    ))}
                </select>
              </div>
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsTransferOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy === 'transfer' || !transferTargetClassId}
                  className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer disabled:opacity-40"
                >
                  {busy === 'transfer' ? 'Moving...' : 'Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIGURE GRADES */}
      {isGradeSetupOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Configure Grades</h3>
              <button onClick={() => setIsGradeSetupOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfigureGrades} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {STANDARD_GRADES.map((grade) => {
                  const alreadyExists = existingGradesSet.has(grade.toLowerCase());
                  const checked = alreadyExists || Boolean(selectedSetupGrades[grade]);
                  return (
                    <button
                      key={grade}
                      type="button"
                      disabled={alreadyExists}
                      onClick={() => setSelectedSetupGrades((prev) => ({ ...prev, [grade]: !prev[grade] }))}
                      className={cn(
                        'px-3 py-2.5 rounded-xl border text-left flex items-center justify-between transition-all',
                        alreadyExists
                          ? 'bg-emerald-50/60 border-emerald-200 text-emerald-700 cursor-not-allowed'
                          : checked
                          ? 'bg-sky-50/80 border-[#185adb] text-[#185adb] cursor-pointer'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white cursor-pointer'
                      )}
                    >
                      <span className="font-semibold">{grade}</span>
                      <div
                        className={cn(
                          'w-4 h-4 rounded-md border flex items-center justify-center',
                          alreadyExists
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : checked
                            ? 'bg-[#185adb] border-[#185adb] text-white'
                            : 'border-slate-300 bg-white'
                        )}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsGradeSetupOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy === 'configure'}
                  className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy === 'configure' ? 'Adding...' : 'Add Grades'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DELETE CONFIRMATION */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Delete Class</h3>
              <button onClick={() => setDeleteTarget(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="font-semibold text-slate-900">
                Delete {deleteTarget.class_label || `${deleteTarget.class_grade}-${deleteTarget.section}`}?
              </div>
              {Number(deleteTarget.active_count || 0) > 0 ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                  {deleteTarget.active_count} enrolled student{deleteTarget.active_count === 1 ? '' : 's'} will be unassigned.
                </div>
              ) : (
                <div className="text-slate-500">This removes the section permanently.</div>
              )}
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy === 'delete'}
                  onClick={handleConfirmDelete}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy === 'delete' ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SLIDE-OVER DRAWER: STUDENT CLASS PULSE */}
      {inspectedStudent && currentClass && (() => {
        const stu = inspectedStudent;
        const att = stu.attendance_metrics || {};
        const assign = stu.assignment_metrics || {};
        const exam = stu.exam_metrics || {};
        const leaves = stu.leave_metrics || {};
        const disc = stu.discipline_metrics || {};
        const clsAssignments: any[] = Array.isArray(currentClass.class_assignments) ? currentClass.class_assignments : [];
        const submittedIds = new Set<string>(Array.isArray(assign.submitted_assignment_ids) ? assign.submitted_assignment_ids : []);
        const attPct = att.percentage !== null && att.percentage !== undefined ? Number(att.percentage) : null;
        const dueAmt = Number(stu.fee_amount_due || 0);
        const recentRemarks: any[] = Array.isArray(stu.remarks) ? stu.remarks.slice(0, 3) : [];
        const openGrievances: any[] = Array.isArray(stu.grievances)
          ? stu.grievances.filter((g: any) => String(g.status || '').toLowerCase() !== 'resolved')
          : [];

        return (
          <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-xs">
            <div className="bg-white w-full max-w-lg h-full shadow-2xl border-l border-slate-200 flex flex-col">
              {/* Header */}
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-sky-50 text-[#185adb]">
                      <Activity className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 truncate">{stu.full_name}</h3>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                    {stu.student_code} • Roll #{stu.roll_number || '—'} • {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`}
                  </p>
                </div>
                <button
                  onClick={() => setInspectedStudent(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                {/* KPI Snapshot Grid */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                      <span>Attendance</span>
                      <CalendarCheck2 className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span
                        className={cn(
                          'text-lg font-bold',
                          attPct === null ? 'text-slate-400' : attPct >= 85 ? 'text-emerald-600' : attPct >= 75 ? 'text-amber-600' : 'text-red-600'
                        )}
                      >
                        {attPct !== null ? `${attPct}%` : '—'}
                      </span>
                      {Number(att.total_days || 0) > 0 && (
                        <span className="text-[10px] text-slate-500">
                          {att.present_days}P / {att.absent_days}A / {att.leave_days}L ({att.total_days}d)
                        </span>
                      )}
                    </div>
                    {att.last_date && (
                      <div className="text-[10px] text-slate-500">
                        Last ({att.last_date}): <span className="font-semibold text-slate-700">{att.last_status}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                      <span>Assignments Attempted</span>
                      <FileCheck2 className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold text-slate-900">
                        {assign.attempted_count || 0}
                        <span className="text-xs font-medium text-slate-400"> / {clsAssignments.length}</span>
                      </span>
                      {assign.avg_score_pct !== null && assign.avg_score_pct !== undefined && (
                        <span className="text-[10px] font-semibold text-[#185adb]">
                          {assign.avg_score_pct}% avg
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {assign.graded_count || 0} evaluated • {Math.max(0, clsAssignments.length - Number(assign.attempted_count || 0))} pending
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                      <span>Exam Average</span>
                      <Award className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold text-slate-900">
                        {exam.avg_percentage !== null && exam.avg_percentage !== undefined ? `${exam.avg_percentage}%` : '—'}
                      </span>
                      {Number(exam.papers_graded || 0) > 0 && (
                        <span className="text-[10px] text-slate-500">
                          {exam.papers_passed}/{exam.papers_graded} passed
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {exam.exams_count || 0} exam(s) recorded
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                      <span>Fees & Standing</span>
                      <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span
                        className={cn(
                          'text-sm font-bold uppercase',
                          stu.fee_status === 'paid' && dueAmt <= 0 ? 'text-emerald-600' : 'text-amber-600'
                        )}
                      >
                        {stu.fee_status === 'paid' && dueAmt <= 0 ? 'Paid' : dueAmt > 0 ? `₹${dueAmt.toLocaleString('en-IN')} Due` : stu.fee_status || 'Due'}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {leaves.pending_count || 0} pending leave • {disc.open_grievances || 0} open flag
                    </div>
                  </div>
                </div>

                {/* Guardian Contact */}
                {(stu.parent_name || stu.parent_phone) && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-medium block">Guardian</span>
                      <span className="font-semibold text-slate-800">{stu.parent_name || '—'}</span>
                    </div>
                    <span className="font-mono text-slate-600">{stu.parent_phone || '—'}</span>
                  </div>
                )}

                {/* Assignments Status Checklist */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-800">Class Assignments ({clsAssignments.length})</h4>
                    <span className="text-[10px] text-slate-500">
                      {assign.attempted_count || 0} attempted
                    </span>
                  </div>
                  {clsAssignments.length === 0 ? (
                    <div className="p-3 rounded-xl border border-dashed border-slate-200 text-center text-slate-400 text-[11px]">
                      No assignments issued to this class yet.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {clsAssignments.slice(0, 12).map((a: any) => {
                        const attempted = submittedIds.has(String(a.id));
                        return (
                          <div
                            key={a.id}
                            className="px-3 py-2 rounded-xl border border-slate-200/80 flex items-center justify-between gap-2 bg-white"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-800 truncate">{a.title}</div>
                              <div className="text-[10px] text-slate-500">
                                {a.subject} • Due {a.due_date ? String(a.due_date).slice(0, 10) : '—'}
                              </div>
                            </div>
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0',
                                attempted
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              )}
                            >
                              {attempted ? 'Attempted' : 'Pending'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Open Grievances / Recent Faculty Remarks */}
                {(openGrievances.length > 0 || recentRemarks.length > 0) && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                      <span>Alerts & Recent Remarks</span>
                    </h4>
                    {openGrievances.map((g: any, idx: number) => (
                      <div key={g.id || idx} className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-semibold">{g.title || g.category || 'Open Grievance'}</div>
                          {g.description && <p className="text-[11px] text-amber-800/90 mt-0.5">{g.description}</p>}
                        </div>
                      </div>
                    ))}
                    {recentRemarks.map((r: any, idx: number) => (
                      <div key={r.id || idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
                        <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                          <span className="font-semibold text-slate-600">{r.author || r.teacher_name || 'Faculty'}</span>
                          <span>{r.date ? String(r.date).slice(0, 10) : ''}</span>
                        </div>
                        <p className="text-[11px] text-slate-700">{r.note || r.remark || r.text || r.title}</p>
                      </div>
                    ))}
                  </div>
                )}

                {leaves.pending_count > 0 && (
                  <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-[#185adb]" />
                    <span className="font-medium">{leaves.pending_count} pending leave request(s) awaiting review.</span>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setInspectedStudent(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-medium cursor-pointer"
                >
                  Close
                </button>
                <Link
                  href={`/institution/students/${stu.id}`}
                  className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Full Student Profile</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
