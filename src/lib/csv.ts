const FORMULA_PREFIX = /^[=+\-@\t\r]/;
const NEEDS_QUOTING = /[",\r\n]/;

/**
 * Formats a single cell according to RFC-4180 and neutralizes spreadsheet
 * formula injection for string values starting with `=`, `+`, `-`, `@`, `\t`, or `\r`.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';

  const raw = String(value);
  const safe = typeof value === 'string' && FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;

  if (NEEDS_QUOTING.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds a UTF-8 BOM-prefixed RFC-4180 CSV string for clean Excel import.
 */
export function buildCsv(
  headers: readonly string[],
  rows: readonly (readonly unknown[])[]
): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadCsv(
  filename: string,
  headers: readonly string[],
  rows: readonly (readonly unknown[])[]
): void {
  const csv = buildCsv(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
