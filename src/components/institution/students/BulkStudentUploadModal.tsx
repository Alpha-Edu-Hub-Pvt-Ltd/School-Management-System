'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Check,
  Download,
  FileSpreadsheet,
  Layers,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ParsedWorkbookResult } from '@/lib/excel';
import {
  downloadXlsxFromObjects,
  parseSpreadsheetWorkbookFile,
} from '@/lib/spreadsheet-client';
import { detectSheetHeaders } from '@/lib/import/header-detector';
import {
  analyzeMappingState,
  applyManualColumnMapping,
  autoMapColumns,
} from '@/lib/import/column-mapper';
import { transformAndValidateDataset } from '@/lib/import/engine';
import {
  STUDENT_ALL_KNOWN_ALIASES,
  STUDENT_IMPORT_FIELDS,
  STUDENT_IMPORT_SCHEMA,
  type NormalizedStudentImportRecord,
  type StudentImportFieldKey,
} from '@/lib/import/student-config';
import type { ColumnMappingEntry } from '@/lib/import/types';
import type {
  BulkEnrolledStudentItem,
  StudentPreviewRowResolution,
} from '@/services/student-import.service';
import ModalPortal from '@/components/ui/ModalPortal';
import { SmartColumnMapperStep } from '@/components/institution/students/SmartColumnMapperStep';
import { ImportPreviewStep } from '@/components/institution/students/ImportPreviewStep';

export interface BulkStudentUploadModalProps {
  open: boolean;
  onClose: () => void;
  onImportComplete: () => Promise<void> | void;
}

type ImporterStep = 1 | 2 | 3 | 4;

const IMPORT_CHUNK_SIZE = 50;

export function BulkStudentUploadModal({
  open,
  onClose,
  onImportComplete,
}: BulkStudentUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedFileRef = useRef<File | null>(null);

  const [step, setStep] = useState<ImporterStep>(1);
  const [workbook, setWorkbook] = useState<ParsedWorkbookResult | null>(null);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [headerRowOverride, setHeaderRowOverride] = useState<number | undefined>(undefined);
  const [headerDepthOverride, setHeaderDepthOverride] = useState<1 | 2 | undefined>(undefined);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  const [mappings, setMappings] = useState<ColumnMappingEntry<StudentImportFieldKey>[]>([]);

  const [resolutionsByRow, setResolutionsByRow] = useState<
    Map<number, StudentPreviewRowResolution>
  >(new Map());
  const [isCheckingServer, setIsCheckingServer] = useState(false);
  const [serverCheckError, setServerCheckError] = useState<string | null>(null);
  const [skipInvalidAndDuplicates, setSkipInvalidAndDuplicates] = useState(true);

  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ processed: 0, total: 0 });
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{
    importedCount: number;
    skippedCount: number;
    emailsSentCount: number;
    errors: string[];
    results: BulkEnrolledStudentItem[];
    message: string;
  } | null>(null);
  const [copiedUser, setCopiedUser] = useState<string | null>(null);

  const resetAll = () => {
    selectedFileRef.current = null;
    setStep(1);
    setWorkbook(null);
    setSelectedSheetIndex(0);
    setHeaderRowOverride(undefined);
    setHeaderDepthOverride(undefined);
    setParseError(null);
    setIsParsing(false);
    setMappings([]);
    setResolutionsByRow(new Map());
    setIsCheckingServer(false);
    setServerCheckError(null);
    setSkipInvalidAndDuplicates(true);
    setIsImporting(false);
    setImportProgress({ processed: 0, total: 0 });
    setImportError(null);
    setImportSummary(null);
    setCopiedUser(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (!open) {
      resetAll();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isImporting && !isParsing) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isImporting, isParsing, onClose]);

  const headerDetection = useMemo(() => {
    if (!workbook) return null;
    return detectSheetHeaders(
      {
        sheetName: workbook.activeSheet.name,
        grid: workbook.activeSheet.grid,
        merges: workbook.activeSheet.merges,
      },
      STUDENT_ALL_KNOWN_ALIASES,
      {
        headerRowIndex: headerRowOverride,
        headerRowCount: headerDepthOverride,
      }
    );
  }, [workbook, headerRowOverride, headerDepthOverride]);

  useEffect(() => {
    if (!headerDetection) {
      setMappings([]);
      return;
    }
    setMappings(autoMapColumns(headerDetection.columns, STUDENT_IMPORT_SCHEMA));
  }, [headerDetection]);

  const mappingAnalysis = useMemo(
    () => analyzeMappingState(mappings, STUDENT_IMPORT_SCHEMA),
    [mappings]
  );

  const validatedDataset = useMemo(() => {
    if (step < 3 || !headerDetection) {
      return null;
    }
    return transformAndValidateDataset(
      headerDetection.expandedGrid,
      headerDetection.dataStartRowIndex,
      mappings,
      STUDENT_IMPORT_SCHEMA
    );
  }, [step, headerDetection, mappings]);

  const readyRowsToSubmit = useMemo(() => {
    if (!validatedDataset) return [] as NormalizedStudentImportRecord[];

    const seenCodes = new Set<string>();
    const seenEmails = new Set<string>();
    const chosen: NormalizedStudentImportRecord[] = [];

    for (const row of validatedDataset.rows) {
      if (!row.isValid) continue;

      const serverRes = resolutionsByRow.get(row.sourceRowNumber);
      const isDbDup = Boolean(serverRes?.duplicateInDbCode || serverRes?.duplicateInDbEmail);
      const codeKey = row.record.student_code.trim().toLowerCase();
      const emailKey = row.record.student_email.trim().toLowerCase();
      const isBatchDup =
        (codeKey !== '' && seenCodes.has(codeKey)) ||
        (emailKey !== '' && seenEmails.has(emailKey));

      if ((isDbDup || isBatchDup) && skipInvalidAndDuplicates) {
        continue;
      }

      if (codeKey) seenCodes.add(codeKey);
      if (emailKey) seenEmails.add(emailKey);
      chosen.push(row.record);
    }

    return chosen;
  }, [validatedDataset, resolutionsByRow, skipInvalidAndDuplicates]);

  const handleDownloadSampleTemplate = () => {
    downloadXlsxFromObjects({
      sheetName: 'Student_Template',
      fileName: 'Alpha_Student_Smart_Import_Template.xlsx',
      rows: [
        {
          'Admission No': '26101',
          'Student Name': 'Aarav Sharma',
          'Student Email': 'aarav.sharma@gmail.com',
          Class: 'Class 10',
          Section: 'A',
          'Roll Number': '01',
          DOB: '2011-05-14',
          Gender: 'Male',
          'Parent Name': 'Rajesh Sharma',
          'Guardian Mobile': '9876543210',
          'Parent Email': 'rajesh.sharma@gmail.com',
          'Fee Due Amount': 0,
          'Fee Paid Amount': 0,
        },
        {
          'Admission No': '26102',
          'Student Name': 'Diya Verma',
          'Student Email': 'diya.verma@gmail.com',
          Class: 'Class 10',
          Section: 'A',
          'Roll Number': '02',
          DOB: '2011-09-21',
          Gender: 'Female',
          'Parent Name': 'Sunita Verma',
          'Guardian Mobile': '9876543211',
          'Parent Email': 'sunita.verma@gmail.com',
          'Fee Due Amount': 0,
          'Fee Paid Amount': 0,
        },
      ],
    });
  };

  const loadWorkbookFromFile = async (file: File, sheetIdx = 0) => {
    setIsParsing(true);
    setParseError(null);
    setImportSummary(null);
    setImportError(null);
    setHeaderRowOverride(undefined);
    setHeaderDepthOverride(undefined);

    try {
      const parsed = await parseSpreadsheetWorkbookFile(file, { sheetIndex: sheetIdx });
      if (parsed.activeSheet.nonEmptyRowCount === 0) {
        setParseError('The uploaded spreadsheet contains no readable rows.');
        setWorkbook(null);
        return;
      }
      setWorkbook(parsed);
      setSelectedSheetIndex(parsed.activeSheet.index);
    } catch (err: unknown) {
      setWorkbook(null);
      setParseError(
        err instanceof Error
          ? err.message
          : 'Failed to parse spreadsheet. Please upload a valid .xlsx or .csv file.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    selectedFileRef.current = file;
    await loadWorkbookFromFile(file, 0);
  };

  const handleSheetChange = async (nextIdx: number) => {
    const file = selectedFileRef.current;
    if (!file) return;
    await loadWorkbookFromFile(file, nextIdx);
  };

  const handleEnterPreviewStep = async () => {
    if (!headerDetection || !mappingAnalysis.isReadyToValidate) return;
    setStep(3);

    const dataset = transformAndValidateDataset(
      headerDetection.expandedGrid,
      headerDetection.dataStartRowIndex,
      mappings,
      STUDENT_IMPORT_SCHEMA
    );

    if (dataset.rows.length === 0) {
      setResolutionsByRow(new Map());
      return;
    }

    setIsCheckingServer(true);
    setServerCheckError(null);

    try {
      const res = await fetch('/api/institution/students/bulk-upload/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: dataset.rows.map((r) => ({
            rowNumber: r.sourceRowNumber,
            student_code: r.record.student_code || undefined,
            student_email: r.record.student_email || undefined,
            class_grade: r.record.class_grade || undefined,
            section: r.record.section || undefined,
            fee_amount_due: r.record.fee_amount_due,
            fee_amount_paid: r.record.fee_amount_paid,
          })),
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: string;
        resolutions?: StudentPreviewRowResolution[];
      };
      if (!res.ok || !json.success) {
        setServerCheckError(json.error || 'Could not verify existing records on server');
        return;
      }

      const map = new Map<number, StudentPreviewRowResolution>();
      for (const item of json.resolutions ?? []) {
        map.set(item.rowNumber, item);
      }
      setResolutionsByRow(map);
    } catch {
      setServerCheckError('Network error checking duplicates on server');
    } finally {
      setIsCheckingServer(false);
    }
  };

  const handleCommitImport = async () => {
    if (readyRowsToSubmit.length === 0) return;

    setIsImporting(true);
    setImportError(null);
    setImportProgress({ processed: 0, total: readyRowsToSubmit.length });
    setStep(4);

    let totalImported = 0;
    let totalSkipped = 0;
    let totalEmails = 0;
    const allErrors: string[] = [];
    const allResults: BulkEnrolledStudentItem[] = [];

    try {
      for (let offset = 0; offset < readyRowsToSubmit.length; offset += IMPORT_CHUNK_SIZE) {
        const chunk = readyRowsToSubmit.slice(offset, offset + IMPORT_CHUNK_SIZE);
        const res = await fetch('/api/institution/students/bulk-upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            students: chunk,
            onDuplicate: skipInvalidAndDuplicates ? 'skip' : 'error',
            sourceFormat: 'smart_importer',
          }),
        });
        const data = (await res.json()) as {
          success: boolean;
          error?: string;
          importedCount?: number;
          skippedCount?: number;
          emailsSentCount?: number;
          errors?: string[];
          results?: BulkEnrolledStudentItem[];
        };

        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Bulk student import failed.');
        }

        totalImported += data.importedCount ?? 0;
        totalSkipped += data.skippedCount ?? 0;
        totalEmails += data.emailsSentCount ?? 0;
        if (Array.isArray(data.errors)) allErrors.push(...data.errors);
        if (Array.isArray(data.results)) allResults.push(...data.results);

        setImportProgress({
          processed: Math.min(offset + chunk.length, readyRowsToSubmit.length),
          total: readyRowsToSubmit.length,
        });
      }

      setImportSummary({
        importedCount: totalImported,
        skippedCount: totalSkipped,
        emailsSentCount: totalEmails,
        errors: allErrors,
        results: allResults.slice(0, 50),
        message: `Imported ${totalImported} student(s) (${totalEmails} credentials dispatched${totalSkipped > 0 ? `, ${totalSkipped} duplicates skipped` : ''}).`,
      });

      await onImportComplete();
    } catch (err: unknown) {
      setImportError(
        err instanceof Error ? err.message : 'Network error during student bulk import.'
      );
    } finally {
      setIsImporting(false);
    }
  };

  if (!open) return null;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs animate-in fade-in duration-150 font-sans">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="smart-student-importer-title"
          className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Modal Header & Stepper */}
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="smart-student-importer-title"
                    className="text-sm font-bold text-slate-900"
                  >
                    Smart Student Template Importer
                  </h3>
                  <p className="text-xs text-slate-500">
                    Detects merged or multi-row headers, maps custom columns, and validates before
                    enrolling
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isImporting}
                onClick={onClose}
                aria-label="Close bulk importer"
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] overflow-x-auto pb-0.5">
              {[
                { id: 1, label: '1. Upload & Headers' },
                { id: 2, label: '2. Map Columns' },
                { id: 3, label: '3. Preview & Validate' },
                { id: 4, label: '4. Import Result' },
              ].map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'px-2.5 py-1 rounded-full font-semibold whitespace-nowrap border',
                    step === item.id
                      ? 'bg-[#185adb] text-white border-[#185adb]'
                      : step > item.id
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-white text-slate-400 border-slate-200'
                  )}
                >
                  {item.label}
                </div>
              ))}
            </div>
          </div>

          {/* Step Body */}
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            {step === 1 && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span className="text-slate-600">
                    Upload any school Excel (<code className="font-mono">.xlsx</code>) or CSV
                    roster — custom column names &amp; merged headers are supported.
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadSampleTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[#185adb] font-semibold text-[11px] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Sample Template (.xlsx)</span>
                  </button>
                </div>

                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/20 rounded-2xl p-6 text-center cursor-pointer transition-colors"
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileInputChange}
                    accept=".xlsx,.csv"
                    className="hidden"
                  />
                  {isParsing ? (
                    <RefreshCw className="w-9 h-9 text-emerald-500 mx-auto mb-2 animate-spin" />
                  ) : (
                    <Upload className="w-9 h-9 text-emerald-500 mx-auto mb-2" />
                  )}
                  <h4 className="text-sm font-bold text-slate-800">
                    {workbook ? workbook.fileName : 'Select student .xlsx or .csv spreadsheet'}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1">
                    OpenXML (.xlsx) or UTF-8 CSV • Up to 5 MB / 2,000 rows
                  </p>
                </div>

                {parseError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{parseError}</span>
                  </div>
                )}

                {workbook && headerDetection && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-emerald-900">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>
                          Detected {headerDetection.columns.length} columns and ~
                          {headerDetection.totalDataRowsEstimate} data rows
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Header row #{headerDetection.headerRowIndex + 1} (
                        {headerDetection.headerRowCount === 2 ? '2-row merged header' : 'Single header row'}
                        )
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      {workbook.sheets.length > 1 && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Worksheet Tab
                          </label>
                          <select
                            value={selectedSheetIndex}
                            onChange={(e) => void handleSheetChange(Number(e.target.value))}
                            className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                          >
                            {workbook.sheets.map((s) => (
                              <option key={s.index} value={s.index}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Header Row Position
                        </label>
                        <select
                          value={headerDetection.headerRowIndex}
                          onChange={(e) => setHeaderRowOverride(Number(e.target.value))}
                          className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                        >
                          {headerDetection.candidateRows.map((cand) => (
                            <option key={cand.rowIndex} value={cand.rowIndex}>
                              Row {cand.rowNumber}: {cand.previewText.slice(0, 48)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Header Structure
                        </label>
                        <button
                          type="button"
                          disabled={headerDetection.headerRowIndex === 0}
                          onClick={() =>
                            setHeaderDepthOverride(headerDetection.headerRowCount === 2 ? 1 : 2)
                          }
                          className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5 text-slate-500" />
                          <span>
                            {headerDetection.headerRowCount === 2
                              ? '2-Row Grouped Header'
                              : '1-Row Standard Header'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {step === 2 && headerDetection && (
              <SmartColumnMapperStep
                fields={STUDENT_IMPORT_FIELDS}
                analysis={mappingAnalysis}
                onChangeMapping={(colIdx, fieldKey) =>
                  setMappings((prev) => applyManualColumnMapping(prev, colIdx, fieldKey))
                }
                onResetAutoMap={() =>
                  setMappings(autoMapColumns(headerDetection.columns, STUDENT_IMPORT_SCHEMA))
                }
              />
            )}

            {step === 3 && validatedDataset && (
              <ImportPreviewStep
                dataset={validatedDataset}
                resolutionsByRow={resolutionsByRow}
                isCheckingServer={isCheckingServer}
                serverCheckError={serverCheckError}
                skipInvalidAndDuplicates={skipInvalidAndDuplicates}
                onToggleSkipInvalidAndDuplicates={setSkipInvalidAndDuplicates}
                readyToSubmitCount={readyRowsToSubmit.length}
              />
            )}

            {step === 4 && (
              <div className="space-y-4">
                {isImporting && (
                  <div className="p-6 rounded-xl border border-slate-200 bg-slate-50 text-center space-y-3">
                    <RefreshCw className="w-8 h-8 text-[#185adb] mx-auto animate-spin" />
                    <div className="text-sm font-bold text-slate-900">
                      Enrolling Students ({importProgress.processed} / {importProgress.total})
                    </div>
                    <div className="w-full max-w-md mx-auto h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-200"
                        style={{
                          width: `${importProgress.total > 0 ? Math.round((importProgress.processed / importProgress.total) * 100) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {importError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{importError}</span>
                  </div>
                )}

                {importSummary && (
                  <div className="space-y-3">
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">{importSummary.message}</p>
                        {importSummary.errors.length > 0 && (
                          <p className="mt-1 text-amber-800">
                            {importSummary.errors.length} row(s) reported errors:{' '}
                            {importSummary.errors.slice(0, 3).join(' | ')}
                          </p>
                        )}
                      </div>
                    </div>

                    {importSummary.results.length > 0 && (
                      <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-slate-100 text-slate-600 font-bold sticky top-0">
                            <tr>
                              <th className="py-2 px-3">Student</th>
                              <th className="py-2 px-3">Reg ID</th>
                              <th className="py-2 px-3">Login ID</th>
                              <th className="py-2 px-3">Temp Password</th>
                              <th className="py-2 px-3">Email Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {importSummary.results.map((item, idx) => (
                              <tr key={`${item.student_code}-${idx}`} className="hover:bg-slate-50">
                                <td className="py-2 px-3 font-medium text-slate-900">
                                  {item.full_name}
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-600">
                                  {item.student_code}
                                </td>
                                <td className="py-2 px-3 font-mono text-[#185adb]">
                                  {item.username}
                                </td>
                                <td className="py-2 px-3 font-mono">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard.writeText(item.temporary_password);
                                      setCopiedUser(item.username);
                                      setTimeout(() => setCopiedUser(null), 1500);
                                    }}
                                    className="inline-flex items-center gap-1 text-slate-800 hover:text-blue-600 cursor-pointer"
                                  >
                                    <span>{item.temporary_password}</span>
                                    {copiedUser === item.username ? (
                                      <Check className="w-3 h-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-slate-400" />
                                    )}
                                  </button>
                                </td>
                                <td className="py-2 px-3">
                                  {item.email_dispatched ? (
                                    <span className="text-emerald-700 font-semibold">Dispatched</span>
                                  ) : (
                                    <span className="text-slate-500">Saved</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
            <div>
              {step === 2 && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Change File / Header Row</span>
                </button>
              )}
              {step === 3 && (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Adjust Mapping</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isImporting}
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors disabled:opacity-40 cursor-pointer"
              >
                {step === 4 && importSummary ? 'Done' : 'Cancel'}
              </button>

              {step === 1 && (
                <button
                  type="button"
                  disabled={!headerDetection || headerDetection.columns.length === 0 || isParsing}
                  onClick={() => setStep(2)}
                  className="px-5 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] disabled:opacity-50 rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next: Map Columns</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              {step === 2 && (
                <button
                  type="button"
                  disabled={!mappingAnalysis.isReadyToValidate}
                  onClick={() => void handleEnterPreviewStep()}
                  className="px-5 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] disabled:opacity-50 rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next: Preview &amp; Validate</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              {step === 3 && (
                <button
                  type="button"
                  disabled={
                    readyRowsToSubmit.length === 0 ||
                    isCheckingServer ||
                    (!skipInvalidAndDuplicates &&
                      ((validatedDataset?.errorRowCount ?? 0) > 0 ||
                        (validatedDataset?.duplicateInFileCount ?? 0) > 0))
                  }
                  onClick={() => void handleCommitImport()}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Import {readyRowsToSubmit.length} Students</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
