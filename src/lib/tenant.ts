import { DatabaseUnavailableError } from '@/lib/db';
import { SESSION_COOKIE_NAME as LEGACY_SESSION_COOKIE_NAME, verifySessionToken as verifyLegacySessionToken } from './auth/session';
import { verifySessionToken as verifyJwtSessionToken } from '@/lib/jwt';
import { getCachedAsync, setCached } from '@/lib/cache';
import { headers } from 'next/headers';
import { query, fallbackOnOptionalError } from '@/lib/db';
import { redis } from '@/lib/redis';
import type { TenantContext } from '@/types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUUID(id: unknown): boolean {
  if (typeof id !== 'string') return false;
  return UUID_REGEX.test(id.trim());
}

/**
 * Reads verified tenant context injected by Next.js middleware into request headers.
 * NEVER trusts client-supplied query/body parameters.
 */
export async function getTenantContext(): Promise<TenantContext | null> {
  const headerList = await headers();
  const tenantId = headerList.get('x-tenant-id');
  const slug = headerList.get('x-tenant-slug');
  const name = headerList.get('x-tenant-name') || '';
  const customDomain = headerList.get('x-tenant-domain');

  if (!tenantId || !slug) return null;

  return {
    tenantId,
    slug,
    name,
    customDomain,
  };
}

/**
 * Resolves tenant by hostname (Subdomain or Custom Domain).
 * Fast-path: Redis Cache (24-hour TTL).
 * Fallback: PostgreSQL database lookup.
 */
export async function resolveTenantByHostname(hostname: string): Promise<TenantContext | null> {
  const cleanHost = hostname.toLowerCase().split(':')[0]; // Remove port if present
  const cacheKey = `tenant:domain:${cleanHost}`;

  // 1. Check Redis Cache
  if (redis) {
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as TenantContext;
      }
    } catch {
      // Redis unavailable; fall through to DB lookup
    }
  }

  // If localhost or root domain in dev without tenant subdomain, return null cleanly
  if (cleanHost === 'localhost' || cleanHost === '127.0.0.1') {
    return null;
  }

  try {
    const rawAppDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || 'schoolerp.in';
    const appDomain = rawAppDomain.split(':')[0].toLowerCase();

    let slug: string | null = null;
    if (appDomain && cleanHost.endsWith(`.${appDomain}`)) {
      slug = cleanHost.replace(`.${appDomain}`, '');
    } else if (cleanHost.endsWith('.schoolerp.in')) {
      slug = cleanHost.replace('.schoolerp.in', '');
    } else if (cleanHost.endsWith('.alphaeduhub.in')) {
      slug = cleanHost.replace('.alphaeduhub.in', '');
    }

    const rows = await query<{ id: string; slug: string; name: string; domain: string | null }>(
      `SELECT id, slug, name, domain
       FROM institutions
       WHERE LOWER(status) = 'active'
         AND (LOWER(COALESCE(domain, '')) = $1 OR ($2 <> '' AND LOWER(slug) = $2))
       LIMIT 1;`,
      [cleanHost, slug || '']
    ).catch(fallbackOnOptionalError([]));

    const inst = rows[0];
    if (inst) {
      const context: TenantContext = {
        tenantId: inst.id,
        slug: inst.slug,
        name: inst.name,
        customDomain: inst.domain || undefined,
      };

      if (redis) {
        try {
          await redis.set(cacheKey, JSON.stringify(context), 'EX', 86400);
        } catch {}
      }
      return context;
    }
  } catch (err) {
    // Database offline or query failure - fail open/cleanly without crashing the request
    console.warn(`[TENANT-RESOLVER] Unable to resolve tenant for host "${cleanHost}" from database (DB offline or unreachable).`);
  }

  return null;
}


// Institutional Tenant Context & Cookie Utilities

export const TENANT_COOKIE_NAME = 'alpha_active_institution_id';

export interface InstitutionalTenantContext {
  id: string;
  name: string;
  slug: string;
  domain?: string;
  nickname?: string | null;
  status?: string;
}

const DEFAULT_FALLBACK_TENANT: InstitutionalTenantContext = {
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
): Promise<InstitutionalTenantContext> {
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

      // 4. Canonical JWT session. The client-visible tenant cookie above is
      // only a selection hint; the signed session remains the authority.
      if (!targetId) {
        const jwtToken = extractCookieValue(cookieHeader, 'session_token');
        if (jwtToken) {
          const session = await verifyJwtSessionToken(jwtToken);
          if (session?.tenantId) targetId = session.tenantId;
        }
      }

      // 5. Compatibility only: accept an unexpired legacy HMAC session while
      // old sessions naturally age out. New sign-ins never issue this format.
      if (!targetId) {
        const legacyToken = extractCookieValue(cookieHeader, LEGACY_SESSION_COOKIE_NAME);
        if (legacyToken) {
          const legacySession = await verifyLegacySessionToken(legacyToken);
          if (legacySession?.institutionId) targetId = legacySession.institutionId;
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
    const cached = await getCachedAsync<InstitutionalTenantContext>(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      const rows = await query<InstitutionalTenantContext>(
        `SELECT id, name, slug, nickname, domain, status FROM institutions WHERE id = $1 LIMIT 1;`,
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
