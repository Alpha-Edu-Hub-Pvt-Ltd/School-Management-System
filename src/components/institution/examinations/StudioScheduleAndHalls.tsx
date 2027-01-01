'use client';

import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  Plus,
  Trash2,
  Sparkles,
  Building,
  MapPin,
  Printer,
  X,
  Check,
  Pencil,
  Users,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { AssignedSeatsPrintModal } from '@/components/institution/examinations/AssignedSeatsPrintModal';

interface StudioScheduleAndHallsProps {
  step: 3 | 4;
  setStep: (s: 1 | 2 | 3 | 4 | 5) => void;
  currentExam: any;
  papers: any[];
  rooms: any[];
  classConfigs: any[];
  subjectsCatalog: any[];
  seatingData: any[];
  busyAction: string | null;
  notify: (text: string, type?: 'success' | 'error') => void;
  onRefresh: () => Promise<void>;
  onRefreshSeating: (examId: string) => Promise<void>;
}

export function StudioScheduleAndHalls({
  step,
  setStep,
  currentExam,
  papers,
  rooms,
  classConfigs,
  subjectsCatalog,
  seatingData,
  busyAction,
  notify,
  onRefresh,
  onRefreshSeating,
}: StudioScheduleAndHallsProps) {
  // Step 3: Datesheet state
  const [classFilter, setClassFilter] = useState('All');
  const [showAddPaperRow, setShowAddPaperRow] = useState(false);
  const [savingPaperId, setSavingPaperId] = useState<string | null>(null);
  const [draftRows, setDraftRows] = useState<Record<string, any>>({});
  const [shiftForm, setShiftForm] = useState({ start_time: '09:00 AM', end_time: '12:00 PM', duration_minutes: 180 });
  const [newPaper, setNewPaper] = useState({
    class_id: '',
    class_grade: '',
    section: 'A',
    subject: '',
    paper_code: '',
    exam_date: currentExam?.start_date ? String(currentExam.start_date).slice(0, 10) : '',
    start_time: '09:00 AM',
    end_time: '12:00 PM',
    duration_minutes: 180,
    max_marks: 100,
    passing_marks: 33,
    exam_mode: 'Written',
    room_number: '',
  });

  // Step 4: Hall & Seating state
  const [showAddHall, setShowAddHall] = useState(false);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [hallForm, setHallForm] = useState({
    name: '',
    room_number: '',
    building: 'Main Block',
    floor: 'Floor 1',
    row_count: 5,
    col_count: 4,
    students_per_bench: 2,
    arrangement_type: 'alternate_class',
  });
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>([]);
  const [seatingPattern, setSeatingPattern] = useState<'alternate_class' | 'alternate_section' | 'sequential'>('alternate_class');
  const [activeRoomTab, setActiveRoomTab] = useState<string>('');
  const [seatingClassFilter, setSeatingClassFilter] = useState('All');
  const { institution } = useInstitution();
  const [seatingSearch, setSeatingSearch] = useState('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [localBusy, setLocalBusy] = useState<string | null>(null);

  const examStart = currentExam?.start_date ? String(currentExam.start_date).slice(0, 10) : '';
  const examEnd = currentExam?.end_date ? String(currentExam.end_date).slice(0, 10) : '';

  const filteredPapers = papers.filter((p) => {
    if (classFilter === 'All') return true;
    return `${p.class_grade} - ${p.section}` === classFilter;
  });

  const classLabels = Array.from(new Set(papers.map((p) => `${p.class_grade} - ${p.section}`)));

  const examTargetClasses = classConfigs.filter((cc) => {
    const grades: string[] = Array.isArray(currentExam?.target_grades) ? currentExam.target_grades : [];
    const secs: string[] = Array.isArray(currentExam?.sections) ? currentExam.sections : [];
    const gOk = grades.length === 0 || grades.some((g) => g.toLowerCase() === String(cc.assigned_grade || '').toLowerCase());
    const sOk = secs.length === 0 || secs.some((s) => s.toUpperCase() === String(cc.assigned_section || 'A').toUpperCase());
    return gOk && sOk;
  });

  const getPaperDraft = (p: any) => ({
    exam_date: draftRows[p.id]?.exam_date ?? (p.exam_date ? String(p.exam_date).slice(0, 10) : ''),
    start_time: draftRows[p.id]?.start_time ?? (p.start_time || '09:00 AM'),
    end_time: draftRows[p.id]?.end_time ?? (p.end_time || '12:00 PM'),
    duration_minutes: draftRows[p.id]?.duration_minutes ?? (Number(p.duration_minutes) || 180),
    exam_mode: draftRows[p.id]?.exam_mode ?? (p.exam_mode || 'Written'),
    max_marks: draftRows[p.id]?.max_marks ?? (Number(p.max_marks) || 100),
    passing_marks: draftRows[p.id]?.passing_marks ?? (p.passing_marks ?? 33),
    room_number: draftRows[p.id]?.room_number ?? (p.room_number || ''),
    paper_code: draftRows[p.id]?.paper_code ?? (p.paper_code || ''),
  });

  const updatePaperDraft = (paperId: string, patch: Record<string, any>) => {
    setDraftRows((prev) => ({
      ...prev,
      [paperId]: { ...(prev[paperId] || {}), ...patch },
    }));
  };

  const handleSavePaperRow = async (p: any, overridePatch?: Record<string, any>) => {
    const payload = { id: p.id, ...getPaperDraft(p), ...(overridePatch || {}) };
    try {
      setSavingPaperId(p.id);
      const res = await fetch('/api/institution/examinations/papers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        notify(json.error || 'Failed to update paper', 'error');
        return;
      }
      setDraftRows((prev) => {
        const copy = { ...prev };
        delete copy[p.id];
        return copy;
      });
      notify(`Updated ${p.class_grade}-${p.section} ${p.subject}`);
      await onRefresh();
    } finally {
      setSavingPaperId(null);
    }
  };

  const handleAutoSpaceDates = async () => {
    if (!currentExam) return;
    try {
      setLocalBusy('auto_space');
      const res = await fetch('/api/institution/examinations/papers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'auto_space', exam_id: currentExam.id, gap_days: 2 }),
      });
      const json = await res.json();
      if (json.success) {
        setDraftRows({});
        notify(json.message);
        await onRefresh();
      } else {
        notify(json.error || 'Failed to auto-space dates', 'error');
      }
    } finally {
      setLocalBusy(null);
    }
  };

  const handleApplyShiftTiming = async () => {
    if (filteredPapers.length === 0) return;
    try {
      setLocalBusy('apply_shift');
      for (const p of filteredPapers) {
        await fetch('/api/institution/examinations/papers', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: p.id,
            start_time: shiftForm.start_time,
            end_time: shiftForm.end_time,
            duration_minutes: shiftForm.duration_minutes,
          }),
        });
      }
      setDraftRows({});
      notify(`Applied shift timing to ${filteredPapers.length} paper(s).`);
      await onRefresh();
    } finally {
      setLocalBusy(null);
    }
  };

  const handleAddInlinePaper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentExam) return;
    if (!newPaper.class_grade || !newPaper.subject.trim() || !newPaper.exam_date) {
      return notify('Class, Subject, and Exam Date are required.', 'error');
    }
    try {
      setLocalBusy('add_paper');
      const res = await fetch('/api/institution/examinations/papers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newPaper, exam_id: currentExam.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return notify(json.error || 'Failed to add paper', 'error');
      }
      setShowAddPaperRow(false);
      setNewPaper((prev) => ({ ...prev, subject: '', paper_code: '' }));
      notify('Paper added to datesheet.');
      await onRefresh();
    } finally {
      setLocalBusy(null);
    }
  };

  const handleDeletePaper = async (paperId: string) => {
    const res = await fetch(`/api/institution/examinations/papers?id=${paperId}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      notify('Paper removed');
      await onRefresh();
    }
  };

  // Step 4 Handlers
  const computedCapacity =
    (Number(hallForm.row_count) || 1) *
    (Number(hallForm.col_count) || 1) *
    (Number(hallForm.students_per_bench) || 1);

  const handleSaveHall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hallForm.name.trim() || !hallForm.room_number.trim()) {
      return notify('Hall Name and Room Code are required.', 'error');
    }
    try {
      setLocalBusy('save_hall');
      const benchCount = (Number(hallForm.row_count) || 5) * (Number(hallForm.col_count) || 4);
      const isEdit = Boolean(editingRoomId);
      const res = await fetch('/api/institution/examinations/rooms', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit ? { id: editingRoomId } : {}),
          ...hallForm,
          bench_count: benchCount,
          capacity: computedCapacity,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return notify(json.error || 'Failed to save room', 'error');
      }
      setShowAddHall(false);
      setEditingRoomId(null);
      setHallForm({
        name: '',
        room_number: '',
        building: 'Main Block',
        floor: 'Floor 1',
        row_count: 5,
        col_count: 4,
        students_per_bench: 2,
        arrangement_type: 'alternate_class',
      });
      notify(json.message);
      await onRefresh();
    } finally {
      setLocalBusy(null);
    }
  };

  const handleImportClassrooms = async () => {
    try {
      setLocalBusy('import_rooms');
      const res = await fetch('/api/institution/examinations/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'import_classrooms' }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        await onRefresh();
      } else {
        notify(json.error || 'Failed to import classrooms', 'error');
      }
    } finally {
      setLocalBusy(null);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    const res = await fetch(`/api/institution/examinations/rooms?id=${roomId}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      notify('Hall removed');
      await onRefresh();
    }
  };

  const handleGenerateSeating = async () => {
    if (!currentExam) return;
    try {
      setLocalBusy('gen_seating');
      const res = await fetch('/api/institution/examinations/seating', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam_id: currentExam.id,
          pattern: seatingPattern,
          target_class_ids: selectedClassIds,
          room_ids: selectedRoomIds,
        }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        await onRefreshSeating(currentExam.id);
        await onRefresh();
      } else {
        notify(json.error || 'Seating generation failed', 'error');
      }
    } finally {
      setLocalBusy(null);
    }
  };

  const handleClearSeat = async (seatId: string) => {
    const res = await fetch(`/api/institution/examinations/seating?id=${seatId}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success && currentExam) {
      notify('Seat cleared');
      await onRefreshSeating(currentExam.id);
      await onRefresh();
    }
  };

  if (step === 3) {
    return (
      <div className="space-y-4">
        {/* Datesheet Controls */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Step 3 · Paper Datesheet &amp; Hall Allocation ({filteredPapers.length} papers)
              </h2>
              <p className="text-xs text-slate-500">
                Edit dates, shifts, marks, and halls directly inline per class. Classes can share an exam hall for alternate seating.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleAutoSpaceDates}
                disabled={localBusy === 'auto_space' || papers.length === 0}
                className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#185adb] border border-sky-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{localBusy === 'auto_space' ? 'Spacing...' : 'Auto-Space Dates (+2d)'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const firstCls = classConfigs[0];
                  setNewPaper((prev) => ({
                    ...prev,
                    class_id: prev.class_id || firstCls?.id || '',
                    class_grade: prev.class_grade || firstCls?.assigned_grade || '',
                    section: prev.section || firstCls?.assigned_section || 'A',
                    exam_date: prev.exam_date || examStart,
                    room_number: prev.room_number || rooms[0]?.room_number || '',
                  }));
                  setShowAddPaperRow((v) => !v);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Paper Row</span>
              </button>
            </div>
          </div>

          {/* Class Filter + Quick Shift Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setClassFilter('All')}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer',
                  classFilter === 'All' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200'
                )}
              >
                All ({papers.length})
              </button>
              {classLabels.map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setClassFilter(lbl)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer',
                    classFilter === lbl ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200'
                  )}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={shiftForm.start_time}
                onChange={(e) => setShiftForm({ ...shiftForm, start_time: e.target.value })}
                className="w-20 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg"
                title="Shift Start"
              />
              <span>–</span>
              <input
                type="text"
                value={shiftForm.end_time}
                onChange={(e) => setShiftForm({ ...shiftForm, end_time: e.target.value })}
                className="w-20 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg"
                title="Shift End"
              />
              <button
                type="button"
                onClick={handleApplyShiftTiming}
                disabled={localBusy === 'apply_shift' || filteredPapers.length === 0}
                className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 font-medium text-slate-700 cursor-pointer"
              >
                Apply to View
              </button>
            </div>
          </div>

          {/* Inline Add Paper Panel */}
          {showAddPaperRow && (
            <form onSubmit={handleAddInlinePaper} className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 grid grid-cols-12 gap-2 text-xs items-end">
              <div className="col-span-12 sm:col-span-3">
                <label className="block font-medium text-slate-700 mb-1">Class &amp; Section *</label>
                <select
                  value={newPaper.class_id}
                  onChange={(e) => {
                    const cls = classConfigs.find((c) => c.id === e.target.value);
                    if (cls) {
                      setNewPaper({
                        ...newPaper,
                        class_id: cls.id,
                        class_grade: cls.assigned_grade,
                        section: cls.assigned_section || 'A',
                      });
                    }
                  }}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                >
                  <option value="">Select class...</option>
                  {classConfigs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.class_label || `${c.assigned_grade} — ${c.assigned_section}`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-12 sm:col-span-3">
                <label className="block font-medium text-slate-700 mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  list="studio-subjects-list"
                  placeholder="e.g. Mathematics"
                  value={newPaper.subject}
                  onChange={(e) => setNewPaper({ ...newPaper, subject: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                />
                <datalist id="studio-subjects-list">
                  {subjectsCatalog.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>
              </div>
              <div className="col-span-6 sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Exam Date *</label>
                <input
                  type="date"
                  required
                  min={examStart || undefined}
                  max={examEnd || undefined}
                  value={newPaper.exam_date}
                  onChange={(e) => setNewPaper({ ...newPaper, exam_date: e.target.value })}
                  className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div className="col-span-6 sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Hall / Room</label>
                <select
                  value={newPaper.room_number}
                  onChange={(e) => setNewPaper({ ...newPaper, room_number: e.target.value })}
                  className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg"
                >
                  <option value="">TBD</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.room_number}>
                      {r.room_number}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-12 sm:col-span-2 flex gap-1.5">
                <button
                  type="submit"
                  disabled={localBusy === 'add_paper'}
                  className="flex-1 py-1.5 rounded-lg bg-[#185adb] text-white font-medium cursor-pointer"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddPaperRow(false)}
                  className="px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Inline Editable Datesheet Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          {filteredPapers.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No papers scheduled yet. Add a paper above or configure subjects in Step 2.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Class &amp; Subject</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Start – End</th>
                  <th className="px-3 py-2.5">Mode</th>
                  <th className="px-3 py-2.5">Max / Pass</th>
                  <th className="px-3 py-2.5">Exam Hall</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPapers.map((p) => {
                  const d = getPaperDraft(p);
                  const dirty = Boolean(draftRows[p.id]);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-slate-900">
                          {p.class_grade}-{p.section} · {p.subject}
                        </div>
                        <div className="text-[10.5px] font-mono text-slate-400">{p.paper_code}</div>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="date"
                          min={examStart || undefined}
                          max={examEnd || undefined}
                          value={d.exam_date}
                          onChange={(e) => updatePaperDraft(p.id, { exam_date: e.target.value })}
                          className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={d.start_time}
                            onChange={(e) => updatePaperDraft(p.id, { start_time: e.target.value })}
                            className="w-20 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                          />
                          <span>–</span>
                          <input
                            type="text"
                            value={d.end_time}
                            onChange={(e) => updatePaperDraft(p.id, { end_time: e.target.value })}
                            className="w-20 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={d.exam_mode}
                          onChange={(e) => updatePaperDraft(p.id, { exam_mode: e.target.value })}
                          className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        >
                          <option value="Written">Written</option>
                          <option value="Practical">Practical</option>
                          <option value="Viva">Viva</option>
                          <option value="Online">Online</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            value={d.max_marks}
                            onChange={(e) => updatePaperDraft(p.id, { max_marks: Number(e.target.value) })}
                            className="w-14 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs tabular-nums"
                          />
                          <span>/</span>
                          <input
                            type="number"
                            value={d.passing_marks}
                            onChange={(e) => updatePaperDraft(p.id, { passing_marks: Number(e.target.value) })}
                            className="w-12 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs tabular-nums"
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={d.room_number}
                          onChange={(e) => {
                            const rn = e.target.value;
                            updatePaperDraft(p.id, { room_number: rn });
                            handleSavePaperRow(p, { room_number: rn });
                          }}
                          className={cn(
                            'px-2 py-1 border rounded-lg text-xs',
                            d.room_number ? 'bg-slate-50 border-slate-200' : 'bg-amber-50 border-amber-200 text-amber-800'
                          )}
                        >
                          <option value="">Unassigned Hall</option>
                          {rooms.map((r) => (
                            <option key={r.id} value={r.room_number}>
                              {r.room_number} (Cap {r.capacity})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3.5 py-2 text-right whitespace-nowrap space-x-1">
                        {dirty && (
                          <button
                            type="button"
                            onClick={() => handleSavePaperRow(p)}
                            disabled={savingPaperId === p.id}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium cursor-pointer"
                          >
                            {savingPaperId === p.id ? 'Saving...' : 'Save'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeletePaper(p.id)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                          title="Delete paper"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer Nav */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setStep(2)}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back: Class Subjects</span>
          </button>
          <button
            type="button"
            onClick={() => setStep(4)}
            className="px-5 py-2.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <span>Next: Setup Halls &amp; Alternate Seating</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // STEP 4: EXAM HALLS & ALTERNATE SEATING PLAN
  const totalSelectedStudents = (
    selectedClassIds.length > 0
      ? examTargetClasses.filter((c) => selectedClassIds.includes(c.id))
      : examTargetClasses
  ).reduce((acc, c) => acc + (Number(c.student_count) || 0), 0);

  const totalSelectedCapacity = (
    selectedRoomIds.length > 0
      ? rooms.filter((r) => selectedRoomIds.includes(r.id))
      : rooms
  ).reduce((acc, r) => acc + (Number(r.capacity) || 0), 0);

  const displayRoomNumber = activeRoomTab || rooms[0]?.room_number || '';
  const activeRoomObj = rooms.find((r) => r.room_number === displayRoomNumber);
  const filteredSeats = seatingData.filter((s) => {
    if (displayRoomNumber && s.room_number !== displayRoomNumber) return false;
    if (seatingClassFilter !== 'All' && `${s.class_grade}-${s.section}` !== seatingClassFilter) return false;
    if (seatingSearch.trim()) {
      const q = seatingSearch.trim().toLowerCase();
      if (
        !String(s.student_name || '').toLowerCase().includes(q) &&
        !String(s.admission_number || '').toLowerCase().includes(q) &&
        !String(s.roll_number || '').toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  // Deterministic color pill per class-grade+section
  const distinctClassesInRoom = Array.from(new Set(seatingData.map((s) => `${s.class_grade}-${s.section}`)));
  const colorPalette = [
    'bg-sky-50 border-sky-200 text-sky-900',
    'bg-emerald-50 border-emerald-200 text-emerald-900',
    'bg-violet-50 border-violet-200 text-violet-900',
    'bg-amber-50 border-amber-200 text-amber-900',
    'bg-rose-50 border-rose-200 text-rose-900',
  ];

  return (
    <div className="space-y-5">
      {/* Section 4A: Inline Examination Halls Setup */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Step 4A · Examination Halls &amp; Bench Grid ({rooms.length} halls)
            </h2>
            <p className="text-xs text-slate-500">
              Configure rows, columns, and students per bench directly here, or import existing campus classrooms.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleImportClassrooms}
              disabled={localBusy === 'import_rooms'}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
            >
              {localBusy === 'import_rooms' ? 'Importing...' : 'Import Campus Rooms'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingRoomId(null);
                setShowAddHall((v) => !v);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Exam Hall</span>
            </button>
          </div>
        </div>

        {showAddHall && (
          <form onSubmit={handleSaveHall} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Hall Name *</label>
                <input
                  type="text"
                  required
                  placeholder="Examination Hall A"
                  value={hallForm.name}
                  onChange={(e) => setHallForm({ ...hallForm, name: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Room Code *</label>
                <input
                  type="text"
                  required
                  placeholder="HALL-A"
                  value={hallForm.room_number}
                  onChange={(e) => setHallForm({ ...hallForm, room_number: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Building</label>
                <input
                  type="text"
                  value={hallForm.building}
                  onChange={(e) => setHallForm({ ...hallForm, building: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Floor</label>
                <input
                  type="text"
                  value={hallForm.floor}
                  onChange={(e) => setHallForm({ ...hallForm, floor: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Rows</label>
                <input
                  type="number"
                  min={1}
                  value={hallForm.row_count}
                  onChange={(e) => setHallForm({ ...hallForm, row_count: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Columns</label>
                <input
                  type="number"
                  min={1}
                  value={hallForm.col_count}
                  onChange={(e) => setHallForm({ ...hallForm, col_count: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Students / Bench</label>
                <select
                  value={hallForm.students_per_bench}
                  onChange={(e) => setHallForm({ ...hallForm, students_per_bench: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg"
                >
                  <option value={1}>1 (Single Desk)</option>
                  <option value={2}>2 (Alternate Class Bench)</option>
                  <option value={3}>3 (Wide Bench)</option>
                </select>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium tabular-nums">
                Total Seats: {computedCapacity}
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={localBusy === 'save_hall'}
                  className="flex-1 py-1.5 rounded-lg bg-emerald-600 text-white font-medium cursor-pointer"
                >
                  {editingRoomId ? 'Update Hall' : 'Save Hall'}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowAddHall(false); setEditingRoomId(null); }}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        {rooms.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
            {rooms.map((r) => {
              const selected = selectedRoomIds.includes(r.id);
              return (
                <div
                  key={r.id}
                  onClick={() =>
                    setSelectedRoomIds((prev) =>
                      prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                    )
                  }
                  className={cn(
                    'p-3.5 rounded-xl border cursor-pointer transition-all space-y-2',
                    selected ? 'bg-emerald-50/50 border-emerald-400 ring-1 ring-emerald-400/20' : 'bg-slate-50/60 border-slate-200'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">{r.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {r.room_number} · {r.row_count}×{r.col_count} × {r.students_per_bench}/bench
                      </div>
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRoomId(r.id);
                          setHallForm({
                            name: r.name,
                            room_number: r.room_number,
                            building: r.building || 'Main Block',
                            floor: r.floor || 'Floor 1',
                            row_count: Number(r.row_count) || 5,
                            col_count: Number(r.col_count) || 4,
                            students_per_bench: Number(r.students_per_bench) || 2,
                            arrangement_type: r.arrangement_type || 'alternate_class',
                          });
                          setShowAddHall(true);
                        }}
                        className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
                        title="Edit hall"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRoom(r.id)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Delete hall"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-700 tabular-nums">Capacity: {r.capacity}</span>
                    <span className={cn('px-2 py-0.5 rounded-full font-medium', selected ? 'bg-emerald-100 text-emerald-800' : 'bg-white border border-slate-200 text-slate-500')}>
                      {selected ? 'Selected' : 'Include All / Click'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 4B: Class Allocation & Alternate Seating Generator */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Step 4B · Assign Classes to Halls &amp; Plan Alternate Seating
            </h2>
            <p className="text-xs text-slate-500">
              Pick which classes sit together (e.g. Class 10 + Class 9 interleaved per bench) and generate bench coordinates.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={seatingPattern}
              onChange={(e) => setSeatingPattern(e.target.value as any)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
            >
              <option value="alternate_class">Alternate Class (Anti-Cheating)</option>
              <option value="alternate_section">Alternate Section (A / B)</option>
              <option value="sequential">Sequential Roll Order</option>
            </select>
            <button
              type="button"
              onClick={handleGenerateSeating}
              disabled={localBusy === 'gen_seating' || rooms.length === 0}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{localBusy === 'gen_seating' ? 'Allocating...' : 'Generate Seating Plan'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-700">
              Target Classes ({selectedClassIds.length === 0 ? 'All Exam Classes' : `${selectedClassIds.length} Selected`})
            </span>
            <span
              className={cn(
                'tabular-nums font-medium px-2.5 py-0.5 rounded-full',
                totalSelectedStudents > totalSelectedCapacity && totalSelectedCapacity > 0
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-emerald-50 text-emerald-700'
              )}
            >
              {totalSelectedStudents} Students vs {totalSelectedCapacity} Seats
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {examTargetClasses.map((cc) => {
              const active = selectedClassIds.includes(cc.id);
              return (
                <button
                  key={cc.id}
                  type="button"
                  onClick={() =>
                    setSelectedClassIds((prev) =>
                      prev.includes(cc.id) ? prev.filter((id) => id !== cc.id) : [...prev, cc.id]
                    )
                  }
                  className={cn(
                    'px-2.5 py-1 rounded-lg border font-medium cursor-pointer',
                    active ? 'bg-sky-50 text-[#185adb] border-sky-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  )}
                >
                  {cc.class_label || `${cc.assigned_grade} — ${cc.assigned_section}`} ({cc.student_count || 0} students)
                </button>
              );
            })}
          </div>
        </div>

        {/* Visual Hall Seating Grid */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {rooms.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setActiveRoomTab(r.room_number)}
                  className={cn(
                    'px-3 py-1.5 rounded-xl border font-medium cursor-pointer',
                    displayRoomNumber === r.room_number
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  )}
                >
                  {r.room_number} ({seatingData.filter((s) => s.room_number === r.room_number).length})
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Search student / roll / code..."
                value={seatingSearch}
                onChange={(e) => setSeatingSearch(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
              />
              <select
                value={seatingClassFilter}
                onChange={(e) => setSeatingClassFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="All">All Classes</option>
                {distinctClassesInRoom.map((lbl) => (
                  <option key={lbl} value={lbl}>{lbl}</option>
                ))}
              </select>
              {filteredSeats.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              )}
            </div>
          </div>

          {filteredSeats.length === 0 ? (
            <div className="py-10 text-center text-slate-500">
              No seats allocated in {displayRoomNumber || 'selected hall'} yet. Choose classes/halls above and click &quot;Generate Seating Plan&quot;.
            </div>
          ) : (
            <div
              className="grid gap-2.5"
              style={{
                gridTemplateColumns: `repeat(${Math.min(Math.max(Number(activeRoomObj?.col_count) || 4, 2), 6)}, minmax(0, 1fr))`,
              }}
            >
              {filteredSeats.map((seat) => {
                const cIdx = distinctClassesInRoom.indexOf(`${seat.class_grade}-${seat.section}`);
                const palette = colorPalette[(cIdx >= 0 ? cIdx : 0) % colorPalette.length];
                return (
                  <div key={seat.id} className={cn('p-2.5 rounded-xl border relative group text-center', palette)}>
                    <button
                      type="button"
                      onClick={() => handleClearSeat(seat.id)}
                      className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 p-0.5 rounded bg-white/80 text-slate-500 hover:text-red-600 cursor-pointer"
                      title="Clear seat"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <div className="text-[10px] font-mono opacity-80">{seat.seat_label || `D${seat.desk_number}`}</div>
                    <div className="font-semibold truncate mt-0.5">{seat.student_name}</div>
                    <div className="text-[10.5px] font-medium">
                      {seat.class_grade}-{seat.section} · Roll #{seat.roll_number}
                    </div>
                    {seat.admission_number && (
                      <div className="text-[9.5px] font-mono opacity-75">{seat.admission_number}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer Nav */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => setStep(3)}
          className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back: Datesheet &amp; Rooms</span>
        </button>
        <button
          type="button"
          onClick={() => setStep(5)}
          className="px-5 py-2.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <span>Next: Faculty Duties &amp; Publish</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
      <AssignedSeatsPrintModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        institution={institution}
        exam={currentExam}
        rooms={rooms}
        seatingData={seatingData}
        selectedRoomNumber={displayRoomNumber}
        classFilter={seatingClassFilter}
        searchQuery={seatingSearch}
        onError={(msg) => notify(msg, 'error')}
      />
    </div>
  );
}
