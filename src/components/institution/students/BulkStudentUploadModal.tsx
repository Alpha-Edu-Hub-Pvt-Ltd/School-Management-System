'use client';

import React from 'react';
import { AlertCircle, Check, CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';

export interface BulkStudentUploadModalProps {
  open: boolean;
  onClose: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  handleFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  bulkFileName: string;
  handleDownloadTemplate: () => void;
  bulkError: string | null;
  bulkSuccessMsg: string | null;
  parsedRows: any[];
  isUploadingBulk: boolean;
  handleBulkSubmit: () => void;
}

export function BulkStudentUploadModal({
  open,
  onClose,
  fileInputRef,
  handleFileChange,
  bulkFileName,
  handleDownloadTemplate,
  bulkError,
  bulkSuccessMsg,
  parsedRows,
  isUploadingBulk,
  handleBulkSubmit,
}: BulkStudentUploadModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Bulk Student Import via Excel / CSV</h3>
              <p className="text-xs text-slate-500">Ingest entire class cohorts directly into institutional database</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/20 rounded-2xl p-6 text-center cursor-pointer transition-colors"
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".xlsx, .xls, .csv"
              className="hidden"
            />
            <FileSpreadsheet className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-slate-800">
              {bulkFileName ? bulkFileName : 'Select or drag & drop student Excel/CSV spreadsheet'}
            </h4>
            <p className="text-xs text-slate-400 mt-1">
              Supported formats: .xlsx, .xls, .csv
            </p>
            <div className="mt-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold">
                Browse File
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Need the standard column layout? Download our pre-formatted template.</span>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 underline shrink-0"
            >
              Download Template
            </button>
          </div>

          {bulkError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{bulkError}</span>
            </div>
          )}

          {bulkSuccessMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{bulkSuccessMsg}</span>
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  Parsed Preview ({parsedRows.length} students detected)
                </span>
                <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Ready to import
                </span>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold sticky top-0">
                    <tr>
                      <th className="p-2">Reg ID</th>
                      <th className="p-2">Name</th>
                      <th className="p-2">Class</th>
                      <th className="p-2">Gender</th>
                      <th className="p-2">Parent Contact</th>
                      <th className="p-2">Fee Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.slice(0, 10).map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="p-2 font-mono font-medium text-blue-700">{r.registration_id || 'Auto'}</td>
                        <td className="p-2 font-semibold text-slate-900">{r.full_name}</td>
                        <td className="p-2">{r.class_grade} - {r.section}</td>
                        <td className="p-2">{r.gender}</td>
                        <td className="p-2">{r.parent_phone}</td>
                        <td className="p-2 capitalize">{r.fee_status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            {parsedRows.length > 0 ? `${parsedRows.length} records ready for database commit` : 'No file loaded'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={parsedRows.length === 0 || isUploadingBulk}
              onClick={handleBulkSubmit}
              className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors shadow-xs flex items-center gap-1.5"
            >
              {isUploadingBulk ? 'Ingesting Database Records...' : `Import ${parsedRows.length} Students`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
