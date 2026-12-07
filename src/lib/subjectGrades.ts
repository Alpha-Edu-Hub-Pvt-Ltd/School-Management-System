export const GRADE_NUMERAL_TO_ROMAN: Record<number, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
  6: 'VI',
  7: 'VII',
  8: 'VIII',
  9: 'IX',
  10: 'X',
  11: 'XI',
  12: 'XII',
};

export const ROMAN_TO_GRADE_NUMBER: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  XI: 11,
  XII: 12,
};

export const DEFAULT_ROMAN_GRADES = ['V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'] as const;

export const DEFAULT_CORE_SUBJECTS = [
  'Mathematics',
  'Science',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Hindi',
  'Social Science',
  'History',
  'Geography',
  'Computer Science',
  'Accountancy',
  'Business Studies',
  'Economics',
  'Physical Education',
] as const;

/**
 * Converts a grade string ("Class 6", "6", "6th", "VI") into its canonical Roman numeral ("VI").
 */
export function gradeToRoman(rawGrade?: string | number | null): string | null {
  if (rawGrade === null || rawGrade === undefined) return null;
  const cleaned = String(rawGrade).replace(/^Class\s*/i, '').trim().toUpperCase();
  if (!cleaned) return null;
  if (ROMAN_TO_GRADE_NUMBER[cleaned]) return cleaned;
  const numMatch = cleaned.match(/^(\d+)(?:ST|ND|RD|TH)?$/);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    return GRADE_NUMERAL_TO_ROMAN[n] || null;
  }
  return null;
}

/**
 * Parses a subject string like "Science VI" or "Computer Science XII" into base subject + Roman grade.
 * Never strips genuine subject words; only matches a standalone valid Roman numeral I..XII at the end.
 */
export function parseSubjectRoman(rawSubject: string): {
  baseSubject: string;
  romanGrade: string | null;
  gradeNumber: number | null;
} {
  const trimmed = String(rawSubject || '').trim();
  if (!trimmed) return { baseSubject: '', romanGrade: null, gradeNumber: null };

  const match = trimmed.match(/^(.+?)\s+(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)$/i);
  if (match) {
    const roman = match[2].toUpperCase();
    const num = ROMAN_TO_GRADE_NUMBER[roman] || null;
    if (num !== null) {
      return {
        baseSubject: match[1].trim(),
        romanGrade: roman,
        gradeNumber: num,
      };
    }
  }

  return {
    baseSubject: trimmed,
    romanGrade: null,
    gradeNumber: null,
  };
}

/**
 * Formats a subject with its Roman grade level (e.g., ("Science", "Class 6") -> "Science VI").
 * If the subject already ends with a Roman grade suffix, returns it normalized.
 */
export function formatSubjectWithRoman(subject: string, grade?: string | number | null): string {
  const parsed = parseSubjectRoman(subject);
  const roman = gradeToRoman(grade);
  if (!parsed.baseSubject) return '';
  if (parsed.romanGrade) return `${parsed.baseSubject} ${parsed.romanGrade}`;
  return roman ? `${parsed.baseSubject} ${roman}` : parsed.baseSubject;
}

/**
 * Derives sorted active Roman grade tokens from institutional classes (falling back to V..XII).
 */
export function extractActiveRomanGrades(classesList: Array<{ class_grade?: string | null }>): string[] {
  const nums = new Set<number>();
  (classesList || []).forEach((cls) => {
    const roman = gradeToRoman(cls.class_grade);
    if (roman && ROMAN_TO_GRADE_NUMBER[roman]) {
      nums.add(ROMAN_TO_GRADE_NUMBER[roman]);
    }
  });
  if (nums.size === 0) return [...DEFAULT_ROMAN_GRADES];
  return Array.from(nums)
    .sort((a, b) => a - b)
    .map((n) => GRADE_NUMERAL_TO_ROMAN[n]);
}
