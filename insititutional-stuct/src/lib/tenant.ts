import { query, DatabaseUnavailableError } from '@/lib/db';
import { SESSION_COOKIE_NAME, verifySessionToken } from './auth/session';
import { getCachedAsync, setCached } from '@/lib/cache';

export const TENANT_COOKIE_NAME = 'alpha_active_institution_id';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUUID(id: unknown): boolean {
  if (typeof id !== 'string') return false;
  return UUID_REGEX.test(id.trim());
}

export interface TenantContext {
  id: string;
  name: string;
  slug: string;
  domain?: string;
  status?: string;
}

const DEFAULT_FALLBACK_TENANT: TenantContext = {
  id: '',
  name: 'Educational Institution',
  slug: 'institution',
  domain: '',
  status: 'active',
};

/**
 * Universal helper to extract a specific cookie value from a raw Cookie header string.
 */
export function extractCookieValue(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(
    new RegExp('(?:^|; )' + name.replace(/([.$?*|{}()[\]\\/+^])/g, '\\$1') + '=([^;]*)')
  );
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Resolves the active institution/tenant with strict isolation.
 * Priority order:
 * 1. Request Header: 'x-institution-id'
 * 2. URL Query Param: 'institutionId' or 'institution_id'
 * 3. Cookie: 'alpha_active_institution_id'
 * 4. Session Token Cookie: 'alpha_session' -> session.institutionId
 * 5. Default Fallback: Earliest created institution in PostgreSQL
 */
export async function resolveTenant(
  request?: Request | null,
  overrideInstitutionId?: string | null
): Promise<TenantContext> {
  let targetId: string | null = overrideInstitutionId?.trim() || null;

  if (!targetId && request) {
    // 1. Request Header
    const headerInstId = request.headers.get('x-institution-id');
    if (headerInstId && headerInstId.trim()) {
      targetId = headerInstId.trim();
    }

    // 2. URL Query Param
    if (!targetId) {
      try {
        const url = new URL(request.url);
        const queryInstId = url.searchParams.get('institutionId') || url.searchParams.get('institution_id');
        if (queryInstId && queryInstId.trim()) {
          targetId = queryInstId.trim();
        }
      } catch (err) {
        // Ignore URL parsing errors
      }
    }

    // 3. Cookie: alpha_active_institution_id
    if (!targetId) {
      const cookieHeader = request.headers.get('cookie');
      const cookieInstId = extractCookieValue(cookieHeader, TENANT_COOKIE_NAME);
      if (cookieInstId && cookieInstId.trim()) {
        targetId = cookieInstId.trim();
      }

      // 4. Session Token Cookie: alpha_session
      if (!targetId) {
        const sessionToken = extractCookieValue(cookieHeader, SESSION_COOKIE_NAME);
        if (sessionToken) {
          const session = await verifySessionToken(sessionToken);
          if (session?.institutionId) {
            targetId = session.institutionId;
          }
        }
      }
    }
  }

  // Check cache first if targetId is known
  if (targetId) {
    targetId = targetId.trim();
    if (!isValidUUID(targetId)) {
      return DEFAULT_FALLBACK_TENANT;
    }

    const cacheKey = `tenant_ctx_${targetId}`;
    const cached = await getCachedAsync<TenantContext>(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      const rows = await query<TenantContext>(
        `SELECT id, name, slug, domain, status FROM institutions WHERE id = $1 LIMIT 1;`,
        [targetId]
      );
      if (rows && rows.length > 0) {
        setCached(cacheKey, rows[0], 300);
        return rows[0];
      }
    } catch (err) {
      console.error('[Tenant Resolution] Error verifying candidate tenant ID:', err);
      throw new DatabaseUnavailableError(
        'Database unavailable while verifying institutional tenant context.',
        err
      );
    }
  }

  // 5. Default Fallback: Return clean generic DEFAULT_FALLBACK_TENANT (no hardcoded/earliest DB tenant)
  return DEFAULT_FALLBACK_TENANT;
}
