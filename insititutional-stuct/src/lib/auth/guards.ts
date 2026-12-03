import { NextResponse } from 'next/server';
import { verifySessionToken as verifyRootJwtToken } from '@/lib/jwt';
import { verifySessionToken as verifyInstitutionalToken } from '@/lib/auth/session';

export interface VerifiedActor {
  userId: string;
  email: string;
  role: 'super_admin' | 'institution_admin' | 'faculty' | 'student' | 'parent';
  isSuperAdmin: boolean;
  isInstitutionAdmin: boolean;
  tenantId: string | null;
}

function getCookieFromRequest(request: Request, name: string): string | undefined {
  const nextCookies = (request as any).cookies;
  if (nextCookies && typeof nextCookies.get === 'function') {
    const val = nextCookies.get(name)?.value;
    if (val) return val;
  }

  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) return undefined;

  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const rawVal = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return undefined;
}

/**
 * Verifies the caller's signed session from `session_token` (or Bearer JWT)
 * or `alpha_session` without trusting spoofable client headers.
 */
export async function authenticateRequest(request: Request): Promise<VerifiedActor | null> {
  const authHeader = request.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const sessionJwt = getCookieFromRequest(request, 'session_token') || bearer;

  if (sessionJwt) {
    const payload = await verifyRootJwtToken(sessionJwt);
    if (payload) {
      const normalized = String(payload.role || '').toUpperCase();
      const mappedRole: VerifiedActor['role'] =
        normalized === 'SUPER_ADMIN'
          ? 'super_admin'
          : normalized === 'ADMIN'
          ? 'institution_admin'
          : normalized === 'TEACHER'
          ? 'faculty'
          : normalized === 'PARENT'
          ? 'parent'
          : 'student';

      return {
        userId: payload.sub,
        email: payload.email || '',
        role: mappedRole,
        isSuperAdmin: normalized === 'SUPER_ADMIN',
        isInstitutionAdmin: normalized === 'ADMIN',
        tenantId: payload.tenantId || null,
      };
    }
  }

  const alphaSessionCookie = getCookieFromRequest(request, 'alpha_session');
  if (alphaSessionCookie) {
    const instSession = await verifyInstitutionalToken(alphaSessionCookie);
    if (instSession) {
      return {
        userId: instSession.userId,
        email: instSession.email || '',
        role: instSession.role,
        isSuperAdmin: instSession.role === 'super_admin',
        isInstitutionAdmin: instSession.role === 'institution_admin',
        tenantId: instSession.institutionId || null,
      };
    }
  }

  return null;
}

export async function requireSuperAdmin(
  request: Request
): Promise<{ ok: true; actor: VerifiedActor } | { ok: false; response: NextResponse }> {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (!actor.isSuperAdmin) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
    };
  }
  return { ok: true, actor };
}

export async function requireSuperAdminOrInstitutionAdmin(
  request: Request,
  targetInstitutionId?: string
): Promise<{ ok: true; actor: VerifiedActor } | { ok: false; response: NextResponse }> {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (actor.isSuperAdmin) {
    return { ok: true, actor };
  }
  if (actor.isInstitutionAdmin && actor.tenantId) {
    if (!targetInstitutionId || actor.tenantId === targetInstitutionId) {
      return { ok: true, actor };
    }
  }
  return {
    ok: false,
    response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
  };
}
