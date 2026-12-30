import type { CellMergeSpan } from '@/lib/excel';
import type {
  DetectedHeaderColumn,
  HeaderCandidateSummary,
  HeaderDetectionResult,
  RawSheetInput,
} from '@/lib/import/types';

const FORBIDDEN_HEADER_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_HEADER_SCAN_ROWS = 25;

/**
 * Normalizes a spreadsheet column header into a canonical searchable token string
 * while filtering prototype-pollution property names.
 */
export function normalizeHeaderText(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (FORBIDDEN_HEADER_KEYS.has(trimmed)) return '';

  const normalized = trimmed
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[&/|>]+/g, ' ')
    .replace(/[_\-.:*()\[\]#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (FORBIDDEN_HEADER_KEYS.has(normalized)) return '';
  return normalized;
}

export function tokenizeHeader(raw: string): string[] {
  const norm = normalizeHeaderText(raw);
  return norm ? norm.split(' ').filter(Boolean) : [];
}

function isEmailLike(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function isDateLike(value: string): boolean {
  const v = value.trim();
  return (
    /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(v) ||
    /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(v)
  );
}

function isPhoneOrIdNumericLike(value: string): boolean {
  const v = value.trim();
  return /^[+]?\d[\d\s\-]{6,}$/.test(v) || /^\d{4,}$/.test(v);
}

function looksLikeDataCell(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  return isEmailLike(v) || isDateLike(v) || isPhoneOrIdNumericLike(v);
}

/**
 * Propagates merge-anchor values across spanned cells inside the header inspection band
 * so horizontal category banners and vertically merged column headers retain alignment.
 */
export function expandMergedCellsInHeaderRegion(
  grid: string[][],
  merges: CellMergeSpan[],
  maxScanRow = MAX_HEADER_SCAN_ROWS
): { expandedGrid: string[][]; wideBannerRows: Set<number>; mergedRowSet: Set<number> } {
  const rowLimit = Math.min(grid.length, maxScanRow);
  const colCount = grid.reduce((max, r) => Math.max(max, r.length), 0);
  const expandedGrid: string[][] = grid.map((r) => {
    const copy = new Array<string>(colCount);
    for (let c = 0; c < colCount; c++) {
      copy[c] = String(r[c] ?? '').trim();
    }
    return copy;
  });

  const wideBannerRows = new Set<number>();
  const mergedRowSet = new Set<number>();

  for (const merge of merges) {
    if (merge.startRow >= rowLimit) continue;
    const anchorRow = expandedGrid[merge.startRow];
    if (!anchorRow) continue;
    const anchorValue = String(anchorRow[merge.startCol] ?? '').trim();
    const rowEnd = Math.min(merge.endRow, grid.length - 1);
    const colEnd = Math.min(merge.endCol, colCount - 1);

    for (let r = merge.startRow; r <= rowEnd; r++) {
      mergedRowSet.add(r);
      if (!anchorValue) continue;
      for (let c = merge.startCol; c <= colEnd; c++) {
        if (!expandedGrid[r][c]) {
          expandedGrid[r][c] = anchorValue;
        }
      }
    }

    if (
      colEnd - merge.startCol + 1 >= Math.max(3, Math.floor(colCount * 0.7)) &&
      rowEnd === merge.startRow
    ) {
      wideBannerRows.add(merge.startRow);
    }
  }

  return { expandedGrid, wideBannerRows, mergedRowSet };
}

function buildNormalizedAliasSet(knownAliases: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const alias of knownAliases) {
    const norm = normalizeHeaderText(alias);
    if (norm) set.add(norm);
  }
  return set;
}

function scoreHeaderCandidateRow(
  rowIndex: number,
  row: string[],
  knownAliasSet: Set<string>,
  wideBannerRows: Set<number>
): { score: number; nonEmptyCount: number } {
  const nonEmptyCells = row.filter((c) => c.trim() !== '');
  const nonEmptyCount = nonEmptyCells.length;
  if (nonEmptyCount === 0) return { score: -100, nonEmptyCount: 0 };

  const uniqueNormalized = new Set(nonEmptyCells.map((c) => normalizeHeaderText(c)).filter(Boolean));
  if (wideBannerRows.has(rowIndex) || (nonEmptyCount >= 3 && uniqueNormalized.size <= 1)) {
    return { score: -40, nonEmptyCount };
  }
  if (nonEmptyCount === 1) {
    return { score: -20, nonEmptyCount };
  }

  let aliasHits = 0;
  let dataCellHits = 0;
  let shortLabelHits = 0;

  for (const cell of nonEmptyCells) {
    const norm = normalizeHeaderText(cell);
    if (!norm) continue;
    if (knownAliasSet.has(norm)) {
      aliasHits++;
    } else if (looksLikeDataCell(cell)) {
      dataCellHits++;
    } else if (cell.length <= 45) {
      shortLabelHits++;
    }
  }

  const uniquenessRatio = uniqueNormalized.size / nonEmptyCount;
  let score = 0;
  score += nonEmptyCount * 2;
  score += aliasHits * 12;
  score += shortLabelHits * 2;
  score += uniquenessRatio * 6;
  score -= dataCellHits * 14;
  score -= rowIndex * 0.25;

  return { score: Math.round(score * 100) / 100, nonEmptyCount };
}

function detectMultiRowHeaderAbove(
  headerRowIndex: number,
  expandedGrid: string[][],
  merges: CellMergeSpan[],
  wideBannerRows: Set<number>
): boolean {
  if (headerRowIndex <= 0) return false;
  const parentRowIdx = headerRowIndex - 1;
  if (wideBannerRows.has(parentRowIdx)) return false;

  const parentRow = expandedGrid[parentRowIdx] || [];
  const childRow = expandedGrid[headerRowIndex] || [];
  const parentNonEmpty = parentRow.filter((v) => v.trim() !== '').length;
  if (parentNonEmpty < 2) return false;

  const hasHeaderMergeSpanningRow = merges.some(
    (m) =>
      (m.startRow <= parentRowIdx && m.endRow >= headerRowIndex) ||
      (m.startRow === parentRowIdx && m.endRow === parentRowIdx && m.endCol > m.startCol)
  );
  if (hasHeaderMergeSpanningRow) return true;

  // Also treat adjacent text-only header band as multi-row if parent groups repeat across >=2 child columns
  const parentDataLike = parentRow.some((v) => v && looksLikeDataCell(v));
  if (parentDataLike) return false;

  let groupedPairs = 0;
  for (let c = 1; c < parentRow.length; c++) {
    const p = normalizeHeaderText(parentRow[c]);
    const prevP = normalizeHeaderText(parentRow[c - 1]);
    const child = normalizeHeaderText(childRow[c]);
    if (p && p === prevP && child && child !== p) {
      groupedPairs++;
    }
  }
  return groupedPairs >= 1;
}

function collectActiveColumnIndices(
  grid: string[][],
  headerRows: number[],
  dataStartRowIndex: number
): number[] {
  const maxCols = grid.reduce((max, r) => Math.max(max, r.length), 0);
  const active: number[] = [];
  for (let c = 0; c < maxCols; c++) {
    const hasHeader = headerRows.some((rIdx) => String(grid[rIdx]?.[c] ?? '').trim() !== '');
    if (hasHeader) {
      active.push(c);
      continue;
    }
    const sampleScanEnd = Math.min(grid.length, dataStartRowIndex + 100);
    let hasData = false;
    for (let r = dataStartRowIndex; r < sampleScanEnd; r++) {
      if (String(grid[r]?.[c] ?? '').trim() !== '') {
        hasData = true;
        break;
      }
    }
    if (hasData) active.push(c);
  }
  return active;
}

/**
 * Automatically locates real column headers across sheets containing blank leading lines,
 * title banners, horizontally merged group headers, and vertically merged column headers.
 */
export function detectSheetHeaders(
  sheet: RawSheetInput,
  knownAliases: readonly string[] = [],
  override?: { headerRowIndex?: number; headerRowCount?: 1 | 2 }
): HeaderDetectionResult {
  const { grid, merges } = sheet;
  if (grid.length === 0) {
    return {
      headerRowIndex: 0,
      headerRowCount: 1,
      dataStartRowIndex: 1,
      columns: [],
      candidateRows: [],
      expandedGrid: [],
      totalDataRowsEstimate: 0,
    };
  }

  const scanLimit = Math.min(grid.length, MAX_HEADER_SCAN_ROWS);
  const { expandedGrid, wideBannerRows, mergedRowSet } = expandMergedCellsInHeaderRegion(
    grid,
    merges,
    scanLimit
  );
  const knownAliasSet = buildNormalizedAliasSet(knownAliases);

  const candidateRows: HeaderCandidateSummary[] = [];
  let bestRowIndex = 0;
  let bestScore = -Infinity;

  for (let r = 0; r < scanLimit; r++) {
    const row = expandedGrid[r] || [];
    const { score, nonEmptyCount } = scoreHeaderCandidateRow(r, row, knownAliasSet, wideBannerRows);
    if (nonEmptyCount > 0) {
      const previewParts = Array.from(new Set(row.filter(Boolean))).slice(0, 5);
      candidateRows.push({
        rowIndex: r,
        rowNumber: r + 1,
        previewText: previewParts.join(' | '),
        score,
        nonEmptyCount,
      });
    }
    if (score > bestScore) {
      bestScore = score;
      bestRowIndex = r;
    }
  }

  const headerRowIndex =
    override?.headerRowIndex !== undefined &&
    override.headerRowIndex >= 0 &&
    override.headerRowIndex < grid.length
      ? override.headerRowIndex
      : bestRowIndex;

  const autoTwoRow = detectMultiRowHeaderAbove(headerRowIndex, expandedGrid, merges, wideBannerRows);
  const headerRowCount: 1 | 2 =
    override?.headerRowCount !== undefined
      ? override.headerRowCount === 2 && headerRowIndex > 0
        ? 2
        : 1
      : autoTwoRow
        ? 2
        : 1;

  const headerRowIndices =
    headerRowCount === 2 && headerRowIndex > 0
      ? [headerRowIndex - 1, headerRowIndex]
      : [headerRowIndex];
  const dataStartRowIndex = headerRowIndex + 1;

  const activeColIndices = collectActiveColumnIndices(expandedGrid, headerRowIndices, dataStartRowIndex);
  const duplicateLabelCounts = new Map<string, number>();

  const columns: DetectedHeaderColumn[] = activeColIndices.map((colIndex) => {
    const rawParts: string[] = [];
    for (const rIdx of headerRowIndices) {
      const cellVal = String(expandedGrid[rIdx]?.[colIndex] ?? '').trim();
      const norm = normalizeHeaderText(cellVal);
      if (!cellVal || !norm) continue;
      if (rawParts.length === 0 || normalizeHeaderText(rawParts[rawParts.length - 1]) !== norm) {
        rawParts.push(cellVal);
      }
    }

    const baseDisplay =
      rawParts.length > 0 ? rawParts.join(' > ') : `Column ${colIndex + 1}`;
    const leafHeader = rawParts.length > 0 ? rawParts[rawParts.length - 1] : baseDisplay;

    const seenCount = (duplicateLabelCounts.get(baseDisplay) ?? 0) + 1;
    duplicateLabelCounts.set(baseDisplay, seenCount);
    const displayLabel = seenCount > 1 ? `${baseDisplay} (${seenCount})` : baseDisplay;

    const sampleValues: string[] = [];
    for (let r = dataStartRowIndex; r < grid.length && sampleValues.length < 3; r++) {
      const v = String(grid[r]?.[colIndex] ?? '').trim();
      if (v !== '' && !sampleValues.includes(v)) {
        sampleValues.push(v);
      }
    }

    const isMergedHeader = headerRowIndices.some((rIdx) => mergedRowSet.has(rIdx));

    return {
      colIndex,
      rawParts,
      displayLabel,
      leafHeader,
      normalizedLabel: normalizeHeaderText(rawParts.join(' ')),
      normalizedLeaf: normalizeHeaderText(leafHeader),
      sampleValues,
      isMergedHeader,
    };
  });

  let totalDataRowsEstimate = 0;
  for (let r = dataStartRowIndex; r < grid.length; r++) {
    if (grid[r]?.some((c) => String(c ?? '').trim() !== '')) {
      totalDataRowsEstimate++;
    }
  }

  return {
    headerRowIndex,
    headerRowCount,
    dataStartRowIndex,
    columns,
    candidateRows,
    expandedGrid,
    totalDataRowsEstimate,
  };
}
