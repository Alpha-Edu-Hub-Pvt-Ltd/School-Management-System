import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMPORT_ROWS = 2000;
export const MAX_IMPORT_COLUMNS = 256;
export const MAX_MERGE_CELLS = 1000;
export const MAX_UNCOMPRESSED_ZIP_BYTES = 20 * 1024 * 1024; // 20 MB ZIP-bomb guard

const FORBIDDEN_HEADER_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface CellMergeSpan {
  ref: string;
  startRow: number;
  endRow: number;
  startCol: number;
  endCol: number;
}

export interface WorkbookSheetInfo {
  index: number;
  name: string;
  path: string;
}

export interface ParsedWorkbookSheet {
  index: number;
  name: string;
  grid: string[][];
  merges: CellMergeSpan[];
  nonEmptyRowCount: number;
}

export interface ParsedWorkbookResult {
  fileName: string;
  isCsv: boolean;
  sheets: WorkbookSheetInfo[];
  activeSheet: ParsedWorkbookSheet;
}

export interface ExcelValidationResult {
  valid: boolean;
  error?: string;
  isCsv?: boolean;
}

export interface SpreadsheetColumn {
  header: string;
  key: string;
  width?: number;
}

function toUint8Array(input: Buffer | Uint8Array | ArrayBuffer): Uint8Array {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  return new Uint8Array(input);
}

/**
 * Validates spreadsheet file upload against:
 * 1. Size limit (max 5MB)
 * 2. Extension check (.xlsx, .csv)
 * 3. Magic-byte inspection (PK\x03\x04 for .xlsx, valid UTF-8 text for .csv)
 * 4. Rejection of executable binaries (MZ / PE) and legacy binary .xls (OLE2)
 */
export function validateSpreadsheetBuffer(
  input: Buffer | Uint8Array,
  fileName: string
): ExcelValidationResult {
  const buffer = toUint8Array(input);

  if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds the 5MB security limit (received ${(buffer.byteLength / (1024 * 1024)).toFixed(2)}MB).`,
    };
  }

  if (buffer.byteLength === 0) {
    return { valid: false, error: 'Uploaded file is empty.' };
  }

  const lowerName = String(fileName || '').toLowerCase();
  const isXlsxExt = lowerName.endsWith('.xlsx');
  const isCsvExt = lowerName.endsWith('.csv');

  if (lowerName.endsWith('.xls')) {
    return {
      valid: false,
      error: 'Legacy binary .xls spreadsheets are not supported for security reasons. Please save as .xlsx or .csv.',
    };
  }

  if (!isXlsxExt && !isCsvExt) {
    return {
      valid: false,
      error: 'Invalid file extension. Only .xlsx and .csv spreadsheets are accepted.',
    };
  }

  // Reject Windows/DOS executable binaries (MZ header)
  if (buffer.byteLength >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
    return { valid: false, error: 'Executable binary file upload rejected.' };
  }

  if (isXlsxExt) {
    if (buffer.byteLength < 4) {
      return { valid: false, error: 'Corrupted or truncated spreadsheet file.' };
    }

    const isZipMagic =
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
      (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08);

    if (!isZipMagic) {
      return {
        valid: false,
        error: 'Magic byte mismatch: File content is not a valid OpenXML spreadsheet (.xlsx).',
      };
    }

    return { valid: true, isCsv: false };
  }

  const checkLength = Math.min(buffer.byteLength, 1024);
  for (let i = 0; i < checkLength; i++) {
    if (buffer[i] === 0) {
      return {
        valid: false,
        error: 'Binary content detected in CSV file. File must be valid UTF-8 text.',
      };
    }
  }
  return { valid: true, isCsv: true };
}

function unescapeXmlEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g,
    (full, entity: string) => {
      if (entity === 'amp') return '&';
      if (entity === 'lt') return '<';
      if (entity === 'gt') return '>';
      if (entity === 'quot') return '"';
      if (entity === 'apos') return "'";
      if (entity.startsWith('#x')) {
        const cp = parseInt(entity.slice(2), 16);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : full;
      }
      if (entity.startsWith('#')) {
        const cp = parseInt(entity.slice(1), 10);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : full;
      }
      return full;
    }
  );
}

function escapeXmlText(value: unknown): string {
  return String(value ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(index: number): string {
  let col = index + 1;
  let result = '';
  while (col > 0) {
    const rem = (col - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    col = Math.floor((col - 1) / 26);
  }
  return result;
}

function colRefToIndex(ref: string): number {
  const lettersMatch = /^([A-Z]+)/i.exec(ref.trim());
  if (!lettersMatch) return -1;
  const letters = lettersMatch[1].toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

function parseCellReference(ref: string): { row: number; col: number } | null {
  const match = /^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(ref.trim());
  if (!match) return null;
  const col = colRefToIndex(match[1]);
  const row = parseInt(match[2], 10) - 1;
  if (!Number.isFinite(col) || !Number.isFinite(row) || col < 0 || row < 0) return null;
  return { row, col };
}

function isDateFormatCode(formatCode: string): boolean {
  const stripped = formatCode
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '')
    .toLowerCase();
  if (!stripped) return false;
  return /[yd]/.test(stripped) || (/m/.test(stripped) && !/h|s/.test(stripped));
}

function formatExcelSerialDate(serial: number, date1904: boolean): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return null;
  const wholeDays = Math.floor(serial);
  let epochMs: number;
  if (date1904) {
    epochMs = Date.UTC(1904, 0, 1) + wholeDays * 86400000;
  } else if (wholeDays < 60) {
    epochMs = Date.UTC(1899, 11, 31) + wholeDays * 86400000;
  } else {
    epochMs = Date.UTC(1899, 11, 30) + wholeDays * 86400000;
  }
  const dt = new Date(epochMs);
  if (Number.isNaN(dt.getTime())) return null;
  const yyyy = dt.getUTCFullYear();
  if (yyyy < 1900 || yyyy > 2200) return null;
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseWorkbookDateStyleIndices(stylesXml: string | undefined): Set<number> {
  const dateStyleIndices = new Set<number>();
  if (!stylesXml) return dateStyleIndices;

  const builtInDateFmtIds = new Set<number>([14, 15, 16, 17, 22]);
  const customDateFmtIds = new Set<number>();

  const numFmtRegex = /<numFmt\b([^>]*)\/?>/gi;
  let fmtMatch: RegExpExecArray | null;
  while ((fmtMatch = numFmtRegex.exec(stylesXml)) !== null) {
    const attrs = parseXmlAttributes(fmtMatch[1]);
    const id = parseInt(attrs.numFmtId || '', 10);
    if (Number.isFinite(id) && attrs.formatCode && isDateFormatCode(attrs.formatCode)) {
      customDateFmtIds.add(id);
    }
  }

  const cellXfsMatch = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/i.exec(stylesXml);
  if (!cellXfsMatch) return dateStyleIndices;

  const xfRegex = /<xf\b([^>]*)(?:\/>|>[\s\S]*?<\/xf>)/gi;
  let xfMatch: RegExpExecArray | null;
  let idx = 0;
  while ((xfMatch = xfRegex.exec(cellXfsMatch[1])) !== null) {
    const attrs = parseXmlAttributes(xfMatch[1]);
    const numFmtId = parseInt(attrs.numFmtId || '', 10);
    if (builtInDateFmtIds.has(numFmtId) || customDateFmtIds.has(numFmtId)) {
      dateStyleIndices.add(idx);
    }
    idx++;
  }

  return dateStyleIndices;
}

function parseMergeCellsXml(sheetXml: string): CellMergeSpan[] {
  const merges: CellMergeSpan[] = [];
  const mergeRegex = /<mergeCell\b([^>]*)\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = mergeRegex.exec(sheetXml)) !== null) {
    if (merges.length >= MAX_MERGE_CELLS) break;
    const attrs = parseXmlAttributes(match[1]);
    const ref = (attrs.ref || '').trim();
    if (!ref.includes(':')) continue;
    const [startRaw, endRaw] = ref.split(':');
    const start = parseCellReference(startRaw);
    const end = parseCellReference(endRaw);
    if (!start || !end) continue;
    if (start.col >= MAX_IMPORT_COLUMNS || end.col >= MAX_IMPORT_COLUMNS) continue;
    merges.push({
      ref,
      startRow: Math.min(start.row, end.row),
      endRow: Math.max(start.row, end.row),
      startCol: Math.min(start.col, end.col),
      endCol: Math.max(start.col, end.col),
    });
  }
  return merges;
}

function parseXmlAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrString)) !== null) {
    attrs[match[1]] = unescapeXmlEntities(match[2] ?? match[3] ?? '');
  }
  return attrs;
}

function parseSharedStrings(xml: string): string[] {
  const items: string[] = [];
  const siRegex = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const siBody = siMatch[1];
    const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
    let combined = '';
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(siBody)) !== null) {
      combined += unescapeXmlEntities(tMatch[1]);
    }
    items.push(combined);
  }
  return items;
}

function resolveWorkbookSheets(entries: Record<string, Uint8Array>): WorkbookSheetInfo[] {
  const sheets: WorkbookSheetInfo[] = [];
  if (entries['xl/workbook.xml'] && entries['xl/_rels/workbook.xml.rels']) {
    const wbXml = strFromU8(entries['xl/workbook.xml']);
    const relsXml = strFromU8(entries['xl/_rels/workbook.xml.rels']);

    const relTargetById = new Map<string, string>();
    const relRegex = /<Relationship\b([^>]*)\/?>/gi;
    let relMatch: RegExpExecArray | null;
    while ((relMatch = relRegex.exec(relsXml)) !== null) {
      const relAttrs = parseXmlAttributes(relMatch[1]);
      if (relAttrs.Id && relAttrs.Target) {
        const normalized = relAttrs.Target.replace(/^\/+/, '');
        const candidate = normalized.startsWith('xl/') ? normalized : `xl/${normalized}`;
        if (entries[candidate]) {
          relTargetById.set(relAttrs.Id, candidate);
        }
      }
    }

    const sheetRegex = /<sheet\b([^>]*)\/?>/gi;
    let sheetMatch: RegExpExecArray | null;
    while ((sheetMatch = sheetRegex.exec(wbXml)) !== null) {
      const sheetAttrs = parseXmlAttributes(sheetMatch[1]);
      const rId = sheetAttrs['r:id'] || sheetAttrs['id'];
      const targetPath = rId ? relTargetById.get(rId) : undefined;
      if (targetPath) {
        sheets.push({
          index: sheets.length,
          name: (sheetAttrs.name || `Sheet${sheets.length + 1}`).trim(),
          path: targetPath,
        });
      }
    }
  }

  if (sheets.length > 0) return sheets;

  const fallbackKeys = Object.keys(entries)
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort();
  return fallbackKeys.map((path, index) => ({
    index,
    name: `Sheet${index + 1}`,
    path,
  }));
}

function resolveFirstSheetPath(entries: Record<string, Uint8Array>): string | null {
  const sheets = resolveWorkbookSheets(entries);
  return sheets[0]?.path || null;
}

function parseWorksheetGridXml(
  sheetXml: string,
  sharedStrings: string[],
  maxRows: number,
  dateStyleIndices: Set<number>,
  date1904: boolean
): { grid: string[][]; merges: CellMergeSpan[]; nonEmptyRowCount: number } {
  const sparseRows = new Map<number, string[]>();
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;
  let fallbackRowIdx = 0;
  let maxRowIdx = -1;
  let maxColIdx = 0;
  let nonEmptyRowCount = 0;
  const maxAllowedGridRows = maxRows + 50;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowAttrs = parseXmlAttributes(rowMatch[1]);
    const parsedRowNum = rowAttrs.r ? parseInt(rowAttrs.r, 10) : NaN;
    const rowIdx = Number.isFinite(parsedRowNum) && parsedRowNum > 0 ? parsedRowNum - 1 : fallbackRowIdx;
    fallbackRowIdx = rowIdx + 1;

    if (rowIdx > maxRows + 250) {
      throw new Error(
        `Spreadsheet exceeds maximum addressable row scan depth of ${maxRows + 250} rows.`
      );
    }

    const rowCells: string[] = [];
    let fallbackColIdx = 0;
    const cellRegex = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch: RegExpExecArray | null;

    while ((cellMatch = cellRegex.exec(rowMatch[2])) !== null) {
      const attrs = parseXmlAttributes(cellMatch[1]);
      const cellBody = cellMatch[2] || '';
      const cellType = attrs.t || '';
      const styleIdx = attrs.s ? parseInt(attrs.s, 10) : -1;
      const refIdx = attrs.r ? colRefToIndex(attrs.r) : -1;
      const colIdx = refIdx >= 0 ? refIdx : fallbackColIdx;
      fallbackColIdx = colIdx + 1;

      if (colIdx < 0 || colIdx >= MAX_IMPORT_COLUMNS) continue;

      let value = '';
      if (cellType === 'inlineStr') {
        const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(cellBody)) !== null) {
          value += unescapeXmlEntities(tMatch[1]);
        }
      } else {
        const vMatch = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/i.exec(cellBody);
        const rawVal = vMatch ? unescapeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const idx = parseInt(rawVal, 10);
          value = Number.isFinite(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
        } else if (cellType === 'b') {
          value = rawVal === '1' ? 'TRUE' : 'FALSE';
        } else if (
          (!cellType || cellType === 'n') &&
          Number.isFinite(styleIdx) &&
          dateStyleIndices.has(styleIdx) &&
          rawVal.trim() !== ''
        ) {
          const num = Number(rawVal);
          const iso = formatExcelSerialDate(num, date1904);
          value = iso ?? rawVal;
        } else {
          value = rawVal;
        }
      }

      const trimmedVal = value.trim();
      if (trimmedVal !== '') {
        rowCells[colIdx] = trimmedVal;
        if (colIdx > maxColIdx) maxColIdx = colIdx;
      }
    }

    if (rowCells.some((c) => c !== undefined && c !== '')) {
      nonEmptyRowCount++;
      if (nonEmptyRowCount > maxAllowedGridRows) {
        throw new Error(
          `Spreadsheet contains more than the maximum limit of ${maxRows} data rows per import.`
        );
      }
      sparseRows.set(rowIdx, rowCells);
      if (rowIdx > maxRowIdx) maxRowIdx = rowIdx;
    }
  }

  const colCount = maxRowIdx >= 0 ? maxColIdx + 1 : 0;
  const grid: string[][] = [];
  for (let r = 0; r <= maxRowIdx; r++) {
    const src = sparseRows.get(r);
    const normalizedRow: string[] = new Array<string>(colCount);
    for (let c = 0; c < colCount; c++) {
      normalizedRow[c] = src?.[c] ?? '';
    }
    grid.push(normalizedRow);
  }

  const merges = parseMergeCellsXml(sheetXml);
  return { grid, merges, nonEmptyRowCount };
}

function parseWorksheetRowsXml(sheetXml: string, sharedStrings: string[], maxRows: number): string[][] {
  const matrix: string[][] = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowCells: string[] = [];
    let fallbackColIdx = 0;
    const cellRegex = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch: RegExpExecArray | null;

    while ((cellMatch = cellRegex.exec(rowMatch[2])) !== null) {
      const attrs = parseXmlAttributes(cellMatch[1]);
      const cellBody = cellMatch[2] || '';
      const cellType = attrs.t || '';
      const refIdx = attrs.r ? colRefToIndex(attrs.r) : -1;
      const colIdx = refIdx >= 0 ? refIdx : fallbackColIdx;
      fallbackColIdx = colIdx + 1;

      let value = '';
      if (cellType === 'inlineStr') {
        const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(cellBody)) !== null) {
          value += unescapeXmlEntities(tMatch[1]);
        }
      } else {
        const vMatch = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/i.exec(cellBody);
        const rawVal = vMatch ? unescapeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const idx = parseInt(rawVal, 10);
          value = Number.isFinite(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
        } else if (cellType === 'b') {
          value = rawVal === '1' ? 'TRUE' : 'FALSE';
        } else {
          value = rawVal;
        }
      }

      rowCells[colIdx] = value.trim();
    }

    if (rowCells.some((c) => c !== undefined && c !== '')) {
      matrix.push(rowCells);
      if (matrix.length > maxRows + 1) {
        throw new Error(
          `Spreadsheet contains more than the maximum limit of ${maxRows} data rows per import.`
        );
      }
    }
  }

  return matrix;
}

function parseCsvMatrix(csvText: string, maxRows: number): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) matrix.push(row);
      if (matrix.length > maxRows + 1) {
        throw new Error(`Spreadsheet exceeds the maximum limit of ${maxRows} data rows per import.`);
      }
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) matrix.push(row);
      if (matrix.length > maxRows + 1) {
        throw new Error(`Spreadsheet exceeds the maximum limit of ${maxRows} data rows per import.`);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c !== '')) {
    matrix.push(row);
    if (matrix.length > maxRows + 1) {
      throw new Error(`Spreadsheet exceeds the maximum limit of ${maxRows} data rows per import.`);
    }
  }

  return matrix;
}

function matrixToRowObjects(matrix: string[][], maxRows: number): Record<string, string>[] {
  if (matrix.length === 0) return [];
  const rawHeaders = matrix[0] || [];
  const headers = rawHeaders.map((h) => {
    const trimmed = String(h || '').trim();
    return FORBIDDEN_HEADER_KEYS.has(trimmed) ? '' : trimmed;
  });

  const rows: Record<string, string>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    if (rows.length >= maxRows) break;
    const rawRow = matrix[r];
    const rowObj: Record<string, string> = {};
    let hasValue = false;
    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (!header) continue;
      const val = String(rawRow[c] ?? '').trim();
      rowObj[header] = val;
      if (val !== '') hasValue = true;
    }
    if (hasValue) rows.push(rowObj);
  }
  return rows;
}

function unzipOpenXmlEntries(bytes: Uint8Array): Record<string, Uint8Array> {
  let totalDecompressed = 0;
  const entries = unzipSync(bytes, {
    filter(file) {
      const name = file.name.replace(/\\/g, '/');
      if (name.includes('..') || name.startsWith('/')) {
        throw new Error('Unsafe path entry detected inside spreadsheet archive.');
      }
      totalDecompressed += Number(file.originalSize || 0);
      if (totalDecompressed > MAX_UNCOMPRESSED_ZIP_BYTES || Number(file.size || 0) > MAX_UNCOMPRESSED_ZIP_BYTES) {
        throw new Error('Spreadsheet archive exceeds the 20MB decompressed security limit.');
      }
      return (
        name === 'xl/workbook.xml' ||
        name === 'xl/_rels/workbook.xml.rels' ||
        name === 'xl/sharedStrings.xml' ||
        name === 'xl/styles.xml' ||
        /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)
      );
    },
  });

  // Also verify post-decompression buffer sizes in case zip headers lied about originalSize
  let actualTotal = 0;
  for (const data of Object.values(entries)) {
    actualTotal += data.byteLength;
    if (actualTotal > MAX_UNCOMPRESSED_ZIP_BYTES) {
      throw new Error('Spreadsheet archive exceeds the 20MB decompressed security limit.');
    }
  }

  return entries;
}

/**
 * Parses an OpenXML (.xlsx) or CSV buffer into a raw workbook structure containing
 * worksheet metadata, sparse-aligned cell grids, merged-cell spans, and formatted dates
 * for the universal Smart Template Importer.
 */
export async function parseSpreadsheetWorkbook(
  input: Buffer | Uint8Array,
  fileName: string,
  options?: { sheetIndex?: number; maxRows?: number }
): Promise<ParsedWorkbookResult> {
  const maxRows = options?.maxRows ?? MAX_IMPORT_ROWS;
  const bytes = toUint8Array(input);
  const validation = validateSpreadsheetBuffer(bytes, fileName);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  if (validation.isCsv) {
    const csvText = strFromU8(bytes).replace(/^\uFEFF/, '');
    const matrix = parseCsvMatrix(csvText, maxRows + 50);
    const maxCols = Math.min(
      MAX_IMPORT_COLUMNS,
      matrix.reduce((max, r) => Math.max(max, r.length), 0)
    );
    const normalizedGrid = matrix.map((r) => {
      const out = new Array<string>(maxCols);
      for (let c = 0; c < maxCols; c++) {
        out[c] = String(r[c] ?? '').trim();
      }
      return out;
    });
    return {
      fileName,
      isCsv: true,
      sheets: [{ index: 0, name: 'CSV', path: 'csv' }],
      activeSheet: {
        index: 0,
        name: 'CSV',
        grid: normalizedGrid,
        merges: [],
        nonEmptyRowCount: normalizedGrid.length,
      },
    };
  }

  const entries = unzipOpenXmlEntries(bytes);
  const sheets = resolveWorkbookSheets(entries);
  if (sheets.length === 0) {
    throw new Error('Spreadsheet contains no readable worksheets.');
  }

  const requestedIdx = options?.sheetIndex ?? 0;
  const safeIndex = requestedIdx >= 0 && requestedIdx < sheets.length ? requestedIdx : 0;
  const targetSheet = sheets[safeIndex];
  if (!entries[targetSheet.path]) {
    throw new Error('Selected worksheet could not be read from spreadsheet archive.');
  }

  const sharedStrings = entries['xl/sharedStrings.xml']
    ? parseSharedStrings(strFromU8(entries['xl/sharedStrings.xml']))
    : [];

  const stylesXml = entries['xl/styles.xml'] ? strFromU8(entries['xl/styles.xml']) : undefined;
  const dateStyleIndices = parseWorkbookDateStyleIndices(stylesXml);
  const wbXml = entries['xl/workbook.xml'] ? strFromU8(entries['xl/workbook.xml']) : '';
  const date1904 = /<workbookPr\b[^>]*date1904\s*=\s*["']?(?:1|true)["']?/i.test(wbXml);

  const parsed = parseWorksheetGridXml(
    strFromU8(entries[targetSheet.path]),
    sharedStrings,
    maxRows,
    dateStyleIndices,
    date1904
  );

  return {
    fileName,
    isCsv: false,
    sheets,
    activeSheet: {
      index: safeIndex,
      name: targetSheet.name,
      grid: parsed.grid,
      merges: parsed.merges,
      nonEmptyRowCount: parsed.nonEmptyRowCount,
    },
  };
}

/**
 * Parses an OpenXML (.xlsx) or CSV buffer/Uint8Array cleanly using fflate (zero third-party XML/archive CVEs)
 * with ZIP-bomb size caps, header prototype-pollution guards, and row limits.
 */
export async function parseSpreadsheetRows(
  input: Buffer | Uint8Array,
  fileName: string,
  maxRows: number = MAX_IMPORT_ROWS
): Promise<{ rows: Record<string, string>[]; totalRows: number }> {
  const bytes = toUint8Array(input);
  const validation = validateSpreadsheetBuffer(bytes, fileName);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  if (validation.isCsv) {
    const matrix = parseCsvMatrix(strFromU8(bytes), maxRows);
    const rows = matrixToRowObjects(matrix, maxRows);
    return { rows, totalRows: rows.length };
  }

  const entries = unzipOpenXmlEntries(bytes);

  const sheetPath = resolveFirstSheetPath(entries);
  if (!sheetPath || !entries[sheetPath]) {
    throw new Error('Spreadsheet contains no readable worksheets.');
  }

  const sharedStrings = entries['xl/sharedStrings.xml']
    ? parseSharedStrings(strFromU8(entries['xl/sharedStrings.xml']))
    : [];

  const matrix = parseWorksheetRowsXml(strFromU8(entries[sheetPath]), sharedStrings, maxRows);
  const rows = matrixToRowObjects(matrix, maxRows);
  return { rows, totalRows: rows.length };
}

export function sanitizeSheetName(sheetName: string): string {
  const cleaned = String(sheetName || 'Sheet1')
    .replace(/[:\\/?*\[\]]/g, '-')
    .trim()
    .slice(0, 31);
  return cleaned || 'Sheet1';
}

/**
 * Generates an OpenXML (.xlsx) byte archive using fflate without legacy archiver/unzipper/xlsx packages.
 */
export function createXlsxBytes(
  sheetName: string,
  columns: SpreadsheetColumn[],
  dataRows: Record<string, unknown>[]
): Uint8Array {
  const matrix: Array<Array<string | number>> = [
    columns.map((c) => c.header),
    ...dataRows.map((row) =>
      columns.map((col) => {
        const val = row[col.key] ?? row[col.header];
        if (typeof val === 'number' && Number.isFinite(val)) return val;
        if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
        if (val instanceof Date) return val.toISOString().split('T')[0];
        return val === undefined || val === null ? '' : String(val);
      })
    ),
  ];

  const colWidths = columns.map((c, idx) => {
    if (typeof c.width === 'number' && c.width > 0) return c.width;
    const maxLen = Math.max(
      String(c.header || '').length,
      ...matrix.slice(1).map((r) => String(r[idx] ?? '').length)
    );
    return Math.min(36, Math.max(12, maxLen + 4));
  });

  return createXlsxBytesFromMatrix(sheetName, matrix, colWidths);
}

export function createXlsxBytesFromMatrix(
  sheetName: string,
  matrix: Array<Array<string | number>>,
  colWidths?: number[]
): Uint8Array {
  const safeSheet = sanitizeSheetName(sheetName);
  const colCount = matrix[0]?.length || 1;
  const resolvedWidths = Array.from({ length: colCount }, (_, idx) => {
    if (colWidths && typeof colWidths[idx] === 'number') return colWidths[idx];
    const maxLen = Math.max(10, ...matrix.map((r) => String(r[idx] ?? '').length));
    return Math.min(36, Math.max(12, maxLen + 4));
  });

  const colsXml = `<cols>${resolvedWidths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
    )
    .join('')}</cols>`;

  const sheetDataRowsXml = matrix
    .map((row, rowIdx) => {
      const rowNum = rowIdx + 1;
      const isHeader = rowIdx === 0;
      const cellsXml = row
        .map((val, colIdx) => {
          const ref = `${colIndexToLetter(colIdx)}${rowNum}`;
          const styleAttr = isHeader ? ' s="1"' : '';
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"${styleAttr} t="n"><v>${val}</v></c>`;
          }
          const strVal = escapeXmlText(val ?? '');
          return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${strVal}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  const worksheetXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `${colsXml}<sheetData>${sheetDataRowsXml}</sheetData></worksheet>`;

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="${escapeXmlText(safeSheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/></patternFill></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>` +
    `</styleSheet>`;

  return zipSync(
    {
      '[Content_Types].xml': strToU8(contentTypesXml),
      '_rels/.rels': strToU8(rootRelsXml),
      'xl/workbook.xml': strToU8(workbookXml),
      'xl/_rels/workbook.xml.rels': strToU8(workbookRelsXml),
      'xl/styles.xml': strToU8(stylesXml),
      'xl/worksheets/sheet1.xml': strToU8(worksheetXml),
    },
    { level: 6 }
  );
}

/**
 * Server-compatible helper generating an Excel workbook Buffer using fflate.
 */
export async function createExcelWorkbookBuffer(
  sheetName: string,
  columns: SpreadsheetColumn[],
  dataRows: Record<string, unknown>[]
): Promise<Buffer> {
  return Buffer.from(createXlsxBytes(sheetName, columns, dataRows));
}
