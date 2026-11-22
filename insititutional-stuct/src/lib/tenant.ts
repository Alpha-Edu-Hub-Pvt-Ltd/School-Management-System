import { query } from '@/lib/db';
import { SESSION_COOKIE_NAME, verifySessionToken } from './auth/session';
import { getCached, setCached } from '@/lib/cache';

export const TENANT_COOKIE_NAME = 'alpha_active_institution_id';

export interface TenantContext {
  id: string;
  name: string;
  slug: string;
  domain?: string;
  status?: string;
}

const DEFAULT_FALLBACK_TENANT: TenantContext = {
  id: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760',
  name: 'Apex International Academy',
  slug: 'apex-international-academy',
  domain: 'apex-international-academy.alphaeduhub.com',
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
export async function resolveTenant(request?: Request | null): Promise<TenantContext> {
  let targetId: string | null = null;

  if (request) {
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
    const cacheKey = `tenant_ctx_${targetId}`;
    const cached = getCached<TenantContext>(cacheKey);
    if (cached) {
      return cached;
    }

    if (targetId === DEFAULT_FALLBACK_TENANT.id) {
      setCached(cacheKey, DEFAULT_FALLBACK_TENANT, 300);
      return DEFAULT_FALLBACK_TENANT;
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
    }
  }

  // 5. Default Fallback: Earliest created institution in PostgreSQL (cached for 300s)
  const defaultCacheKey = 'tenant_ctx_default_institution';
  const cachedDefault = getCached<TenantContext>(defaultCacheKey);
  if (cachedDefault) {
    return cachedDefault;
  }

  try {
    const rows = await query<TenantContext>(
      `SELECT id, name, slug, domain, status FROM institutions ORDER BY created_at ASC LIMIT 1;`
    );
    if (rows && rows.length > 0) {
      setCached(defaultCacheKey, rows[0], 300);
      return rows[0];
    }
  } catch (err) {
    console.error('[Tenant Resolution] Error fetching fallback institution:', err);
  }

  return DEFAULT_FALLBACK_TENANT;
}
