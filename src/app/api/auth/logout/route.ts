import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import { revokeAllRefreshTokensForUser, revokeRefreshTokenFamily } from '@/lib/auth/refresh-tokens';

export const dynamic = 'force-dynamic';

const COOKIES_TO_CLEAR = [
  'session_token',
  'refresh_token',
  'aeh_session',
  'alpha_session',
  'alpha_active_institution_id',
  'auth_token',
  'sb-access-token',
  'sb-refresh-token',
];

function expireAllAuthCookies(response: NextResponse) {
  for (const name of COOKIES_TO_CLEAR) {
    response.cookies.set(name, '', {
      maxAge: 0,
      path: '/',
      expires: new Date(0),
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });
  }
}

function readRefreshCookie(request: Request): string | null {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== 'refresh_token') continue;
    const value = part.slice(separator + 1).trim();
    try { return decodeURIComponent(value); } catch { return value; }
  }
  return null;
}

async function finishLogout(request: Request, response: NextResponse) {
  const actor = await authenticateRequest(request);
  const refreshToken = readRefreshCookie(request);
  try {
    if (actor) {
      await revokeAllUserSessions(actor.userId);
      await revokeAllRefreshTokensForUser(actor.userId);
    } else if (refreshToken) {
      await revokeRefreshTokenFamily(refreshToken);
    }
  } catch {
    response = NextResponse.json(
      { success: false, error: 'Session revocation is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  expireAllAuthCookies(response);
  return response;
}

export async function GET(request: Request) {
  // Navigation may return to login. State-changing logout uses POST.
  return NextResponse.redirect(new URL('/login', request.url));
}

export async function POST(request: Request) {
  return finishLogout(request, NextResponse.json({ success: true }));
}
