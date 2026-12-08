'use client';

import React from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Plus,
  X,
  Trash2,
  ArrowUpRight,
  Clock,
  Send,
  CreditCard,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

interface ClassAcademicsTabProps {
  currentClass: any;
  classes?: any[];
  teachers: any[];
  teacherHomeroomMap: Map<string, any>;
  academicsForm: {
    class_label: string;
    room_number: string;
    academic_year: string;
    homeroom_teacher_id: string;
    subjects: string[];
  };
  setAcademicsForm: React.Dispatch<React.SetStateAction<any>>;
  subjectDraft: string;
  setSubjectDraft: (val: string) => void;
  addSubjectChip: () => void;
  handleSaveAcademics: (e: React.FormEvent) => void;
  handleInviteHomeroomTeacher?: () => void;
  busy: string | null;
  feeForm: Record<string, number>;
  setFeeForm: React.Dispatch<React.SetStateAction<any>>;
  totalFeePreview: number;
  handleSaveFeeStructure: (e: React.FormEvent) => void;
  currentClassSubjects: any[];
  subjectsCatalog: any[];
  handleSeedStandardSubjects: () => void;
  handleRemoveClassSubject: (id: string) => void;
  handleMapClassSubject: (e: React.FormEvent) => void;
  curriculumForm: {
    subject_id: string;
    subject_name: string;
    teacher_id: string;
    max_marks: number;
    passing_marks: number;
    periods_per_week: number;
  };
  setCurriculumForm: React.Dispatch<React.SetStateAction<any>>;
}

/** Homeroom assignment, subject tags, class fee structure, and curriculum mapper tab. */
export function ClassAcademicsTab({
  currentClass,
  classes = [],
  teachers,
  teacherHomeroomMap,
  academicsForm,
  setAcademicsForm,
  subjectDraft,
  setSubjectDraft,
  addSubjectChip,
  handleSaveAcademics,
  busy,
  feeForm,
  setFeeForm,
  totalFeePreview,
  handleSaveFeeStructure,
  currentClassSubjects,
  subjectsCatalog,
  handleSeedStandardSubjects,
  handleRemoveClassSubject,
  handleMapClassSubject,
  curriculumForm,
  setCurriculumForm,
}: ClassAcademicsTabProps) {
  const roomTrimmed = String(academicsForm.room_number || '').trim();
  const duplicateRoomOwner =
    roomTrimmed && roomTrimmed.toUpperCase() !== 'TBD'
      ? classes.find(
          (c) =>
            c.id !== currentClass?.id &&
            String(c.room_number || '').trim().toLowerCase() === roomTrimmed.toLowerCase()
        )
      : null;

  return (
    <div className="space-y-4">
      <form onSubmit={handleSaveAcademics} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Label</label>
            <input
              type="text"
              value={academicsForm.class_label}
              onChange={(e) => setAcademicsForm({ ...academicsForm, class_label: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Permanent Room No. <span className="text-[10px] font-normal text-slate-400">(Full Year)</span>
            </label>
            <input
              type="text"
              value={academicsForm.room_number}
              onChange={(e) => setAcademicsForm({ ...academicsForm, room_number: e.target.value })}
              placeholder="e.g. 101"
              className={cn(
                'w-full px-3 py-2 bg-slate-50 border rounded-xl font-mono',
                duplicateRoomOwner ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200'
              )}
            />
            {duplicateRoomOwner ? (
              <p className="mt-1 text-[10px] font-medium text-rose-600">
                Room {roomTrimmed} is already assigned to{' '}
                {duplicateRoomOwner.class_label || `${duplicateRoomOwner.class_grade}-${duplicateRoomOwner.section}`}.
              </p>
            ) : (
              <p className="mt-1 text-[10px] text-slate-500">
                Decided once per class for the full year and auto-applied to every timetable period.
              </p>
            )}
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Session</label>
            <input
              type="text"
              value={academicsForm.academic_year}
              onChange={(e) => setAcademicsForm({ ...academicsForm, academic_year: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Homeroom Teacher</label>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={academicsForm.homeroom_teacher_id}
              onChange={(e) => setAcademicsForm({ ...academicsForm, homeroom_teacher_id: e.target.value })}
              className="flex-1 min-w-[200px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
            >
              <option value="">Unassigned</option>
              {teachers.map((t) => {
                const occupied = teacherHomeroomMap.get(t.id);
                const busyOther = occupied && occupied.id !== currentClass.id;
                return (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.staff_code})
                    {busyOther ? ` • Assigned: ${occupied.class_label || `${occupied.class_grade}-${occupied.section}`}` : ''}
                  </option>
                );
              })}
            </select>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Select a faculty member and click Save Academics to assign them directly as homeroom teacher.
          </p>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">Subjects</label>
          <div className="flex flex-wrap items-center gap-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
            {academicsForm.subjects.map((sub) => (
              <span
                key={sub}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-medium"
              >
                <span>{sub}</span>
                <button
                  type="button"
                  onClick={() =>
                    setAcademicsForm((prev: any) => ({
                      ...prev,
                      subjects: prev.subjects.filter((s: string) => s !== sub),
                    }))
                  }
                  className="text-slate-400 hover:text-red-500 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={subjectDraft}
                onChange={(e) => setSubjectDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSubjectChip();
                  }
                }}
                placeholder="Add subject..."
                className="px-2 py-1 bg-transparent text-xs outline-none min-w-[120px]"
              />
              {subjectDraft.trim() && (
                <button
                  type="button"
                  onClick={addSubjectChip}
                  className="px-2 py-0.5 rounded-md bg-[#185adb] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Add
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={busy === 'academics'}
            className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50 cursor-pointer"
          >
            {busy === 'academics' ? 'Saving...' : 'Save Academics'}
          </button>
        </div>
      </form>

      <form onSubmit={handleSaveFeeStructure} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#185adb]" />
            <span className="text-sm font-semibold text-slate-900">Class Fee Plan</span>
          </div>
          <span className="text-sm font-semibold text-emerald-700">
            ₹{totalFeePreview.toLocaleString('en-IN')} / yr
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {[
            { key: 'tuition_fee', label: 'Tuition' },
            { key: 'development_fee', label: 'Development' },
            { key: 'laboratory_fee', label: 'Lab' },
            { key: 'library_fee', label: 'Library' },
            { key: 'sports_activity_fee', label: 'Sports' },
          ].map((f) => (
            <div key={f.key}>
              <label className="block font-medium text-slate-600 mb-1">{f.label}</label>
              <input
                type="number"
                min={0}
                value={feeForm[f.key] ?? 0}
                onChange={(e) => setFeeForm({ ...feeForm, [f.key]: Number(e.target.value) })}
                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
              />
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy === 'fees'}
            className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50 cursor-pointer"
          >
            {busy === 'fees' ? 'Saving...' : 'Save Fee Plan'}
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#185adb]" />
            <span className="text-sm font-semibold text-slate-900">Class Curriculum ({currentClassSubjects.length})</span>
          </div>
          {subjectsCatalog.length < 5 && (
            <button
              type="button"
              onClick={handleSeedStandardSubjects}
              disabled={busy === 'seed_sub'}
              className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
            >
              {busy === 'seed_sub' ? 'Loading...' : 'Load Standard'}
            </button>
          )}
        </div>

        {currentClassSubjects.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2">Faculty</th>
                  <th className="px-3 py-2">Wkly</th>
                  <th className="px-3 py-2">Pass / Max</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {currentClassSubjects.map((cs) => (
                  <tr key={cs.id}>
                    <td className="px-3 py-2 font-semibold text-slate-900">
                      {cs.subject_name} <span className="text-[10px] font-mono text-slate-400">({cs.subject_code})</span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{cs.resolved_teacher_name || cs.teacher_name || 'Unassigned'}</td>
                    <td className="px-3 py-2 font-mono">{cs.periods_per_week || 5}/wk</td>
                    <td className="px-3 py-2 font-mono">{cs.passing_marks} / {cs.max_marks}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveClassSubject(cs.id)}
                        className="text-red-500 hover:bg-red-50 p-1 rounded cursor-pointer"
                        title="Remove subject"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <form onSubmit={handleMapClassSubject} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-2 border-t border-slate-100">
          <div className="sm:col-span-3">
            <label className="block text-[10px] font-semibold text-slate-500 mb-1">Subject</label>
            {subjectsCatalog.length > 0 ? (
              <select
                value={curriculumForm.subject_id}
                onChange={(e) => {
                  const picked = subjectsCatalog.find((s) => s.id === e.target.value);
                  setCurriculumForm({
                    ...curriculumForm,
                    subject_id: e.target.value,
                    subject_name: picked ? '' : curriculumForm.subject_name,
                    max_marks: picked ? Number(picked.default_max_marks) || 100 : curriculumForm.max_marks,
                    passing_marks: picked ? Number(picked.default_passing_marks) || 33 : curriculumForm.passing_marks,
                  });
                }}
                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="">Custom Subject...</option>
                {subjectsCatalog.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                placeholder="e.g. Mathematics"
                value={curriculumForm.subject_name}
                onChange={(e) => setCurriculumForm({ ...curriculumForm, subject_name: e.target.value })}
                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
            )}
          </div>
          {subjectsCatalog.length > 0 && !curriculumForm.subject_id && (
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-semibold text-slate-500 mb-1">Custom Name</label>
              <input
                type="text"
                placeholder="New subject"
                value={curriculumForm.subject_name}
                onChange={(e) => setCurriculumForm({ ...curriculumForm, subject_name: e.target.value })}
                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
          )}
          <div className={cn(subjectsCatalog.length > 0 && !curriculumForm.subject_id ? 'sm:col-span-3' : 'sm:col-span-4')}>
            <label className="block text-[10px] font-semibold text-slate-500 mb-1">Faculty</label>
            <select
              value={curriculumForm.teacher_id}
              onChange={(e) => setCurriculumForm({ ...curriculumForm, teacher_id: e.target.value })}
              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="">Any Faculty</option>
              {(() => {
                const matched = curriculumForm.subject_id
                  ? teachers.filter((t) => Array.isArray(t.subject_ids) && t.subject_ids.includes(curriculumForm.subject_id))
                  : [];
                const list = matched.length > 0 ? matched : teachers;
                return list.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}{matched.length > 0 ? ' ✓' : ''}
                  </option>
                ));
              })()}
            </select>
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[10px] font-semibold text-slate-500 mb-1">Max</label>
            <input
              type="number"
              value={curriculumForm.max_marks}
              onChange={(e) => setCurriculumForm({ ...curriculumForm, max_marks: Number(e.target.value) })}
              className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[10px] font-semibold text-slate-500 mb-1">Pass</label>
            <input
              type="number"
              value={curriculumForm.passing_marks}
              onChange={(e) => setCurriculumForm({ ...curriculumForm, passing_marks: Number(e.target.value) })}
              className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[10px] font-semibold text-slate-500 mb-1">Wkly</label>
            <input
              type="number"
              min={1}
              max={15}
              value={curriculumForm.periods_per_week}
              onChange={(e) => setCurriculumForm({ ...curriculumForm, periods_per_week: Number(e.target.value) })}
              className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
            />
          </div>
          <div className={cn(subjectsCatalog.length > 0 && !curriculumForm.subject_id ? 'sm:col-span-1' : 'sm:col-span-2')}>
            <button
              type="submit"
              disabled={busy === 'map_sub'}
              className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              Map
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ClassTimetableTabProps {
  classTimetableStatus: string;
  classTimetableSlots: any[];
  busy: string | null;
  handleToggleTimetablePublish: () => void;
  periodSlots: any[];
  currentClassSubjects: any[];
  academicsForm: { subjects: string[] };
  currentClass: any;
  setSlotForm: (val: any) => void;
  setEditingCell: (val: any) => void;
  onOpenAcademics?: () => void;
}

/** Interactive Mon-Sat class timetable grid editor and publisher tab. */
export function ClassTimetableTab({
  classTimetableStatus,
  classTimetableSlots,
  busy,
  handleToggleTimetablePublish,
  periodSlots,
  currentClassSubjects,
  academicsForm,
  currentClass,
  setSlotForm,
  setEditingCell,
  onOpenAcademics,
}: ClassTimetableTabProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <Clock className="w-4 h-4 text-[#185adb]" />
          <span className="text-xs font-semibold text-slate-900">Weekly Grid</span>
          <span
            className={cn(
              'px-2 py-0.5 rounded-full text-[10px] font-semibold border',
              classTimetableStatus === 'published'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            )}
          >
            {classTimetableStatus === 'published' ? 'Published' : classTimetableStatus === 'draft' ? 'Draft' : 'Empty'}
          </span>
          {currentClass?.room_number ? (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
              Room {currentClass.room_number} (Full Year)
            </span>
          ) : (
            onOpenAcademics && (
              <button
                type="button"
                onClick={onOpenAcademics}
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 cursor-pointer"
              >
                + Set Permanent Room in Academics
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/institution/timetable"
            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            Bell Slots
          </Link>
          <button
            type="button"
            disabled={classTimetableSlots.length === 0 || busy === 'pub_tt'}
            onClick={handleToggleTimetablePublish}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer',
              classTimetableStatus === 'published'
                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                : 'bg-[#185adb] text-white hover:bg-[#1344a8]'
            )}
          >
            <Send className="w-3.5 h-3.5" />
            <span>{classTimetableStatus === 'published' ? 'Set Draft' : 'Publish'}</span>
          </button>
        </div>
      </div>

      {periodSlots.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500 space-y-2">
          <div>No Bell Slots Configured</div>
          <Link href="/institution/timetable" className="text-[#185adb] font-semibold hover:underline inline-block">
            Configure Bell Slots
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2.5 w-28">Period</th>
                {WEEKDAYS.map((d) => (
                  <th key={d} className="px-2.5 py-2.5">{d.slice(0, 3)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {periodSlots.map((p) => {
                if (p.is_break) {
                  return (
                    <tr key={p.id || p.slot_order} className="bg-amber-50/40">
                      <td className="px-3 py-2 font-medium text-amber-800">
                        {p.break_name || p.label}
                        <span className="block text-[9px] text-amber-600 font-mono">
                          {p.start_time} – {p.end_time}
                        </span>
                      </td>
                      <td colSpan={6} className="px-3 py-2 text-center text-[10px] text-amber-700 font-medium">
                        Recess
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={p.id || p.slot_order}>
                    <td className="px-3 py-2 bg-slate-50/40 border-r border-slate-100">
                      <div className="font-semibold text-slate-800">{p.label}</div>
                      <div className="text-[9px] text-slate-400 font-mono">
                        {p.start_time} – {p.end_time}
                      </div>
                    </td>
                    {WEEKDAYS.map((day) => {
                      const existing = classTimetableSlots.find(
                        (s) => s.day_of_week === day && Number(s.period_number) === Number(p.slot_order)
                      );
                      return (
                        <td key={day} className="p-1.5 border-r border-slate-100 align-top min-w-[110px]">
                          <button
                            type="button"
                            onClick={() => {
                              const firstMapped = currentClassSubjects[0];
                              setSlotForm({
                                subject: existing?.subject || firstMapped?.subject_name || academicsForm.subjects[0] || '',
                                subject_id: existing?.subject_id || firstMapped?.subject_id || '',
                                teacher_id: existing?.teacher_id || firstMapped?.teacher_id || '',
                                room_number: existing?.room_number || currentClass.room_number || '',
                                status: existing?.status === 'published' ? 'published' : 'draft',
                              });
                              setEditingCell({ day, period: p, existing });
                            }}
                            className={cn(
                              'w-full text-left p-2 rounded-lg border transition-all min-h-[52px] cursor-pointer',
                              existing
                                ? 'bg-sky-50/60 border-sky-200 hover:border-[#185adb]'
                                : 'bg-slate-50/50 border-dashed border-slate-200 hover:border-slate-300 text-slate-400 flex items-center justify-center'
                            )}
                          >
                            {existing ? (
                              <div className="space-y-0.5">
                                <div className="font-semibold text-slate-900 truncate">{existing.subject}</div>
                                <div className="text-[10px] text-slate-600 truncate">{existing.teacher_name}</div>
                              </div>
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface ClassPromoteTabProps {
  activeRoster: any[];
  promoteCheckedIds: Record<string, boolean>;
  setPromoteCheckedIds: (val: Record<string, boolean>) => void;
  promoteForm: {
    target_class_id: string;
    target_academic_year: string;
    reset_fees: boolean;
  };
  setPromoteForm: React.Dispatch<React.SetStateAction<any>>;
  classes: any[];
  busy: string | null;
  handlePromoteSelected: (e: React.FormEvent) => void;
}

/** Year-end batch student promotion tab for moving cohorts to the next class/session. */
export function ClassPromoteTab({
  activeRoster,
  promoteCheckedIds,
  setPromoteCheckedIds,
  promoteForm,
  setPromoteForm,
  classes,
  busy,
  handlePromoteSelected,
}: ClassPromoteTabProps) {
  return (
    <form onSubmit={handlePromoteSelected} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <ArrowUpRight className="w-4 h-4 text-emerald-600" />
          <span className="text-sm font-semibold text-slate-900">Promote Batch</span>
        </div>
        <span className="text-xs font-medium text-slate-500">
          {activeRoster.filter((r) => promoteCheckedIds[r.student_id]).length} / {activeRoster.length} Selected
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Target Class *</label>
          <select
            required
            value={promoteForm.target_class_id}
            onChange={(e) => setPromoteForm({ ...promoteForm, target_class_id: e.target.value })}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.class_label || `${c.class_grade}-${c.section}`}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">New Session *</label>
          <input
            type="text"
            required
            value={promoteForm.target_academic_year}
            onChange={(e) => setPromoteForm({ ...promoteForm, target_academic_year: e.target.value })}
            placeholder="2027-2028"
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
          />
        </div>
      </div>

      <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[260px] overflow-y-auto">
        {activeRoster.length === 0 ? (
          <div className="py-8 text-center text-slate-400">No Active Students</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase sticky top-0">
              <tr>
                <th className="px-3 py-2 w-10">
                  <input
                    type="checkbox"
                    checked={activeRoster.length > 0 && activeRoster.every((r) => promoteCheckedIds[r.student_id])}
                    onChange={(e) => {
                      const next: Record<string, boolean> = {};
                      if (e.target.checked) activeRoster.forEach((r) => { next[r.student_id] = true; });
                      setPromoteCheckedIds(next);
                    }}
                  />
                </th>
                <th className="px-3 py-2">Roll</th>
                <th className="px-3 py-2">Student</th>
                <th className="px-3 py-2">Code</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeRoster.map((en) => (
                <tr key={en.id}>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={Boolean(promoteCheckedIds[en.student_id])}
                      onChange={(e) =>
                        setPromoteCheckedIds({ ...promoteCheckedIds, [en.student_id]: e.target.checked })
                      }
                    />
                  </td>
                  <td className="px-3 py-2 font-mono">{en.roll_number || '—'}</td>
                  <td className="px-3 py-2 font-semibold text-slate-900">{en.student_name}</td>
                  <td className="px-3 py-2 font-mono text-slate-500">{en.student_code}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100 flex-wrap gap-3">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={promoteForm.reset_fees}
            onChange={(e) => setPromoteForm({ ...promoteForm, reset_fees: e.target.checked })}
            className="rounded border-slate-300"
          />
          <span className="font-medium text-slate-700">Apply Target Fees</span>
        </label>

        <button
          type="submit"
          disabled={busy === 'promote' || activeRoster.length === 0}
          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-40 cursor-pointer"
        >
          {busy === 'promote' ? 'Promoting...' : 'Promote Selected'}
        </button>
      </div>
    </form>
  );
}
