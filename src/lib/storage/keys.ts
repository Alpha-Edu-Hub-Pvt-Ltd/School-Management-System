/** True when a stored value is an R2 object key (not a legacy URL or base64). */
export function isR2Key(value: string | null | undefined): boolean {
  return !!value && value.startsWith('institutions/');
}

/** True when a key belongs to the given tenant and has no path tricks. */
export function isTenantKey(key: string, tenantId: string): boolean {
  return (
    key.startsWith(`institutions/${tenantId}/`) &&
    !key.includes('..') &&
    !key.includes('//')
  );
}

/** True when a key belongs to the tenant and sits inside the given folder. */
export function isTenantFolderKey(key: string, tenantId: string, folder: string): boolean {
  return isTenantKey(key, tenantId) && key.startsWith(`institutions/${tenantId}/${folder}/`);
}

/**
 * Extracts and validates an object path inside the Supabase `study-materials` bucket
 * from either a legacy public/signed Supabase Storage URL or a `study-materials/<path>` ref.
 */
export function extractSupabaseStudyMaterialPath(rawRef: string | null | undefined): string | null {
  const trimmed = String(rawRef || '').trim();
  if (!trimmed) return null;

  let objectPath = '';
  if (trimmed.startsWith('study-materials/')) {
    objectPath = trimmed.slice('study-materials/'.length);
  } else {
    const match = /\/storage\/v1\/object\/(?:public|authenticated|sign)\/study-materials\/([^?#]+)/i.exec(trimmed);
    if (match?.[1]) {
      objectPath = match[1];
    }
  }

  objectPath = objectPath.replace(/^\/+/, '');
  if (!objectPath) return null;

  let decoded = objectPath;
  try {
    decoded = decodeURIComponent(objectPath);
  } catch {
    return null;
  }

  if (
    objectPath.includes('..') ||
    objectPath.includes('//') ||
    objectPath.includes('\\') ||
    decoded.includes('..') ||
    decoded.includes('//') ||
    decoded.includes('\\')
  ) {
    return null;
  }

  return decoded;
}

/**
 * Builds the exact canonical reference variants for a `study-materials` object path
 * to avoid ambiguous SQL `LIKE` suffix matching.
 */
export function buildCanonicalStudyMaterialRefs(objectPath: string, supabaseUrl?: string | null): string[] {
  const clean = objectPath.replace(/^\/+/, '');
  const refs = new Set<string>([clean, `study-materials/${clean}`]);
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (base) {
    refs.add(`${base}/storage/v1/object/public/study-materials/${clean}`);
    refs.add(`${base}/storage/v1/object/authenticated/study-materials/${clean}`);
    refs.add(`${base}/storage/v1/object/sign/study-materials/${clean}`);
  }
  return Array.from(refs);
}