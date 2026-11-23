import { NextResponse } from 'next/server';
import { clearSessionCookie, getSessionFromCookies } from '@/lib/session';
import { revokeAllUserSessions } from '@/lib/session-revocation';

export const dynamic = 'force-dynamic';

const COOKIES_TO_CLEAR = [
  'session_token',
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

export async function GET(request: Request) {
  // Fire background revocation if session exists
  getSessionFromCookies()
    .then((session) => {
      if (session?.sub) {
        revokeAllUserSessions(session.sub).catch(() => {});
      }
    })
    .catch(() => {});

  await clearSessionCookie();
  const url = new URL('/login', request.url);
  const response = NextResponse.redirect(url);
  expireAllAuthCookies(response);
  return response;
}

export async function POST() {
  getSessionFromCookies()
    .then((session) => {
      if (session?.sub) {
        revokeAllUserSessions(session.sub).catch(() => {});
      }
    })
    .catch(() => {});

  await clearSessionCookie();
  const response = NextResponse.json({ success: true });
  expireAllAuthCookies(response);
  return response;
}
