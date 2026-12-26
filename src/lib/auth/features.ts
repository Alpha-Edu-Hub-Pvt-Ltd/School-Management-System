import { NextResponse } from 'next/server';
import { query, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { getDefaultModuleState, shouldFailClosed } from './module-registry';

export async function isInstitutionFeatureEnabled(
  institutionId: string | null | undefined,
  featureKey: string,
  defaultValue?: boolean
): Promise<boolean> {
  const effectiveDefault =
    defaultValue !== undefined ? defaultValue : getDefaultModuleState(featureKey);
  const failClosed = shouldFailClosed(featureKey);

  if (!institutionId || !isValidUUID(institutionId)) {
    return failClosed ? false : effectiveDefault;
  }

  try {
    const rows = await query<{ features: Record<string, unknown> | null }>(
      `SELECT features FROM public.institutions WHERE id = $1::uuid LIMIT 1;`,
      [institutionId]
    ).catch((err) => {
      if (failClosed) throw err;
      return fallbackOnOptionalError<{ features: Record<string, unknown> | null }[]>([])(err);
    });

    const features = rows[0]?.features;
    if (!features || typeof features !== 'object') {
      return failClosed ? false : effectiveDefault;
    }
    if (Object.prototype.hasOwnProperty.call(features, featureKey)) {
      const value = features[featureKey];
      return typeof value === 'boolean' ? value : false;
    }
    return failClosed ? false : effectiveDefault;
  } catch {
    return failClosed ? false : effectiveDefault;
  }
}

export async function requireInstitutionFeature(
  institutionId: string | null | undefined,
  featureKey: string,
  featureLabel?: string
): Promise<NextResponse | null> {
  const enabled = await isInstitutionFeatureEnabled(institutionId, featureKey);
  if (!enabled) {
    return NextResponse.json(
      {
        success: false,
        code: 'FEATURE_DISABLED',
        module: featureKey,
        error: `${featureLabel || 'This module'} is disabled for your institution.`,
      },
      { status: 403 }
    );
  }
  return null;
}
