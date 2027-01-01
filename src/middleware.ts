import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifySessionToken } from '@/lib/jwt';
import { getPortalHomePathForRole } from '@/lib/auth/portal-roles';
import type { JWTPayload } from '@/types';

const SESSION_COOKIE_NAME = 'session_token';

/**
 * Lightweight, zero-dependency route matcher for Edge runtime.
 */
function createRouteMatcher(patterns: string[]) {
  return (requestOrPath: NextRequest | string): boolean => {
    const pathname = typeof requestOrPath === 'string'
      ? requestOrPath
      : (requestOrPath?.nextUrl?.pathname || '');

    return patterns.some((pattern) => {
      const basePattern = pattern.replace(/\(\.\*\)$/, '').replace(/\*$/, '');
      if (pattern.includes('(.*)') || pattern.includes('*')) {
        return pathname === basePattern || pathname.startsWith(basePattern.endsWith('/') ? basePattern : basePattern + '/');
      }
      return pathname === pattern;
    });
  };
}

// Protected Route Matchers
const isPublicRoute = createRouteMatcher([
  '/',
  '/login(.*)',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/unauthorized',
  '/api/health(.*)',
]);

// Protected route matchers covering legacy/new Super Admin, Institution Admin, Faculty, and Student portals
const isSuperAdminRoute = createRouteMatcher(['/new-superadmin(.*)', '/super-admin(.*)']);
const isInstitutionRoute = createRouteMatcher(['/institution(.*)']);
const isFinanceRoute = createRouteMatcher(['/finance(.*)']);
const isAdmissionsRoute = createRouteMatcher(['/admissions(.*)']);
const isExamControllerRoute = createRouteMatcher(['/exam-controller(.*)']);
const isOperationsRoute = createRouteMatcher(['/operations(.*)']);
const isNewTeacherRoute = createRouteMatcher(['/new-teacher(.*)', '/teacher(.*)']);
const isRetiredStudentRoute = createRouteMatcher(['/new-student(.*)']);

function isAccountantInstitutionSubpath(pathname: string): boolean {
  return (
    pathname.startsWith('/institution/fees') ||
    pathname.startsWith('/institution/payroll') ||
    pathname.startsWith('/institution/billing') ||
    pathname.startsWith('/institution/grievances')
  );
}

function isFinanceInstitutionSubpath(pathname: string): boolean {
  return (
    isAccountantInstitutionSubpath(pathname) ||
    pathname === '/institution/students' ||
    /^\/institution\/students\/[^/]+$/.test(pathname)
  );
}

function isAdmissionsInstitutionSubpath(pathname: string): boolean {
  return (
    pathname.startsWith('/institution/students') ||
    pathname.startsWith('/institution/classes')
  );
}

function isExamControllerInstitutionSubpath(pathname: string): boolean {
  return (
    pathname.startsWith('/institution/examinations') ||
    pathname.startsWith('/institution/results') ||
    pathname.startsWith('/institution/duties') ||
    pathname.startsWith('/institution/grievances') ||
    pathname === '/institution/students' ||
    /^\/institution\/students\/[^/]+$/.test(pathname) ||
    pathname.startsWith('/institution/classes')
  );
}

function isOperationsInstitutionSubpath(pathname: string): boolean {
  return (
    pathname.startsWith('/institution/grievances') ||
    pathname.startsWith('/institution/notices')
  );
}

function isPublicInstitutionSubpath(pathname: string): boolean {
  // Payment link redirector used in institution onboarding emails redirects cleanly to /pay
  return pathname === '/institution/payment';
}

export async function middleware(request: NextRequest): Promise<NextResponse> {
  try {
    const { pathname } = request.nextUrl;
    const rawHost = request.headers.get('host') || 'localhost:3000';
    const cleanHost = rawHost.split(':')[0].trim().toLowerCase();
    const rawAppDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || 'schoolerp.in';
    const appDomain = rawAppDomain.split(':')[0].toLowerCase();

    // Guard against malformed Host headers or header injection
    const isValidHost = /^[a-z0-9.-]+$/.test(cleanHost);
    if (!isValidHost) {
      return new NextResponse('Bad Request: Invalid Host header format', { status: 400 });
    }

    const requestHeaders = new Headers(request.headers);

    // Security: Strip internal headers to prevent client-side spoofing
    requestHeaders.delete('x-user-id');
    requestHeaders.delete('x-user-role');
    requestHeaders.delete('x-user-email');
    requestHeaders.delete('x-user-tenant-id');
    requestHeaders.delete('x-tenant-id');
    requestHeaders.delete('x-tenant-slug');
    requestHeaders.delete('x-tenant-name');
    requestHeaders.delete('x-tenant-domain');
    requestHeaders.delete('x-is-superadmin-domain');

    // 1. Domain & Tenant derivation
    const isSuperAdminDomain =
      cleanHost === `app.${appDomain}` ||
      cleanHost === `admin.${appDomain}` ||
      cleanHost === 'localhost' ||
      cleanHost === '127.0.0.1';

    if (isSuperAdminDomain) {
      requestHeaders.set('x-is-superadmin-domain', 'true');
    }

    let slug: string | null = null;
    if (cleanHost.endsWith(`.${appDomain}`)) {
      const candidate = cleanHost.replace(`.${appDomain}`, '');
      if (/^[a-z0-9-]+$/.test(candidate) && candidate !== 'app' && candidate !== 'admin') {
        slug = candidate;
      }
    } else if (!isSuperAdminDomain) {
      requestHeaders.set('x-tenant-domain', cleanHost);
    }

    if (slug) {
      requestHeaders.set('x-tenant-slug', slug);
    }

    const isApiRoute = pathname.startsWith('/api/');

    // 2. Auth Session Resolution (Direct Session Token or Bearer Token)
    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7).trim() : null;
    const cookieSessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value || null;
    const sessionCookie = cookieSessionToken || bearerToken;
    // A bearer header does not convert a cookie-authenticated request into a
    // bearer-only request. This prevents an extra Authorization header from
    // bypassing CSRF checks when the browser also sends its session cookie.
    const isBearerOnlyRequest = !cookieSessionToken && Boolean(bearerToken);
    let session: JWTPayload | null = null;

    if (sessionCookie) {
      session = await verifySessionToken(sessionCookie);
      if (session) {
        requestHeaders.set('x-user-id', session.sub);
        requestHeaders.set('x-user-role', session.role);
        requestHeaders.set('x-user-email', session.email);
        if (session.tenantId) {
          requestHeaders.set('x-user-tenant-id', session.tenantId);
          requestHeaders.set('x-tenant-id', session.tenantId);
        }
      }
    }

    const isAuthenticated = Boolean(session);

    // Auto-redirect authenticated users visiting "/" (unless ?landing=1) or "/login"
    // straight to their role's dashboard without re-logging in.
    if (
      !isApiRoute &&
      isAuthenticated &&
      session &&
      request.method === 'GET' &&
      ((pathname === '/' && request.nextUrl.searchParams.get('landing') !== '1') ||
        (pathname === '/login' &&
          request.nextUrl.searchParams.get('studentApp') !== '1' &&
          request.nextUrl.searchParams.get('forceLogin') !== '1'))
    ) {
      const targetHome = getPortalHomePathForRole(session.role);
      if (targetHome && targetHome !== pathname) {
        return NextResponse.redirect(new URL(targetHome, request.url));
      }
    }

    // CSRF protection for cookie-authenticated mutating API requests
    const isMutatingMethod = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method.toUpperCase());
    if (isApiRoute && isMutatingMethod && !pathname.startsWith('/api/webhooks/') && !isBearerOnlyRequest) {
      const originHeader = request.headers.get('origin');
      const secFetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
      const hasSessionCookie = Boolean(
        request.cookies.get(SESSION_COOKIE_NAME)?.value ||
        request.cookies.get('alpha_session')?.value ||
        request.cookies.get('refresh_token')?.value
      );

      if (hasSessionCookie && secFetchSite === 'cross-site') {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Cross-site request blocked.' },
          { status: 403 }
        );
      }

      if (originHeader) {
        let originHost = '';
        try {
          originHost = new URL(originHeader).hostname.toLowerCase();
        } catch {
          return NextResponse.json(
            { success: false, error: 'Forbidden: Invalid Origin header.' },
            { status: 403 }
          );
        }
        const isAllowedOrigin =
          originHost === cleanHost ||
          originHost === appDomain ||
          originHost.endsWith(`.${appDomain}`) ||
          originHost === 'alphaeduhub.in' ||
          originHost.endsWith('.alphaeduhub.in');
        if (!isAllowedOrigin) {
          return NextResponse.json(
            { success: false, error: 'Forbidden: Cross-origin request blocked.' },
            { status: 403 }
          );
        }
      }
    }

    // Redirect retired web student dashboard routes straight to login mobile-app notice
    if (isRetiredStudentRoute(request)) {
      if (isApiRoute) {
        return NextResponse.json(
          { success: false, code: 'STUDENT_APP_ONLY', error: 'Please use the mobile app to access the student dashboard.' },
          { status: 403 }
        );
      }
      return NextResponse.redirect(new URL('/login?studentApp=1', request.url));
    }

    // 3. Route Access Guards
    const isProtected =
      isSuperAdminRoute(request) ||
      (isInstitutionRoute(request) && !isPublicInstitutionSubpath(pathname)) ||
      isFinanceRoute(request) ||
      isAdmissionsRoute(request) ||
      isExamControllerRoute(request) ||
      isOperationsRoute(request) ||
      isNewTeacherRoute(request);

    if (
      isProtected &&
      !isAuthenticated &&
      !isApiRoute &&
      process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true' &&
      request.cookies.get('refresh_token')?.value
    ) {
      const refreshUrl = new URL('/api/auth/refresh', request.url);
      refreshUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);
      return NextResponse.redirect(refreshUrl);
    }

    if (isProtected && !isAuthenticated) {
      if (isApiRoute) {
        return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required.' }, { status: 401 });
      }
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Role verification if session payload is available
    if (session) {
      if (isSuperAdminRoute(request) && session.role !== 'SUPER_ADMIN') {
        if (isApiRoute) return NextResponse.json({ success: false, error: 'Forbidden: Super Admin privileges required.' }, { status: 403 });
        return NextResponse.redirect(new URL('/unauthorized', request.url));
      }

      if (
        isInstitutionRoute(request) &&
        !isPublicInstitutionSubpath(pathname) &&
        !['ADMIN', 'SUPER_ADMIN'].includes(session.role) &&
        !(session.role === 'ACCOUNTANT' && isAccountantInstitutionSubpath(pathname)) &&
        !(session.role === 'FINANCE' && isFinanceInstitutionSubpath(pathname)) &&
        !(session.role === 'ADMISSIONS' && isAdmissionsInstitutionSubpath(pathname)) &&
        !(session.role === 'EXAM_CONTROLLER' && isExamControllerInstitutionSubpath(pathname)) &&
        !(session.role === 'OPERATIONS' && isOperationsInstitutionSubpath(pathname))
      ) {
        if (isApiRoute) return NextResponse.json({ success: false, error: 'Forbidden: Institution Admin privileges required.' }, { status: 403 });
        return NextResponse.redirect(new URL('/unauthorized', request.url));
      }

      if (isFinanceRoute(request) && !['FINANCE', 'ACCOUNTANT', 'ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
        if (isApiRoute) return NextResponse.json({ success: false, error: 'Forbidden: Finance role required.' }, { status: 403 });
        return NextResponse.redirect(new URL('/unauthorized', request.url));
      }

      if (isAdmissionsRoute(request) && !['ADMISSIONS', 'ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
        if (isApiRoute) return NextResponse.json({ success: false, error: 'Forbidden: Admissions role required.' }, { status: 403 });
        return NextResponse.redirect(new URL('/unauthorized', request.url));
      }

      if (isExamControllerRoute(request) && !['EXAM_CONTROLLER', 'ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
        if (isApiRoute) return NextResponse.json({ success: false, error: 'Forbidden: Exam Controller role required.' }, { status: 403 });
        return NextResponse.redirect(new URL('/unauthorized', request.url));
      }

      if (isOperationsRoute(request) && !['OPERATIONS', 'ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
        if (isApiRoute) return NextResponse.json({ success: false, error: 'Forbidden: Operations role required.' }, { status: 403 });
        return NextResponse.redirect(new URL('/unauthorized', request.url));
      }

      if (isNewTeacherRoute(request) && !['TEACHER', 'ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
        if (isApiRoute) return NextResponse.json({ success: false, error: 'Forbidden: Teacher privileges required.' }, { status: 403 });
        return NextResponse.redirect(new URL('/unauthorized', request.url));
      }
    }

    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  } catch (err) {
    // Authentication middleware must fail closed. Continuing the request here could
    // bypass route checks when token verification or security configuration fails.
    console.error('[MIDDLEWARE EXECUTION ERROR]:', err);
    if (request.nextUrl.pathname.startsWith('/api/')) {
      return NextResponse.json(
        { success: false, error: 'Security checks are temporarily unavailable.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return new NextResponse('Security checks are temporarily unavailable.', {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' },
    });
  }
}

export default middleware;

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
