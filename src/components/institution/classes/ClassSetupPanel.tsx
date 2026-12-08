'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  Check,
  Layers,
  Loader2,
  Sparkles,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const GRADE_GROUPS = [
  {
    id: 'pre_primary',
    label: 'Pre-Primary',
    grades: ['Nursery', 'LKG', 'UKG'],
  },
  {
    id: 'primary',
    label: 'Primary (I – V)',
    grades: ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'],
  },
  {
    id: 'middle',
    label: 'Middle (VI – VIII)',
    grades: ['Class 6', 'Class 7', 'Class 8'],
  },
  {
    id: 'senior',
    label: 'Secondary & Senior (IX – XII)',
    grades: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
  },
] as const;

export const ALL_K12_GRADES = GRADE_GROUPS.flatMap((g) => [...g.grades]);

export interface BatchConfigurePayload {
  grades: string[];
  sections: string[];
  room_start: string | null;
  max_capacity: number;
  seed_core_subjects: boolean;
}

interface ClassSetupPanelProps {
  mode?: 'onboarding' | 'modal';
  existingGradeSet?: Set<string>;
  sessionYear?: string;
  busy?: boolean;
  onSubmit: (payload: BatchConfigurePayload) => void | Promise<void>;
  onCancel?: () => void;
}

const SECTION_PRESETS = [
  { id: 'A', label: 'A only', value: 'A' },
  { id: 'AB', label: 'A & B', value: 'A, B' },
  { id: 'ABC', label: 'A, B, C', value: 'A, B, C' },
  { id: 'ABCD', label: 'A – D', value: 'A, B, C, D' },
] as const;

export function ClassSetupPanel({
  mode = 'onboarding',
  existingGradeSet = new Set(),
  sessionYear = '2026-2027',
  busy = false,
  onSubmit,
  onCancel,
}: ClassSetupPanelProps) {
  const [selectedGrades, setSelectedGrades] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    // Default helpful range (Class 1..Class 10) for new institutions, or unconfigured grades for modal
    const defaults =
      mode === 'onboarding'
        ? ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']
        : [];
    ALL_K12_GRADES.forEach((g) => {
      if (mode === 'modal') {
        init[g] = !existingGradeSet.has(g.toLowerCase()) && ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'].includes(g);
      } else {
        init[g] = defaults.includes(g);
      }
    });
    return init;
  });

  const [sectionsText, setSectionsText] = useState('A, B');
  const [roomStart, setRoomStart] = useState('101');
  const [maxCapacity, setMaxCapacity] = useState(40);
  const [seedCoreSubjects, setSeedCoreSubjects] = useState(true);

  const chosenGrades = useMemo(
    () => ALL_K12_GRADES.filter((g) => selectedGrades[g]),
    [selectedGrades]
  );

  const parsedSections = useMemo(() => {
    const items = sectionsText
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    return items.length > 0 ? Array.from(new Set(items)) : ['A'];
  }, [sectionsText]);

  const previewClassrooms = useMemo(() => {
    const list: Array<{ label: string; room: string | null }> = [];
    const baseNum = parseInt(roomStart.replace(/\D/g, ''), 10);
    const prefix = roomStart.replace(/\d+.*$/, '').trim();
    let offset = 0;

    for (const grade of chosenGrades) {
      for (const sec of parsedSections) {
        const room =
          roomStart.trim() && !Number.isNaN(baseNum) ? `${prefix}${baseNum + offset}` : null;
        list.push({ label: `${grade}-${sec}`, room });
        offset++;
      }
    }
    return list;
  }, [chosenGrades, parsedSections, roomStart]);

  const applyWingPreset = (gradesToPick: string[]) => {
    const next: Record<string, boolean> = {};
    ALL_K12_GRADES.forEach((g) => {
      next[g] = gradesToPick.includes(g);
    });
    setSelectedGrades(next);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (chosenGrades.length === 0) return;
    onSubmit({
      grades: chosenGrades,
      sections: parsedSections,
      room_start: roomStart.trim() || null,
      max_capacity: Math.max(5, Math.min(200, Number(maxCapacity) || 40)),
      seed_core_subjects: seedCoreSubjects,
    });
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className={cn(
        'bg-white rounded-3xl border border-slate-200/90 overflow-hidden',
        mode === 'onboarding' ? 'max-w-5xl mx-auto shadow-xs' : ''
      )}
    >
      {/* Header */}
      <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-200 text-[#185adb] flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {mode === 'onboarding' ? 'Set Up School Classes & Sections' : 'Configure Grades & Sections'}
            </h2>
            <p className="text-[11px] text-slate-500">
              Select grades, sections per grade, starting classroom numbers, and default curriculum for {sessionYear}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <button
            type="button"
            onClick={() => applyWingPreset(ALL_K12_GRADES)}
            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] font-medium text-slate-700 cursor-pointer"
          >
            Full K–12
          </button>
          <button
            type="button"
            onClick={() => applyWingPreset(['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'])}
            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] font-medium text-slate-700 cursor-pointer"
          >
            Primary (1–5)
          </button>
          <button
            type="button"
            onClick={() => applyWingPreset(['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'])}
            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] font-medium text-slate-700 cursor-pointer"
          >
            Middle &amp; High (6–10)
          </button>
          <button
            type="button"
            onClick={() => applyWingPreset(['Class 9', 'Class 10', 'Class 11', 'Class 12'])}
            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] font-medium text-slate-700 cursor-pointer"
          >
            High &amp; Senior (9–12)
          </button>
          <button
            type="button"
            onClick={() => applyWingPreset([])}
            className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Grade Groups */}
        <div className="lg:col-span-7 space-y-4">
          {GRADE_GROUPS.map((group) => (
            <div key={group.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                  {group.label}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const allSelected = group.grades.every((g) => selectedGrades[g]);
                    setSelectedGrades((prev) => {
                      const next = { ...prev };
                      group.grades.forEach((g) => {
                        next[g] = !allSelected;
                      });
                      return next;
                    });
                  }}
                  className="text-[11px] font-semibold text-[#185adb] hover:underline cursor-pointer"
                >
                  {group.grades.every((g) => selectedGrades[g]) ? 'Deselect group' : 'Select group'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                {group.grades.map((grade) => {
                  const exists = existingGradeSet.has(grade.toLowerCase());
                  const checked = Boolean(selectedGrades[grade]);
                  return (
                    <button
                      key={grade}
                      type="button"
                      onClick={() =>
                        setSelectedGrades((prev) => ({ ...prev, [grade]: !prev[grade] }))
                      }
                      className={cn(
                        'px-3 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-1.5 cursor-pointer',
                        checked
                          ? 'bg-sky-50/90 border-[#185adb] text-[#185adb] shadow-2xs'
                          : exists
                          ? 'bg-emerald-50/40 border-emerald-200 text-emerald-800 hover:bg-emerald-50/70'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white'
                      )}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{grade}</div>
                        {exists && (
                          <div className="text-[9px] font-medium text-emerald-700">Active</div>
                        )}
                      </div>
                      <div
                        className={cn(
                          'w-4 h-4 rounded-md border flex items-center justify-center shrink-0',
                          checked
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
            </div>
          ))}
        </div>

        {/* Right: Sections, Rooms, Capacity & Preview */}
        <div className="lg:col-span-5 space-y-4 bg-slate-50/70 rounded-2xl border border-slate-200/80 p-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-800 mb-1.5">
              Sections per Selected Grade
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {SECTION_PRESETS.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSectionsText(sp.value)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors',
                    sectionsText.trim().toUpperCase() === sp.value
                      ? 'bg-[#185adb] text-white border-[#185adb]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300'
                  )}
                >
                  {sp.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={sectionsText}
              onChange={(e) => setSectionsText(e.target.value)}
              placeholder="e.g. A, B, C"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-800 mb-1 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Starting Room No.</span>
              </label>
              <input
                type="text"
                value={roomStart}
                onChange={(e) => setRoomStart(e.target.value)}
                placeholder="e.g. 101 (optional)"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono text-xs"
              />
              <span className="block text-[10px] text-slate-500 mt-1">
                Auto-assigns year-long rooms
              </span>
            </div>

            <div>
              <label className="font-semibold text-slate-800 mb-1 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-slate-400" />
                <span>Max Capacity</span>
              </label>
              <input
                type="number"
                min={5}
                max={200}
                value={maxCapacity}
                onChange={(e) => setMaxCapacity(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono text-xs"
              />
              <span className="block text-[10px] text-slate-500 mt-1">
                Students per section
              </span>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={seedCoreSubjects}
              onChange={(e) => setSeedCoreSubjects(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#185adb]"
            />
            <div>
              <div className="font-semibold text-slate-800 flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-[#185adb]" />
                <span>Auto-populate Core Subjects &amp; Weekly Periods</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Prepares each class curriculum for AI Timetable drafting and Examination scheduling immediately.
              </div>
            </div>
          </label>

          {/* Live Preview */}
          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#185adb]" />
                <span>Creation Preview</span>
              </span>
              <span className="font-mono font-bold text-[#185adb]">
                {chosenGrades.length} grades × {parsedSections.length} sec = {previewClassrooms.length} class(es)
              </span>
            </div>

            {previewClassrooms.length === 0 ? (
              <div className="text-[11px] text-slate-400 py-2">
                Select at least one grade on the left to preview classrooms.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                {previewClassrooms.slice(0, 14).map((item) => (
                  <span
                    key={item.label}
                    className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-medium"
                  >
                    {item.label}
                    {item.room ? ` • Rm ${item.room}` : ''}
                  </span>
                ))}
                {previewClassrooms.length > 14 && (
                  <span className="px-2 py-0.5 rounded-md bg-sky-50 text-[#185adb] text-[10px] font-semibold">
                    +{previewClassrooms.length - 14} more
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-200/70 flex items-center justify-between gap-3 flex-wrap">
        <span className="text-[11px] text-slate-500">
          Duplicate sections are skipped automatically — safe to add extra sections to active grades anytime.
        </span>
        <div className="flex items-center gap-2 ml-auto">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={busy || chosenGrades.length === 0}
            className="px-5 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {busy
                ? 'Creating Classrooms...'
                : `Create ${previewClassrooms.length} Classroom${previewClassrooms.length === 1 ? '' : 's'}`}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
