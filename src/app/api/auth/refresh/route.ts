import { NextResponse } from 'next/server';
import { createSessionToken } from '@/lib/jwt';
import { canUseAccount } from '@/lib/auth/account-status';
import { getHttpErrorStatus } from '@/lib/db';
import { getSessionCookieOptions, SESSION_COOKIE_NAME, getSessionMaxAgeForRole } from '@/lib/session';
import { revokeAllRefreshTokensForUser, rotateRefreshToken } from '@/lib/auth/refresh-tokens';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

function clearSessionCookies(response: NextResponse): NextResponse {
  for (const name of [SESSION_COOKIE_NAME, 'refresh_token', 'alpha_session']) {
    response.cookies.set(name, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
      expires: new Date(0),
    });
  }
  return response;
}

export async function POST(request: Request) {
  if (process.env.AUTH_REFRESH_TOKENS_ENABLED !== 'true') {
    return NextResponse.json(
      { success: false, error: 'Session renewal is not enabled on this deployment.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const refreshToken = readCookie(request, 'refresh_token');
  if (!refreshToken) {
    return clearSessionCookies(
      NextResponse.json({ success: false, error: 'Session renewal required. Please sign in again.' }, {
        status: 401,
        headers: { 'Cache-Control': 'no-store' },
      })
    );
  }

  try {
    const userAgent = request.headers.get('user-agent') || undefined;
    const forwardedFor = request.headers.get('x-forwarded-for');
    const ipAddress = forwardedFor?.split(',')[0]?.trim() || undefined;
    const rotation = await rotateRefreshToken(refreshToken, { userAgent, ipAddress });

    if (!rotation.ok) {
      return clearSessionCookies(
        NextResponse.json({ success: false, error: 'Session expired or invalid. Please sign in again.' }, {
          status: 401,
          headers: { 'Cache-Control': 'no-store' },
        })
      );
    }

    const identity = rotation.identity;
    const accountIsUsable = await canUseAccount(identity.userId, identity.role, identity.tenantId);
    if (!accountIsUsable) {
      await revokeAllRefreshTokensForUser(identity.userId);
      return clearSessionCookies(
        NextResponse.json({ success: false, error: 'This account is no longer active. Please contact your institution.' }, {
          status: 401,
          headers: { 'Cache-Control': 'no-store' },
        })
      );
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

    const response = NextResponse.json({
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
    return clearSessionCookies(
      NextResponse.json(
        { success: false, error: 'Session renewal is temporarily unavailable. Please try again.' },
        { status: getHttpErrorStatus(error), headers: { 'Cache-Control': 'no-store' } }
      )
    );
  }
}
