import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isRouteAuthorized, UserRole } from '@/lib/auth/rbac';
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
  createSessionToken,
  getDefaultSessionForPath,
} from '@/lib/auth/session';
import { checkRateLimit } from '@/lib/security/rateLimiter';

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Skip static assets, internal Next.js requests, favicon
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/static') ||
    pathname.includes('.') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  // 2. Rate Limiting Check (Availability Pillar of CIA Triad)
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  const isApi = pathname.startsWith('/api/');

  if (isApi) {
    // Stricter rate limits for AI generation and authorization changes
    const isSensitive = pathname.startsWith('/api/ai') || pathname.startsWith('/api/auth');
    const limit = isSensitive ? 30 : 180;
    const rateLimit = checkRateLimit(`${clientIp}:${pathname}`, limit);

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Rate limit exceeded under CIA Availability Policy. Please back off and retry.',
          code: 'RATE_LIMIT_TRIPPED',
          resetInSeconds: rateLimit.resetInSeconds,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateLimit.resetInSeconds),
            'X-RateLimit-Limit': String(rateLimit.limit),
            'X-RateLimit-Remaining': '0',
          },
        }
      );
    }
  }

  // 3. Session Extraction & Cryptographic Verification (Confidentiality & Integrity)
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  let session = await verifySessionToken(sessionCookie);

  let response: NextResponse;
  let shouldSetCookie = false;
  let newCookieValue = '';

  // If no session exists or was tampered with, initialize verified default role for current portal
  if (!session) {
    session = getDefaultSessionForPath(pathname);
    newCookieValue = await createSessionToken(session);
    shouldSetCookie = true;
  }

  // 4. Role-Based Access Control (RBAC) Route Boundary Enforcement
  const authCheck = isRouteAuthorized(session.role, pathname);

  if (!authCheck.authorized) {
    // Block unauthorized API calls with 403 Forbidden
    if (isApi) {
      return NextResponse.json(
        {
          success: false,
          error: `Access Denied: Role '${session.role}' lacks authorization for '${pathname}'.`,
          code: 'RBAC_ACCESS_DENIED',
          requiredRoles: authCheck.requiredRoles,
        },
        {
          status: 403,
          headers: {
            'X-CIA-Violation': 'ROLE_BOUNDARY_BREACH',
            'X-Active-Role': session.role,
          },
        }
      );
    }

    // Redirect UI users to their respective isolated role portal
    let targetRedirect = '/';
    if (session.role === 'faculty') {
      targetRedirect = '/teacher?unauthorized=1';
    } else if (session.role === 'institution_admin') {
      targetRedirect = '/institution?unauthorized=1';
    }

    const redirectUrl = new URL(targetRedirect, request.url);
    const redirectResponse = NextResponse.redirect(redirectUrl);
    redirectResponse.headers.set('X-Role-Isolation', 'ENFORCED');
    redirectResponse.headers.set('X-Active-Role', session.role);
    return redirectResponse;
  }

  // 5. Proceed with Request & Inject Security Headers
  response = NextResponse.next();

  if (shouldSetCookie && newCookieValue) {
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: newCookieValue,
      httpOnly: false, // Accessible by client context for role switcher UI
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 86400, // 24 hours
    });
  }

  // Standard CIA Triad Security Headers
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Role-Isolation', 'ACTIVE');
  response.headers.set('X-Active-Role', session.role);
  if (session.institutionId) {
    response.headers.set('X-Tenant-Id', session.institutionId);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
