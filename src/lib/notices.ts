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

export function getNoticeVisualStyle(notice: { category?: string | null; priority?: string | null }) {
  const cat = String(notice.category || '').trim().toLowerCase();
  const prio = String(notice.priority || '').trim().toLowerCase();

  if (cat.includes('urgent') || prio === 'urgent') {
    return {
      headingClass: 'text-rose-800',
      cardClass: 'border-rose-200/80 bg-rose-50/25 hover:border-rose-300',
      iconClass: 'text-rose-600',
      categoryBadgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (cat.includes('fee')) {
    return {
      headingClass: 'text-emerald-800',
      cardClass: 'border-emerald-200/80 bg-emerald-50/25 hover:border-emerald-300',
      iconClass: 'text-emerald-600',
      categoryBadgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (cat.includes('event') || cat.includes('activit')) {
    return {
      headingClass: 'text-violet-800',
      cardClass: 'border-violet-200/80 bg-violet-50/25 hover:border-violet-300',
      iconClass: 'text-violet-600',
      categoryBadgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    };
  }
  if (prio === 'important') {
    return {
      headingClass: 'text-amber-800',
      cardClass: 'border-amber-200/80 bg-amber-50/25 hover:border-amber-300',
      iconClass: 'text-amber-600',
      categoryBadgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    };
  }
  return {
    headingClass: 'text-[#1545b5]',
    cardClass: 'border-sky-200/80 bg-sky-50/25 hover:border-sky-300',
    iconClass: 'text-[#185adb]',
    categoryBadgeClass: 'bg-sky-50 text-[#185adb] border-sky-200',
  };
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
