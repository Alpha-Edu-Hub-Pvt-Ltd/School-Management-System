import { query } from '@/lib/db';
import { getCachedAsync, setCached } from '@/lib/cache';
import type { PricingPlan } from '@/components/landing/PricingSection';

export interface PublicPlatformStats {
  schools: number;
  students: number;
  attendance: number;
  uptime: string;
}

const DEFAULT_PUBLIC_STATS: PublicPlatformStats = {
  schools: 24,
  students: 1250,
  attendance: 45000,
  uptime: '99.9%',
};

function mapSubscriptionPlanRow(p: any): PricingPlan | null {
  const rawFeatures = p.features;
  const featureList: string[] = [];

  if (Array.isArray(rawFeatures)) {
    for (const item of rawFeatures) {
      if (typeof item === 'string' && item.trim()) {
        featureList.push(item.trim());
      }
    }
  } else if (rawFeatures && typeof rawFeatures === 'object') {
    const labelMap: Record<string, string> = {
      admission: 'Online Admission',
      attendance: 'Attendance Management',
      fees: 'Fee Management',
      exams: 'Examination Management',
      reports: 'Reports & Analytics',
      portals: 'Institution & Faculty Portals',
      notifications: 'Notifications & Alerts',
      timetable: 'Timetable Scheduling Engine',
      analytics: 'Advanced Dashboard & Analytics',
      pwa: 'Mobile App Support',
      customDomain: 'Custom Domain',
      whiteLabel: 'Your School Branding',
      prioritySupport: 'Priority Support',
    };
    for (const [k, enabled] of Object.entries(rawFeatures)) {
      if (enabled) featureList.push(labelMap[k] || k.replace(/([A-Z])/g, ' $1'));
    }
  }

  // Keep rich built-in marketing plan cards when DB plan rows don't store display feature checklists yet
  if (featureList.length === 0) return null;

  const nameLower = String(p.name || '').toLowerCase();
  const isWhiteLabel = nameLower.includes('white') || nameLower.includes('enterprise');
  const isPrime = nameLower.includes('prime') || nameLower.includes('professional');

  return {
    id: String(p.id),
    name: String(p.name || 'PLAN').toUpperCase(),
    serverTag: isWhiteLabel ? 'Your Dedicated Server' : 'Alpha Edu Hub Cloud Server',
    price: 'Coming Soon',
    billingPeriod: isWhiteLabel ? 'Ask for Quotation' : 'Announcing Soon',
    description:
      p.description ||
      (isPrime
        ? 'Complete School ERP with web portals, notifications, and advanced automation features.'
        : isWhiteLabel
        ? 'ERP deployed under your school’s brand name with complete ownership and customization.'
        : 'Perfect for schools looking for a reliable and affordable ERP solution.'),
    isPopular: isPrime,
    features: featureList,
    ctaLabel: isWhiteLabel ? 'Request a Quote' : 'Request Early Access',
    isCustomQuote: true,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(label)), ms)),
  ]);
}

export async function getPublicStats(): Promise<PublicPlatformStats> {
  const cacheKey = 'public_platform_stats_v1';
  const cached = await getCachedAsync<PublicPlatformStats>(cacheKey);
  if (cached) return cached;

  try {
    const [instRows, stuRows, attRows] = await withTimeout(
      Promise.all([
        query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM institutions WHERE LOWER(status) = 'active'`
        ),
        query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM institutional_students`),
        query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM institutional_attendance_records`
        ),
      ]),
      1500,
      'Public stats DB query timed out'
    );

    const result: PublicPlatformStats = {
      schools: Math.max(Number(instRows[0]?.cnt ?? 0), 0),
      students: Math.max(Number(stuRows[0]?.cnt ?? 0), 0),
      attendance: Math.max(Number(attRows[0]?.cnt ?? 0), 0),
      uptime: '99.9%',
    };
    setCached(cacheKey, result, 60);
    return result;
  } catch (err) {
    console.warn('[PUBLIC-STATS] Using fallback marketing metrics:', err instanceof Error ? err.message : err);
    return DEFAULT_PUBLIC_STATS;
  }
}

export async function getPublicPricingPlans(): Promise<PricingPlan[] | undefined> {
  const cacheKey = 'public_pricing_plans_v1';
  const cached = await getCachedAsync<PricingPlan[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  try {
    const rows = await withTimeout(
      query<any>(
        `SELECT id, name, description, features, monthly_price
         FROM subscription_plans
         WHERE is_active = true
         ORDER BY monthly_price ASC`
      ),
      1500,
      'Public pricing plans DB query timed out'
    );

    const mapped = rows.map(mapSubscriptionPlanRow).filter(Boolean) as PricingPlan[];
    if (mapped.length > 0) {
      setCached(cacheKey, mapped, 120);
      return mapped;
    }
    return undefined;
  } catch (err) {
    console.warn('[PUBLIC-PLANS] Using default marketing plans:', err instanceof Error ? err.message : err);
    return undefined;
  }
}

export async function getPublicStatsAndPlans(): Promise<{
  stats: PublicPlatformStats;
  customPlans: PricingPlan[] | undefined;
}> {
  const [stats, customPlans] = await Promise.all([getPublicStats(), getPublicPricingPlans()]);
  return { stats, customPlans };
}
