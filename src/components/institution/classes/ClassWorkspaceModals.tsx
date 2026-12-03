'use client';

import React from 'react';
import { Check, Search, X } from 'lucide-react';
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
    slotOccupancy,
    distinctRooms,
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
                  disabled={selectedAddList.length === 0 || busy === 'invite'}
                  onClick={() => handleAddStudentsAction('invite')}
                  className="px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50 text-[#185adb] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {busy === 'invite' ? 'Sending...' : 'Send Invites'}
                </button>
                <button
                  type="button"
                  disabled={selectedAddList.length === 0 || busy === 'direct'}
                  onClick={() => handleAddStudentsAction('direct')}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {busy === 'direct' ? 'Enrolling...' : 'Direct Enroll'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TIMETABLE SLOT EDITOR */}
      {editingCell && currentClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Assign Period</h3>
                <span className="text-[11px] text-slate-500">
                  {editingCell.day} • {editingCell.period.label}
                </span>
              </div>
              <button onClick={() => setEditingCell(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
                {currentClassSubjects.length > 0 ? (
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
                          teacher_id: mapped.teacher_id && !slotOccupancy.busyTeachers.has(mapped.teacher_id) ? mapped.teacher_id : prev.teacher_id,
                        }));
                      } else {
                        setSlotForm((prev) => ({ ...prev, subject_id: '', subject: val }));
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  >
                    <option value="">Select Class Subject</option>
                    {currentClassSubjects.map((cs) => (
                      <option key={cs.id} value={cs.subject_id}>
                        {cs.subject_name} ({cs.subject_code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      type="text"
                      required
                      list="class-subjects-list"
                      value={slotForm.subject}
                      onChange={(e) => setSlotForm({ ...slotForm, subject: e.target.value, subject_id: '' })}
                      placeholder="Mathematics"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                    <datalist id="class-subjects-list">
                      {academicsSubjects.map((sub) => (
                        <option key={sub} value={sub} />
                      ))}
                    </datalist>
                  </>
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
                    const matched = slotForm.subject_id
                      ? teachers.filter((t) => Array.isArray(t.subject_ids) && t.subject_ids.includes(slotForm.subject_id))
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

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Room</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={slotForm.room_number}
                    onChange={(e) => setSlotForm({ ...slotForm, room_number: e.target.value })}
                    placeholder="Room #"
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                  <select
                    value={slotForm.room_number}
                    onChange={(e) => setSlotForm({ ...slotForm, room_number: e.target.value })}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  >
                    <option value="">Pick Room</option>
                    {distinctRooms.map((r) => {
                      const bookedIn = slotOccupancy.busyRooms.get(r);
                      return (
                        <option key={r} value={r} disabled={Boolean(bookedIn)}>
                          {r}{bookedIn ? ` (Booked: ${bookedIn})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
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
    </>
  );
}
