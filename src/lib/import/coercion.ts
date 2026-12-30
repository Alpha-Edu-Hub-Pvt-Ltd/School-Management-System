const MONTH_ABBR: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function isValidCalendarYmd(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function toIsoDate(year: number, month: number, day: number): { isoDate: string | null; valid: boolean } {
  if (!isValidCalendarYmd(year, month, day)) {
    return { isoDate: null, valid: false };
  }
  return {
    isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    valid: true,
  };
}

/**
 * Normalizes ISO dates, DD/MM/YYYY, DD-MM-YYYY, month names, and numeric Excel serial dates
 * into strict PostgreSQL-safe `YYYY-MM-DD` strings.
 */
export function normalizeDateValue(raw: string): { isoDate: string | null; valid: boolean } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { isoDate: null, valid: true };

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:T.*)?$/.exec(trimmed);
  if (isoMatch) {
    return toIsoDate(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10), parseInt(isoMatch[3], 10));
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Indian K-12 default DMY; swaps gracefully if middle > 12)
  const dmyMatch = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(trimmed);
  if (dmyMatch) {
    const first = parseInt(dmyMatch[1], 10);
    const second = parseInt(dmyMatch[2], 10);
    let year = parseInt(dmyMatch[3], 10);
    if (dmyMatch[3].length === 2) {
      year += year >= 35 ? 1900 : 2000;
    }
    if (second > 12 && first <= 12) {
      return toIsoDate(year, first, second);
    }
    return toIsoDate(year, second, first);
  }

  // e.g. "14 Aug 2012" or "14-Aug-2012"
  const namedDmyMatch = /^(\d{1,2})[\s,-]+([a-zA-Z]{3,9})[\s,-]+(\d{2,4})$/.exec(trimmed);
  if (namedDmyMatch) {
    const day = parseInt(namedDmyMatch[1], 10);
    const month = MONTH_ABBR[namedDmyMatch[2].toLowerCase()];
    let year = parseInt(namedDmyMatch[3], 10);
    if (namedDmyMatch[3].length === 2) {
      year += year >= 35 ? 1900 : 2000;
    }
    if (month) return toIsoDate(year, month, day);
  }

  // Raw Excel date serial passed without date format metadata
  if (/^\d{4,6}(?:\.\d+)?$/.test(trimmed)) {
    const serial = Math.floor(Number(trimmed));
    if (serial >= 1 && serial <= 80000) {
      const epochMs =
        serial < 60
          ? Date.UTC(1899, 11, 31) + serial * 86400000
          : Date.UTC(1899, 11, 30) + serial * 86400000;
      const dt = new Date(epochMs);
      return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
  }

  return { isoDate: null, valid: false };
}

/**
 * Strips trailing Excel `.0` floats and scientific notation on large phone digits while
 * preserving `+` international prefixes.
 */
export function normalizePhoneValue(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  if (/^\d+\.0+$/.test(trimmed)) {
    return trimmed.replace(/\.0+$/, '');
  }

  if (/^[+-]?\d+(?:\.\d+)?e[+-]?\d+$/i.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num) && num > 0) {
      return Math.round(num).toString();
    }
  }

  return trimmed.replace(/\s+/g, ' ').trim();
}

export function isValidPhoneFormat(raw: string): boolean {
  const normalized = normalizePhoneValue(raw);
  if (!normalized || /[a-zA-Z]/.test(normalized)) return false;
  const digits = normalized.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function normalizeNumericValue(raw: string): { value: number | null; valid: boolean } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { value: null, valid: true };
  const cleaned = trimmed.replace(/[₹$,\s]/g, '').replace(/^(?:INR|Rs\.?)/i, '');
  if (!cleaned || !/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    return { value: null, valid: false };
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? { value: num, valid: true } : { value: null, valid: false };
}

export function normalizeEmailValue(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function normalizeGenderValue(raw: string): string | null {
  const v = String(raw || '').trim().toLowerCase();
  if (!v) return null;
  if (v === 'm' || v === 'male' || v === 'boy') return 'Male';
  if (v === 'f' || v === 'female' || v === 'girl') return 'Female';
  if (v === 'o' || v === 'other' || v === 'non-binary') return 'Other';
  return String(raw).trim();
}

/**
 * Splits combined class strings such as "Class 10 - A", "10-A", "Grade 5 (B)", "10 A",
 * or "Nursery - B" into normalized grade and section parts.
 */
export function splitCombinedClassAndSection(raw: string): { classGrade: string; section: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { classGrade: '', section: '' };

  // "Class 10 (A)" or "Grade 5(B)"
  const parenMatch = /^(.+?)\s*\(([A-Za-z0-9]{1,5})\)$/.exec(trimmed);
  if (parenMatch) {
    return { classGrade: parenMatch[1].trim(), section: parenMatch[2].trim().toUpperCase() };
  }

  // "Class 10 - A" or "10-A" or "Grade 10 / B" or "10:A"
  const sepMatch = /^(.+?)\s*[-/:]\s*([A-Za-z]{1,4}|Section\s+[A-Za-z0-9]{1,4})$/i.exec(trimmed);
  if (sepMatch) {
    const cleanSection = sepMatch[2].replace(/^section\s+/i, '').trim().toUpperCase();
    return { classGrade: sepMatch[1].trim(), section: cleanSection };
  }

  // Trailing single uppercase/short section token like "Class 10 A" or "10 A"
  const spaceMatch = /^(.+\d+|nursery|lkg|ukg|kg|prep|[ivx]+)\s+([A-Za-z]{1,2})$/i.exec(trimmed);
  if (spaceMatch) {
    return { classGrade: spaceMatch[1].trim(), section: spaceMatch[2].trim().toUpperCase() };
  }

  return { classGrade: trimmed, section: '' };
}
