'use client';

import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Loader2 } from 'lucide-react';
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
] as const;

export interface BatchConfigurePayload {
  grades: string[];
  sections: string[];
  room_start: string | null;
  max_capacity: number | null;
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

export function ClassSetupPanel({
  mode = 'onboarding',
  existingGradeSet = new Set(),
  sessionYear = '',
  busy = false,
  onSubmit,
  onCancel,
}: ClassSetupPanelProps) {
  const [selectedGrades, setSelectedGrades] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    STANDARD_GRADES.forEach((g) => {
      init[g] = mode === 'modal' ? !existingGradeSet.has(g.toLowerCase()) : false;
    });
    return init;
  });

  const selectableGrades = useMemo(
    () =>
      STANDARD_GRADES.filter(
        (g) => !(mode === 'modal' && existingGradeSet.has(g.toLowerCase()))
      ),
    [mode, existingGradeSet]
  );

  const chosenGrades = useMemo(
    () => selectableGrades.filter((g) => selectedGrades[g]),
    [selectableGrades, selectedGrades]
  );

  const allSelected =
    selectableGrades.length > 0 && selectableGrades.every((g) => selectedGrades[g]);

  const handleToggleAll = () => {
    const next: Record<string, boolean> = {};
    selectableGrades.forEach((g) => {
      next[g] = !allSelected;
    });
    setSelectedGrades(next);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (chosenGrades.length === 0) return;
    onSubmit({
      grades: [...chosenGrades],
      sections: ['A'],
      room_start: null,
      max_capacity: null,
      seed_core_subjects: false,
    });
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className={cn(
        'bg-white rounded-2xl border border-slate-200 overflow-hidden',
        mode === 'onboarding' ? 'max-w-2xl mx-auto mt-6 shadow-xs' : ''
      )}
    >
      {/* Sleek Header & Description */}
      <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 text-[#185adb] flex items-center justify-center shrink-0 mt-0.5">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 tracking-tight">
              {mode === 'onboarding'
                ? 'Choose Classes (5th – 12th Standard)'
                : 'Add Grades (5th – 12th Standard)'}
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {sessionYear
                ? <>Select the standards active for <span className="font-medium text-slate-700">{sessionYear}</span>. </>
                : <>Select the standards active on your campus. </>}
              Each selected grade initializes with Section A—you can add extra sections, permanent rooms, and subjects right after.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleAll}
          disabled={selectableGrades.length === 0}
          className="text-xs font-semibold text-[#185adb] hover:underline shrink-0 pt-1 cursor-pointer disabled:opacity-40"
        >
          {allSelected ? 'Clear All' : 'Select All'}
        </button>
      </div>

      {/* Simple 4x2 Grade Grid (Class 5 - Class 12) */}
      <div className="p-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {STANDARD_GRADES.map((grade) => {
            const alreadyExists = mode === 'modal' && existingGradeSet.has(grade.toLowerCase());
            const checked = alreadyExists || Boolean(selectedGrades[grade]);
            return (
              <button
                key={grade}
                type="button"
                disabled={alreadyExists}
                onClick={() =>
                  setSelectedGrades((prev) => ({ ...prev, [grade]: !prev[grade] }))
                }
                className={cn(
                  'px-3.5 py-3 rounded-xl border text-left transition-all flex items-center justify-between',
                  alreadyExists
                    ? 'bg-emerald-50/60 border-emerald-200 text-emerald-700 cursor-not-allowed'
                    : checked
                    ? 'bg-sky-50/80 border-[#185adb] text-[#185adb] cursor-pointer shadow-2xs'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white cursor-pointer'
                )}
              >
                <span className="text-xs font-semibold">{grade}</span>
                <div
                  className={cn(
                    'w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0',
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
      </div>

      {/* Footer */}
      <div className="px-6 py-4 bg-slate-50/60 border-t border-slate-100 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500">
          {chosenGrades.length > 0
            ? `${chosenGrades.length} grade${chosenGrades.length === 1 ? '' : 's'} selected`
            : 'Select one or more classes to continue'}
        </span>

        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={busy || chosenGrades.length === 0}
            className="px-5 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {busy
                ? 'Creating...'
                : mode === 'onboarding'
                ? 'Create Grades'
                : 'Add Grades'}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
