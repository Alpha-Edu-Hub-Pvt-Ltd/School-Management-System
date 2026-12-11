'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Search, X, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DEFAULT_ROMAN_GRADES,
  extractActiveRomanGrades,
  formatSubjectWithRoman,
  parseSubjectRoman,
} from '@/lib/subjectGrades';

interface TeacherSubjectMatrixProps {
  primarySubjects: string[];
  secondarySubjects: string[];
  onChange: (nextPrimary: string[], nextSecondary: string[]) => void;
  classesCatalog?: Array<{ class_grade?: string | null; assigned_grade?: string | null }>;
  subjectsCatalog?: Array<{ name?: string | null }>;
  accent?: 'blue' | 'purple';
  compact?: boolean;
}

export function TeacherSubjectMatrix({
  primarySubjects,
  secondarySubjects,
  onChange,
  classesCatalog = [],
  subjectsCatalog = [],
  accent = 'blue',
  compact = false,
}: TeacherSubjectMatrixProps) {
  const [search, setSearch] = useState('');
  const [customSubject, setCustomSubject] = useState('');
  const [customAddedSubjects, setCustomAddedSubjects] = useState<string[]>([]);

  const romanGrades = useMemo(() => {
    const normalized = classesCatalog.map((c) => ({
      class_grade: c.class_grade || c.assigned_grade || null,
    }));
    const active = extractActiveRomanGrades(normalized);
    // Also ensure any roman already selected by this teacher is visible as a column
    const selectedRomans = new Set<string>(active);
    [...primarySubjects, ...secondarySubjects].forEach((item) => {
      const p = parseSubjectRoman(item);
      if (p.romanGrade) selectedRomans.add(p.romanGrade);
    });
    const order = DEFAULT_ROMAN_GRADES as readonly string[];
    const allOrder = ['I', 'II', 'III', 'IV', ...order];
    return allOrder.filter((r) => selectedRomans.has(r));
  }, [classesCatalog, primarySubjects, secondarySubjects]);

  const baseSubjects = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const addBase = (raw?: string | null) => {
      const parsed = parseSubjectRoman(String(raw || ''));
      const name = parsed.baseSubject;
      if (!name) return;
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(name);
      }
    };

    subjectsCatalog.forEach((s) => addBase(s.name));
    customAddedSubjects.forEach((s) => addBase(s));
    [...primarySubjects, ...secondarySubjects].forEach((s) => addBase(s));

    const q = search.trim().toLowerCase();
    return q ? list.filter((s) => s.toLowerCase().includes(q)) : list;
  }, [subjectsCatalog, customAddedSubjects, primarySubjects, secondarySubjects, search]);

  const primarySet = useMemo(
    () => new Set(primarySubjects.map((s) => s.trim().toLowerCase())),
    [primarySubjects]
  );
  const secondarySet = useMemo(
    () => new Set(secondarySubjects.map((s) => s.trim().toLowerCase())),
    [secondarySubjects]
  );

  const toggleEntry = (subjectRomanName: string, tier: 'primary' | 'secondary') => {
    const key = subjectRomanName.trim().toLowerCase();
    const isCurrentlyPrimary = primarySet.has(key);
    const isCurrentlySecondary = secondarySet.has(key);

    const nextPrimary = primarySubjects.filter((s) => s.trim().toLowerCase() !== key);
    const nextSecondary = secondarySubjects.filter((s) => s.trim().toLowerCase() !== key);

    if (tier === 'primary' && !isCurrentlyPrimary) {
      nextPrimary.push(subjectRomanName);
    } else if (tier === 'secondary' && !isCurrentlySecondary) {
      nextSecondary.push(subjectRomanName);
    }

    onChange(nextPrimary, nextSecondary);
  };

  const handleAddCustomSubject = () => {
    const parsed = parseSubjectRoman(customSubject);
    const clean = parsed.baseSubject;
    if (!clean) return;
    if (!customAddedSubjects.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setCustomAddedSubjects((prev) => [...prev, clean]);
    }
    setCustomSubject('');
  };

  const removeTag = (tag: string, tier: 'primary' | 'secondary') => {
    const key = tag.trim().toLowerCase();
    if (tier === 'primary') {
      onChange(
        primarySubjects.filter((s) => s.trim().toLowerCase() !== key),
        secondarySubjects
      );
    } else {
      onChange(
        primarySubjects,
        secondarySubjects.filter((s) => s.trim().toLowerCase() !== key)
      );
    }
  };

  const primaryAccent =
    accent === 'purple'
      ? 'bg-purple-600 border-purple-600 text-white'
      : 'bg-[#185adb] border-[#185adb] text-white';

  const secondaryAccent =
    accent === 'purple'
      ? 'bg-amber-500 border-amber-500 text-white'
      : 'bg-amber-500 border-amber-500 text-white';

  return (
    <div className="space-y-3 text-xs">
      {/* Top Bar: Legend + Search + Custom Subject */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
            <span className={cn('w-4 h-4 rounded flex items-center justify-center text-[9px] font-bold', primaryAccent)}>P</span>
            Primary Subject (First Priority)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
            <span className={cn('w-4 h-4 rounded flex items-center justify-center text-[9px] font-bold', secondaryAccent)}>S</span>
            Secondary Subject (Backup / Minor)
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter subjects..."
              className="pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] w-36 focus:outline-none focus:border-[#185adb]"
            />
          </div>

          <div className="flex items-center gap-1">
            <input
              type="text"
              value={customSubject}
              onChange={(e) => setCustomSubject(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomSubject();
                }
              }}
              placeholder="Add custom subject..."
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] w-36 focus:outline-none focus:border-[#185adb]"
            />
            <button
              type="button"
              onClick={handleAddCustomSubject}
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="Add custom subject row"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Matrix Table: Subject x Roman Grade */}
      <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
        <div className={cn('overflow-x-auto', compact ? 'max-h-64 overflow-y-auto' : 'max-h-80 overflow-y-auto')}>
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10 text-[10px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2 min-w-[140px] bg-slate-50 sticky left-0 z-20 border-r border-slate-200">
                  Subject
                </th>
                {romanGrades.map((roman) => (
                  <th key={roman} className="px-2 py-2 text-center min-w-[66px]">
                    Class {roman}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {baseSubjects.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, romanGrades.length + 1)} className="px-4 py-6 text-center text-xs text-slate-400">
                    No subjects designed in database yet — configure subjects under Classes or type a custom subject above.
                  </td>
                </tr>
              ) : (
                baseSubjects.map((baseSub) => (
                <tr key={baseSub} className="hover:bg-slate-50/50">
                  <td className="px-3 py-2 font-semibold text-slate-800 bg-white sticky left-0 border-r border-slate-100 whitespace-nowrap">
                    {baseSub}
                  </td>
                  {romanGrades.map((roman) => {
                    const label = formatSubjectWithRoman(baseSub, roman);
                    const key = label.toLowerCase();
                    const isP = primarySet.has(key);
                    const isS = secondarySet.has(key);
                    return (
                      <td key={roman} className="px-1.5 py-1.5 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleEntry(label, 'primary')}
                            title={`Mark ${label} as Primary Subject`}
                            aria-pressed={isP}
                            className={cn(
                              'w-5 h-5 rounded border text-[10px] font-bold flex items-center justify-center transition-colors cursor-pointer',
                              isP
                                ? primaryAccent
                                : 'bg-white border-slate-200 text-slate-400 hover:border-slate-400 hover:text-slate-700'
                            )}
                          >
                            {isP ? <Check className="w-3 h-3 stroke-[3]" /> : 'P'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleEntry(label, 'secondary')}
                            title={`Mark ${label} as Secondary Subject`}
                            aria-pressed={isS}
                            className={cn(
                              'w-5 h-5 rounded border text-[10px] font-bold flex items-center justify-center transition-colors cursor-pointer',
                              isS
                                ? secondaryAccent
                                : 'bg-white border-slate-200 text-slate-400 hover:border-amber-400 hover:text-amber-600'
                            )}
                          >
                            {isS ? <Check className="w-3 h-3 stroke-[3]" /> : 'S'}
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Summary Pills */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div className="p-3 rounded-xl bg-sky-50/60 border border-sky-100 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#185adb] block">
            Primary Subjects ({primarySubjects.length})
          </span>
          {primarySubjects.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {primarySubjects.map((sub) => (
                <span
                  key={sub}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-sky-200 text-[11px] font-semibold text-slate-800"
                >
                  <span>{sub}</span>
                  <button
                    type="button"
                    onClick={() => removeTag(sub, 'primary')}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <span className="text-[11px] text-slate-400 italic">No primary subjects selected</span>
          )}
        </div>

        <div className="p-3 rounded-xl bg-amber-50/50 border border-amber-100 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block">
            Secondary Subjects ({secondarySubjects.length})
          </span>
          {secondarySubjects.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {secondarySubjects.map((sub) => (
                <span
                  key={sub}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-amber-200 text-[11px] font-semibold text-slate-800"
                >
                  <span>{sub}</span>
                  <button
                    type="button"
                    onClick={() => removeTag(sub, 'secondary')}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <span className="text-[11px] text-slate-400 italic">No secondary subjects selected</span>
          )}
        </div>
      </div>
    </div>
  );
}
