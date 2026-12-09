import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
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

async function finishLogout(request: Request, response: NextResponse) {
  const actor = await authenticateRequest(request);
  if (actor) {
    try {
      await revokeAllUserSessions(actor.userId);
    } catch {
      response = NextResponse.json({ success: false, error: 'Session revocation is temporarily unavailable.' }, { status: 503 });
    }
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
