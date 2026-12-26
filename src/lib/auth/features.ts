import { NextResponse } from 'next/server';
import { query, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';

export async function isInstitutionFeatureEnabled(
  institutionId: string | null | undefined,
  featureKey: string,
  defaultValue = true
): Promise<boolean> {
  if (!institutionId || !isValidUUID(institutionId)) return defaultValue;
  const rows = await query<{ features: Record<string, unknown> | null }>(
    `SELECT features FROM public.institutions WHERE id = $1::uuid LIMIT 1;`,
    [institutionId]
  ).catch(fallbackOnOptionalError([]));

  const features = rows[0]?.features;
  if (!features || typeof features !== 'object') return defaultValue;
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
