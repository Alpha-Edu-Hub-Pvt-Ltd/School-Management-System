import { NextResponse } from 'next/server';
import { query, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { withCachedQuery } from '@/lib/cache';

export async function isInstitutionFeatureEnabled(
  institutionId: string | null | undefined,
  featureKey: string,
  defaultValue = true
): Promise<boolean> {
  if (!institutionId || !isValidUUID(institutionId)) return defaultValue;
  const { data: features } = await withCachedQuery<Record<string, unknown>>(
    `inst_features:${institutionId}`,
    30,
    async () => {
      const rows = await query<{ features: Record<string, unknown> | null }>(
        `SELECT features FROM public.institutions WHERE id = $1::uuid LIMIT 1;`,
        [institutionId]
      ).catch(fallbackOnOptionalError([]));
      const raw = rows[0]?.features;
      return raw && typeof raw === 'object' ? raw : {};
    }
  );

  if (Object.prototype.hasOwnProperty.call(features, featureKey)) {
    return Boolean(features[featureKey]);
  }
  return defaultValue;
}

export async function requireInstitutionFeature(
  institutionId: string | null | undefined,
  featureKey: string,
  featureLabel?: string
): Promise<NextResponse | null> {
  const enabled = await isInstitutionFeatureEnabled(institutionId, featureKey, true);
  if (!enabled) {
    return NextResponse.json(
      {
        success: false,
        code: 'FEATURE_DISABLED',
        error: `${featureLabel || 'This feature'} is disabled for your institution.`,
      },
      { status: 403 }
    );
  }
  return null;
}
