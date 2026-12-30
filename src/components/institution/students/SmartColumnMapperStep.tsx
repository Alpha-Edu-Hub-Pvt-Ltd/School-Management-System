'use client';

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitMerge,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  ColumnMappingEntry,
  ImportFieldDefinition,
  MappingAnalysisResult,
  MappingMatchConfidence,
} from '@/lib/import/types';

export interface SmartColumnMapperStepProps<TFieldKey extends string> {
  fields: readonly ImportFieldDefinition<TFieldKey>[];
  analysis: MappingAnalysisResult<TFieldKey>;
  onChangeMapping: (colIndex: number, targetField: TFieldKey | null) => void;
  onResetAutoMap: () => void;
}

function confidenceBadge(confidence: MappingMatchConfidence): {
  label: string;
  cls: string;
} {
  switch (confidence) {
    case 'exact':
      return {
        label: 'Exact match',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'synonym':
      return {
        label: 'Auto-mapped',
        cls: 'bg-sky-50 text-blue-700 border-sky-200',
      };
    case 'fuzzy':
      return {
        label: 'Suggested',
        cls: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    case 'manual':
      return {
        label: 'Manual',
        cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      };
    case 'unmapped':
    default:
      return {
        label: 'Ignored',
        cls: 'bg-slate-100 text-slate-500 border-slate-200',
      };
  }
}

export function SmartColumnMapperStep<TFieldKey extends string>({
  fields,
  analysis,
  onChangeMapping,
  onResetAutoMap,
}: SmartColumnMapperStepProps<TFieldKey>) {
  const groupedFields = useMemo(() => {
    const groups = new Map<string, ImportFieldDefinition<TFieldKey>[]>();
    for (const field of fields) {
      const list = groups.get(field.category) ?? [];
      list.push(field);
      groups.set(field.category, list);
    }
    return Array.from(groups.entries());
  }, [fields]);

  const conflictingFields = useMemo(
    () => new Set(analysis.conflicts.map((c) => c.targetField)),
    [analysis.conflicts]
  );

  const mappedCount = analysis.mappings.filter((m) => m.targetField !== null).length;

  return (
    <div className="space-y-4">
      {/* Required Fields Readiness Bar */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Sparkles className="w-3.5 h-3.5 text-[#185adb]" />
            <span>Required Target Fields ({mappedCount} of {analysis.mappings.length} columns mapped)</span>
          </div>
          <button
            type="button"
            onClick={onResetAutoMap}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-600 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Re-run Auto Map</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {analysis.requiredStatuses.map((status) => (
            <span
              key={status.fieldKey}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border',
                status.satisfied
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              )}
            >
              {status.satisfied ? (
                <CheckCircle2 className="w-3 h-3 shrink-0" />
              ) : (
                <XCircle className="w-3 h-3 shrink-0" />
              )}
              <span>{status.label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Duplicate Target Field Conflict Warning */}
      {analysis.conflicts.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Duplicate Target Column Mapping Detected</span>
          </div>
          <ul className="list-disc pl-5 text-[11px] space-y-0.5">
            {analysis.conflicts.map((conflict) => (
              <li key={conflict.targetField}>
                <strong>{conflict.fieldLabel}</strong> is mapped multiple times from:{' '}
                {conflict.conflictingHeaders.join(', ')}. Set duplicates to &ldquo;Ignore&rdquo; or
                pick another field.
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Column-to-Field Mapping Table */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100/95 text-[10px] uppercase tracking-wider font-bold text-slate-500 sticky top-0 z-10 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 min-w-[175px]">Excel / CSV Column</th>
                <th className="py-2.5 px-3 min-w-[160px]">Sample Values</th>
                <th className="py-2.5 px-3 w-[110px]">Status</th>
                <th className="py-2.5 px-3 min-w-[220px]">System Target Field</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {analysis.mappings.map((mapping: ColumnMappingEntry<TFieldKey>) => {
                const badge = confidenceBadge(mapping.confidence);
                const hasConflict =
                  mapping.targetField !== null && conflictingFields.has(mapping.targetField);

                return (
                  <tr
                    key={mapping.colIndex}
                    className={cn(
                      'hover:bg-slate-50/70 transition-colors',
                      hasConflict && 'bg-amber-50/50'
                    )}
                  >
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-semibold text-slate-900 break-words">
                        {mapping.sourceHeader}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-[10px] text-slate-400 font-mono">
                          Col #{mapping.colIndex + 1}
                        </span>
                        {mapping.isMergedHeader && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200 text-[9px] font-semibold">
                            <GitMerge className="w-2.5 h-2.5" />
                            Merged
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 align-top">
                      {mapping.sampleValues.length > 0 ? (
                        <div className="space-y-0.5 text-[11px] text-slate-600">
                          {mapping.sampleValues.slice(0, 2).map((sample, idx) => (
                            <div key={idx} className="truncate max-w-[190px]" title={sample}>
                              {sample}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">Empty column</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 align-top">
                      <span
                        className={cn(
                          'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap',
                          hasConflict
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : badge.cls
                        )}
                      >
                        {hasConflict ? 'Conflict' : badge.label}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 align-top">
                      <select
                        aria-label={`Map column ${mapping.sourceHeader}`}
                        value={mapping.targetField ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          onChangeMapping(
                            mapping.colIndex,
                            val === '' ? null : (val as TFieldKey)
                          );
                        }}
                        className={cn(
                          'w-full h-8 px-2.5 rounded-lg border text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20',
                          hasConflict
                            ? 'border-amber-400 text-amber-900 bg-amber-50/40'
                            : mapping.targetField
                              ? 'border-emerald-300 text-slate-900'
                              : 'border-slate-200 text-slate-500'
                        )}
                      >
                        <option value="">-- Ignore this column --</option>
                        {groupedFields.map(([category, categoryFields]) => (
                          <optgroup key={category} label={category}>
                            {categoryFields.map((field) => (
                              <option key={field.key} value={field.key}>
                                {field.label}
                                {field.required ? ' *' : ''}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
