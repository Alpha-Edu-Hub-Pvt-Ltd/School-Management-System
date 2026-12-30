'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  ImportDatasetValidationResult,
  ValidatedImportRow,
} from '@/lib/import/types';
import type { NormalizedStaffImportRecord } from '@/lib/import/staff-config';
import type { StaffPreviewRowResolution } from '@/services/staff-import.service';

export interface StaffImportPreviewStepProps {
  dataset: ImportDatasetValidationResult<NormalizedStaffImportRecord>;
  resolutionsByRow: Map<number, StaffPreviewRowResolution>;
  isCheckingServer: boolean;
  serverCheckError: string | null;
  hasDesignationCatalog: boolean;
  skipInvalidAndDuplicates: boolean;
  onToggleSkipInvalidAndDuplicates: (value: boolean) => void;
  readyToSubmitCount: number;
}

type PreviewFilterMode = 'all' | 'valid' | 'errors' | 'duplicates';

export function StaffImportPreviewStep({
  dataset,
  resolutionsByRow,
  isCheckingServer,
  serverCheckError,
  hasDesignationCatalog,
  skipInvalidAndDuplicates,
  onToggleSkipInvalidAndDuplicates,
  readyToSubmitCount,
}: StaffImportPreviewStepProps) {
  const [filterMode, setFilterMode] = useState<PreviewFilterMode>('all');

  const stats = useMemo(() => {
    let dbDuplicates = 0;
    let catalogWarnings = 0;

    for (const row of dataset.rows) {
      const serverRes = resolutionsByRow.get(row.sourceRowNumber);
      if (serverRes?.duplicateInDbCode || serverRes?.duplicateInDbEmail) {
        dbDuplicates++;
      }
      if (serverRes && hasDesignationCatalog && !serverRes.designationInCatalog) {
        catalogWarnings++;
      }
    }

    return {
      total: dataset.rows.length,
      valid: dataset.validRows.length,
      errors: dataset.errorRowCount,
      duplicates: dataset.duplicateInFileCount + dbDuplicates,
      dbDuplicates,
      catalogWarnings,
    };
  }, [dataset, resolutionsByRow, hasDesignationCatalog]);

  const filteredRows = useMemo(() => {
    return dataset.rows.filter((row: ValidatedImportRow<NormalizedStaffImportRecord>) => {
      const serverRes = resolutionsByRow.get(row.sourceRowNumber);
      const isDbDup = Boolean(serverRes?.duplicateInDbCode || serverRes?.duplicateInDbEmail);
      const isDup = row.isDuplicateInFile || isDbDup;
      const hasCatalogWarn = Boolean(
        serverRes && hasDesignationCatalog && !serverRes.designationInCatalog
      );

      if (filterMode === 'valid') return row.isValid && !isDup;
      if (filterMode === 'errors') {
        return !row.isValid || row.issues.some((i) => i.severity === 'warning') || hasCatalogWarn;
      }
      if (filterMode === 'duplicates') return isDup;
      return true;
    });
  }, [dataset.rows, filterMode, resolutionsByRow, hasDesignationCatalog]);

  return (
    <div className="space-y-4">
      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="text-[11px] text-slate-500 block">Detected Rows</span>
          <span className="text-lg font-bold text-slate-900 tabular-nums">{stats.total}</span>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
          <span className="text-[11px] text-emerald-700 block">Ready to Onboard</span>
          <span className="text-lg font-bold text-emerald-800 tabular-nums">
            {readyToSubmitCount}
          </span>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
          <span className="text-[11px] text-rose-700 block">Validation Errors</span>
          <span className="text-lg font-bold text-rose-800 tabular-nums">{stats.errors}</span>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <span className="text-[11px] text-amber-700 block">Duplicates Found</span>
          <span className="text-lg font-bold text-amber-800 tabular-nums">{stats.duplicates}</span>
        </div>
      </div>

      {/* Filter Tabs + Server Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          {([
            { id: 'all', label: `All (${stats.total})` },
            { id: 'valid', label: `Clean (${readyToSubmitCount})` },
            { id: 'errors', label: `Issues (${stats.errors})` },
            { id: 'duplicates', label: `Duplicates (${stats.duplicates})` },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={cn(
                'px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer',
                filterMode === tab.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          {isCheckingServer ? (
            <span className="inline-flex items-center gap-1.5 text-blue-600 font-medium">
              <RefreshCw className="w-3 h-3 animate-spin" />
              Checking existing staff, designations &amp; emails...
            </span>
          ) : serverCheckError ? (
            <span className="text-rose-600 font-medium">{serverCheckError}</span>
          ) : (
            <span className="text-emerald-700 font-medium">
              {stats.dbDuplicates === 0
                ? 'Tenant duplicate check clear'
                : `${stats.dbDuplicates} DB duplicate(s) flagged`}
              {stats.catalogWarnings > 0 ? ` • ${stats.catalogWarnings} uncataloged designation(s)` : ''}
            </span>
          )}
        </div>
      </div>

      {(dataset.truncatedRowCount ?? 0) > 0 && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>
            Spreadsheet contains <strong>{dataset.truncatedRowCount}</strong> extra row(s) past the
            2,000-row per-upload limit. Only the first 2,000 rows are loaded; split the file to
            import remaining staff.
          </span>
        </div>
      )}

      {(stats.errors > 0 || stats.duplicates > 0) && (
        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 cursor-pointer">
          <input
            type="checkbox"
            checked={skipInvalidAndDuplicates}
            onChange={(e) => onToggleSkipInvalidAndDuplicates(e.target.checked)}
            className="w-4 h-4 rounded border-amber-400 text-emerald-600 focus:ring-emerald-500"
          />
          <span>
            Onboard valid staff only and automatically skip rows with errors or duplicates (
            {readyToSubmitCount} faculty member(s) will be created; uncheck for all-or-nothing
            strict validation)
          </span>
        </label>
      )}

      {/* Preview Table */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="bg-slate-100/95 border-b border-slate-200 text-slate-600 font-bold sticky top-0 z-10">
              <tr>
                <th className="py-2 px-2.5 w-14">Row #</th>
                <th className="py-2 px-2.5">Full Name</th>
                <th className="py-2 px-2.5">Staff ID</th>
                <th className="py-2 px-2.5">Email &amp; Phone</th>
                <th className="py-2 px-2.5">Role &amp; Dept</th>
                <th className="py-2 px-2.5">DOJ / Salary</th>
                <th className="py-2 px-2.5 min-w-[175px]">Validation Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No rows match the selected preview filter.
                  </td>
                </tr>
              ) : (
                filteredRows.slice(0, 100).map((row) => {
                  const serverRes = resolutionsByRow.get(row.sourceRowNumber);
                  const isDbDup = Boolean(
                    serverRes?.duplicateInDbCode || serverRes?.duplicateInDbEmail
                  );
                  const rowErrors = row.issues.filter((i) => i.severity === 'error');
                  const rowWarnings = row.issues.filter((i) => i.severity === 'warning');
                  const hasCatalogNotice = Boolean(
                    serverRes && hasDesignationCatalog && !serverRes.designationInCatalog
                  );

                  return (
                    <tr
                      key={row.sourceRowNumber}
                      className={cn(
                        'hover:bg-slate-50/80 transition-colors',
                        !row.isValid && 'bg-rose-50/50',
                        row.isValid && (isDbDup || row.isDuplicateInFile) && 'bg-amber-50/50'
                      )}
                    >
                      <td className="py-2 px-2.5 font-mono text-slate-500">
                        {row.sourceRowNumber}
                      </td>
                      <td className="py-2 px-2.5 font-semibold text-slate-900">
                        {row.record.full_name || (
                          <span className="text-rose-600 italic">Missing</span>
                        )}
                      </td>
                      <td className="py-2 px-2.5 font-mono text-[#185adb]">
                        {row.record.staff_code || 'Auto'}
                      </td>
                      <td className="py-2 px-2.5">
                        <div className="text-slate-700">
                          {row.record.email || (
                            <span className="text-rose-600 italic">Missing</span>
                          )}
                        </div>
                        <div className="text-slate-500 font-mono text-[10px]">
                          {row.record.phone || (
                            <span className="text-rose-600 italic">Missing</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2.5">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="font-medium text-slate-800">
                            {serverRes?.matchedDesignation || row.record.designation}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-[#185adb] border border-sky-200/70 text-[9px] font-semibold">
                            {serverRes?.resolvedPortalRole || row.record.portal_role}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {serverRes?.matchedDepartment || row.record.department}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 font-mono text-slate-600">
                        <div>{row.record.date_joined || 'Today'}</div>
                        <div className="text-[10px] text-slate-500">
                          ₹{row.record.monthly_salary.toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="py-2 px-2.5">
                        {rowErrors.length > 0 ? (
                          <div className="space-y-0.5 text-rose-700">
                            {rowErrors.slice(0, 2).map((issue, idx) => (
                              <div key={idx} className="flex items-start gap-1">
                                <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                                <span>{issue.message}</span>
                              </div>
                            ))}
                          </div>
                        ) : isDbDup ? (
                          <div className="flex items-start gap-1 text-amber-800 font-medium">
                            <Copy className="w-3 h-3 shrink-0 mt-0.5" />
                            <span>
                              Exists in DB
                              {serverRes?.existingStaffName
                                ? ` (${serverRes.existingStaffName})`
                                : ''}
                            </span>
                          </div>
                        ) : row.isDuplicateInFile ? (
                          <div className="flex items-start gap-1 text-amber-700 font-medium">
                            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                            <span>Duplicate in file ({row.duplicateFields.join(', ')})</span>
                          </div>
                        ) : hasCatalogNotice ? (
                          <div className="flex items-start gap-1 text-amber-700">
                            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                            <span>Designation not in configured catalog</span>
                          </div>
                        ) : rowWarnings.length > 0 ? (
                          <div className="flex items-start gap-1 text-amber-700">
                            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                            <span>{rowWarnings[0].message}</span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            Valid
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {filteredRows.length > 100 && (
          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
            Showing first 100 of {filteredRows.length} rows in preview table; all{' '}
            {readyToSubmitCount} clean rows will be processed on import.
          </div>
        )}
      </div>
    </div>
  );
}
