'use client';

import {
  createXlsxBytes,
  createXlsxBytesFromMatrix,
  parseSpreadsheetRows,
  parseSpreadsheetWorkbook,
  type ParsedWorkbookResult,
  type SpreadsheetColumn,
} from '@/lib/excel';

function triggerBytesDownload(bytes: Uint8Array, fileName: string, mimeType: string) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, 100);
}

export function downloadXlsxFromObjects(params: {
  sheetName: string;
  rows: Record<string, unknown>[];
  fileName: string;
}) {
  const { sheetName, rows, fileName } = params;
  const keys = rows.length > 0 ? Object.keys(rows[0]) : [];
  const columns: SpreadsheetColumn[] = keys.map((k) => ({ header: k, key: k }));
  const bytes = createXlsxBytes(sheetName, columns, rows);
  triggerBytesDownload(
    bytes,
    fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export function downloadXlsxFromMatrix(params: {
  sheetName: string;
  headers: string[];
  matrix: Array<Array<string | number>>;
  fileName: string;
}) {
  const { sheetName, headers, matrix, fileName } = params;
  const sheetRows = [headers, ...matrix];
  const widths = headers.map((hdr, colIdx) => {
    const maxLen = Math.max(
      String(hdr || '').length,
      ...matrix.map((r) => String(r[colIdx] ?? '').length)
    );
    return Math.min(36, Math.max(12, maxLen + 4));
  });
  const bytes = createXlsxBytesFromMatrix(sheetName, sheetRows, widths);
  triggerBytesDownload(
    bytes,
    fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export async function parseSpreadsheetFile(file: File): Promise<Record<string, string>[]> {
  const buf = await file.arrayBuffer();
  const { rows } = await parseSpreadsheetRows(new Uint8Array(buf), file.name);
  return rows;
}

export async function parseSpreadsheetWorkbookFile(
  file: File,
  options?: { sheetIndex?: number; maxRows?: number }
): Promise<ParsedWorkbookResult> {
  const buf = await file.arrayBuffer();
  return parseSpreadsheetWorkbook(new Uint8Array(buf), file.name, options);
}
