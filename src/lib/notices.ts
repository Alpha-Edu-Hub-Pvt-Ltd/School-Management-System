export type NoticeAudienceChoice = 'students' | 'teachers' | 'all';

/**
 * Normalizes UI/API target audience values into canonical DB tokens:
 * - 'students': visible to Students only
 * - 'teachers': visible to Teachers / Faculty only
 * - 'all': visible to Both Students and Teachers
 */
export function normalizeNoticeAudience(raw: unknown): string {
  const val = String(raw ?? '').trim().toLowerCase();
  if (!val || val === 'all' || val === 'both' || val === 'students & teachers') {
    return 'all';
  }
  if (val === 'student' || val === 'students') {
    return 'students';
  }
  if (val === 'teacher' || val === 'teachers' || val === 'staff' || val === 'faculty') {
    return 'teachers';
  }
  return String(raw).trim();
}

export function normalizeOptionalBannerField(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getNoticeAudienceLabel(raw?: string | null): string {
  const normalized = normalizeNoticeAudience(raw);
  if (normalized === 'students') return 'Students Only';
  if (normalized === 'teachers') return 'Teachers Only';
  if (normalized === 'all') return 'Both (Students & Teachers)';
  return raw?.trim() || 'Both (Students & Teachers)';
}

export function resolveNoticePushTargets(
  rawAudience: unknown,
  isBanner: boolean
): { targetRoles: Array<'STUDENT' | 'TEACHER'>; route: string } {
  const normalized = normalizeNoticeAudience(rawAudience);
  if (normalized === 'teachers') {
    return {
      targetRoles: ['TEACHER'],
      route: isBanner ? '/(teacher)/(tabs)/home' : '/(teacher)/notices',
    };
  }
  if (normalized === 'students') {
    return {
      targetRoles: ['STUDENT'],
      route: isBanner ? '/(student)/(tabs)/home' : '/(student)/notices',
    };
  }
  return {
    targetRoles: ['STUDENT', 'TEACHER'],
    route: isBanner ? '/' : '/notices',
  };
}
