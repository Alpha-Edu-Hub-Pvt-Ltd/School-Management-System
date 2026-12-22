import { NextResponse } from 'next/server';
import { createSessionToken } from '@/lib/jwt';
import { canUseAccount } from '@/lib/auth/account-status';
import { getHttpErrorStatus } from '@/lib/db';
import { getSessionCookieOptions, SESSION_COOKIE_NAME, getSessionMaxAgeForRole } from '@/lib/session';
import { revokeAllRefreshTokensForUser, rotateRefreshToken } from '@/lib/auth/refresh-tokens';
import { isAuthorizedSuperAdminEmail } from '@/lib/auth/superadmin';
import { extractClientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    try { return decodeURIComponent(value); } catch { return value; }
  }
  return null;
}

function clearSessionCookies(response: NextResponse): NextResponse {
  const clearOptions = {
    ...getSessionCookieOptions(0),
    expires: new Date(0),
  };
  for (const name of [SESSION_COOKIE_NAME, 'refresh_token', 'alpha_session']) {
    response.cookies.set(name, '', clearOptions);
  }
  return response;
}

function safeNextPath(request: Request): string {
  const url = new URL(request.url);
  const candidate = url.searchParams.get('next') || '/';
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) return '/';
  try {
    const target = new URL(candidate, url.origin);
    return target.origin === url.origin ? `${target.pathname}${target.search}${target.hash}` : '/';
  } catch {
    return '/';
  }
}

async function handleRefresh(request: Request, redirectTo?: string) {
  const redirectFailure = (message: string, status: number) => {
    if (redirectTo !== undefined) {
      const login = new URL('/login', request.url);
      login.searchParams.set('error', 'session_expired');
      login.searchParams.set('redirect', redirectTo);
      return clearSessionCookies(NextResponse.redirect(login, 303));
    }
    return clearSessionCookies(NextResponse.json(
      { success: false, error: message },
      { status, headers: { 'Cache-Control': 'no-store' } }
    ));
  };

  if (process.env.AUTH_REFRESH_TOKENS_ENABLED !== 'true') {
    return redirectFailure('Session renewal is not enabled on this deployment.', 503);
  }

  const refreshToken = readCookie(request, 'refresh_token');
  if (!refreshToken) {
    return redirectFailure('Session renewal required. Please sign in again.', 401);
  }

  const ipAddress = extractClientIp(request);
  const rl = await rateLimit({
    prefix: 'rl:auth-refresh',
    key: ipAddress,
    maxRequests: 30,
    windowSeconds: 300,
    failClosed: process.env.REDIS_FAIL_CLOSED === 'true',
  });
  if (!rl.allowed) {
    return redirectFailure('Too many session refresh attempts. Please sign in again.', 429);
  }

  try {
    const userAgent = request.headers.get('user-agent') || undefined;
    const rotation = await rotateRefreshToken(refreshToken, {
      userAgent,
      ipAddress: ipAddress === 'unknown-ip' ? undefined : ipAddress,
    });

    if (!rotation.ok) {
      return redirectFailure('Session expired or invalid. Please sign in again.', 401);
    }

    const identity = rotation.identity;
    const accountIsUsable = await canUseAccount(identity.userId, identity.role, identity.tenantId);
    const superAdminIsStillAuthorized =
      identity.role !== 'SUPER_ADMIN' || isAuthorizedSuperAdminEmail(identity.email);
    if (!accountIsUsable || !superAdminIsStillAuthorized) {
      await revokeAllRefreshTokensForUser(identity.userId);
      return redirectFailure('This account is no longer active or authorized.', 401);
    }

    const session = getSessionMaxAgeForRole(identity.role);
    const accessToken = await createSessionToken({
      sub: identity.userId,
      tenantId: identity.tenantId,
      role: identity.role,
      email: identity.email,
      firstName: identity.firstName,
      lastName: identity.lastName,
      mustChangePassword: identity.mustChangePassword === true,
    }, session.jwtExpiry);

    const response = redirectTo !== undefined
      ? NextResponse.redirect(new URL(redirectTo, request.url), 303)
      : NextResponse.json({
          success: true,
          authenticated: true,
          user: {
            userId: identity.userId,
            email: identity.email,
            role: identity.role,
            tenantId: identity.tenantId,
            firstName: identity.firstName,
            lastName: identity.lastName,
            mustChangePassword: identity.mustChangePassword === true,
          },
        }, { headers: { 'Cache-Control': 'no-store' } });

    response.cookies.set(SESSION_COOKIE_NAME, accessToken, getSessionCookieOptions(session.maxAgeSeconds));
    response.cookies.set('refresh_token', rotation.token, {
      ...getSessionCookieOptions(rotation.maxAgeSeconds),
      sameSite: 'lax',
    });
    return response;
  } catch (error) {
    console.error('[AUTH REFRESH ERROR]', error);
    return redirectFailure(
      'Session renewal is temporarily unavailable. Please try again.',
      getHttpErrorStatus(error)
    );
  }
}

export async function POST(request: Request) {
  return handleRefresh(request);
}

export async function GET(request: Request) {
  // This GET is only used for same-site top-level navigation when middleware
  // detects an expired access token. Reject cross-site navigation attempts.
  const site = (request.headers.get('sec-fetch-site') || '').toLowerCase();
  if (site === 'cross-site') {
    return NextResponse.json({ success: false, error: 'Cross-site refresh is not allowed.' }, {
      status: 403,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  const origin = request.headers.get('origin');
  if (origin) {
    try {
      const originHost = new URL(origin).hostname.toLowerCase();
      const requestHost = new URL(request.url).hostname.toLowerCase();
      const appDomain = (process.env.NEXT_PUBLIC_APP_DOMAIN || 'alphaeduhub.in').split(':')[0].toLowerCase();
      const allowed = originHost === requestHost ||
        originHost === appDomain ||
        originHost.endsWith(`.${appDomain}`);
      if (!allowed) {
        return NextResponse.json({ success: false, error: 'Cross-origin refresh is not allowed.' }, {
          status: 403,
          headers: { 'Cache-Control': 'no-store' },
        });
      }
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid origin.' }, { status: 403 });
    }
  }

  return handleRefresh(request, safeNextPath(request));
}
