import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { LoginSchema } from '@/lib/validations/auth';
import { getSessionCookieOptions, SESSION_COOKIE_NAME } from '@/lib/session';
import { isAuthorizedSuperAdminEmail } from '@/lib/auth/superadmin';
import { signSupabaseMobileClaim } from '@/lib/auth/mobileSupabaseClaim';
import { AuthService } from '@/services/auth.service';
import { issueRefreshToken } from '@/lib/auth/refresh-tokens';
import { verifyTurnstileForRequest } from '@/lib/security/turnstile';
import { isInstitutionFeatureEnabled } from '@/lib/auth/features';
import { resolveEffectivePermissions } from '@/lib/auth/permissions';
import { resolvePostLoginRedirect } from '@/lib/auth/portals';
import { createSessionToken } from '@/lib/jwt';
import type { UserRole } from '@/lib/auth/rbac';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }
    const validation = LoginSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: validation.error.issues[0]?.message || 'Invalid credentials input.' },
        { status: 400 }
      );
    }

    const { email, password, tenantId, portal } = validation.data;
    const cleanEmail = email.toLowerCase().trim();

    const turnstile = await verifyTurnstileForRequest(
      request,
      body?.turnstileToken || body?.['cf-turnstile-response']
    );
    if (!turnstile.ok) {
      return NextResponse.json(
        { success: false, error: turnstile.error || 'Security verification failed.' },
        { status: 403 }
      );
    }

    // Enforce Google OAuth only for Super Admin — no password login allowed
    if (isAuthorizedSuperAdminEmail(cleanEmail) || cleanEmail.includes('superadmin')) {
      return NextResponse.json(
        {
          success: false,
          error: 'Super Admin password login is disabled. Please sign in using your authorized Google account via "Super admin?".',
        },
        { status: 403 }
      );
    }

    const ipAddress = extractClientIp(request);
    const userAgent = request.headers.get('user-agent') || undefined;

    const ipRateCheck = await rateLimit({
      prefix: 'rl:auth-login-ip',
      key: ipAddress,
      maxRequests: 25,
      windowSeconds: 300,
      failClosed: false,
    });
    if (!ipRateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many login attempts from this network. Please wait ${ipRateCheck.retryAfterSeconds} seconds before retrying.`,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(ipRateCheck.retryAfterSeconds),
            'X-RateLimit-Remaining': String(ipRateCheck.remaining),
          },
        }
      );
    }

    const result = await AuthService.login({ email, password }, tenantId || null, { ipAddress, userAgent });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Invalid email or password.' },
        { status: 401 }
      );
    }

    // Double-check: if the DB still returns SUPER_ADMIN role, block password login
    if ((result.user?.role as string) === 'SUPER_ADMIN') {
      return NextResponse.json(
        {
          success: false,
          error: 'Super Admin password login is disabled. Please sign in using your authorized Google account via "Super admin?".',
        },
        { status: 403 }
      );
    }

    if (result.requiresOtp && result.challengeId) {
      return NextResponse.json({
        success: true,
        requiresOtp: true,
        challengeId: result.challengeId,
        emailHint: result.emailHint,
        role: result.role,
      });
    }

    if (!result.token || !result.user) {
      return NextResponse.json(
        { success: false, error: 'Authentication failed to issue session.' },
        { status: 401 }
      );
    }

    // Determine redirect based on role (all institutional flows)
    const isInstitutionalAdmin = result.user.role === 'ADMIN';
    const clientPlatform = (request.headers.get('x-client-platform') || '').toLowerCase();
    const secFetchMode = (request.headers.get('sec-fetch-mode') || '').toLowerCase();
    const secFetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
    const originHeader = (request.headers.get('origin') || '').toLowerCase();
    const loginUserAgent = (request.headers.get('user-agent') || '').toLowerCase();
    const hasBrowserFetchMetadata = Boolean(secFetchSite) || Boolean(secFetchMode);
    const hasWebOrigin = Boolean(originHeader) && !originHeader.startsWith('exp://');
    const hasBrowserUserAgent =
      /mozilla\/|chrome\/|safari\/|firefox\/|edg\//.test(loginUserAgent) &&
      !/reactnative|expo/.test(loginUserAgent);
    // A client-supplied `x-client-platform: mobile` header must never override
    // browser Fetch Metadata, web Origin, or browser User-Agent signals.
    const isExplicitWebLogin =
      clientPlatform === 'web' ||
      hasBrowserFetchMetadata ||
      hasWebOrigin ||
      hasBrowserUserAgent;

    const isParentRole = result.user.role === 'PARENT';
    const isStudentRole = result.user.role === 'STUDENT';

    if (isExplicitWebLogin && isParentRole) {
      return NextResponse.json(
        {
          success: false,
          code: 'STUDENT_APP_ONLY',
          error:
            'The web parent dashboard has been retired. Please use the Alpha Edu Hub mobile app to sign in.',
        },
        { status: 403 }
      );
    }

    if (isExplicitWebLogin && isStudentRole) {
      const studentWebEnabled = await isInstitutionFeatureEnabled(
        result.user.tenantId,
        'student_web_portal',
        false
      );
      if (!studentWebEnabled) {
        return NextResponse.json(
          {
            success: false,
            code: 'STUDENT_APP_ONLY',
            error:
              'The web student portal is not enabled for your institution. Please use the Alpha Edu Hub mobile app to sign in.',
          },
          { status: 403 }
        );
      }
    }

    // Map JWT role to canonical UserRole for RBAC/portal resolution
    const jwtRoleToUserRole: Record<string, UserRole> = {
      SUPER_ADMIN: 'super_admin',
      ADMIN: 'institution_admin',
      ACCOUNTANT: 'accountant',
      TEACHER: 'faculty',
      STUDENT: 'student',
      PARENT: 'parent',
    };
    const mappedRole: UserRole =
      jwtRoleToUserRole[String(result.user.role).toUpperCase()] ||
      (cleanEmail.endsWith('@alphaeduhub.in') ? 'faculty' : 'student');

    let fallbackRedirectUrl = '/login';
    if (result.mustChangePassword) {
      fallbackRedirectUrl = '/change-password';
    } else if (isInstitutionalAdmin) {
      fallbackRedirectUrl = '/institution';
    } else if (result.user.role === 'ACCOUNTANT') {
      fallbackRedirectUrl = '/institution/fees';
    } else if (isStudentRole) {
      fallbackRedirectUrl = '/student';
    } else if (result.user.role === 'TEACHER' || cleanEmail.endsWith('@alphaeduhub.in')) {
      fallbackRedirectUrl = '/new-teacher';
    }

    let redirectUrl = fallbackRedirectUrl;
    let selectedWorkspaceKey: string | null = null;
    let portalDenied = false;
    let cookieSessionToken = result.token;

    if (!result.mustChangePassword && isExplicitWebLogin) {
      const resolvedCtx = await resolveEffectivePermissions({
        userId: result.user.userId,
        name: [result.user.firstName, result.user.lastName].filter(Boolean).join(' '),
        email: result.user.email || cleanEmail,
        role: mappedRole,
        isSuperAdmin: mappedRole === 'super_admin',
        isInstitutionAdmin: mappedRole === 'institution_admin',
        tenantId: result.user.tenantId || null,
      });
      const portalResolution = resolvePostLoginRedirect(
        portal,
        {
          role: mappedRole,
          roleSlugs: resolvedCtx.roleSlugs,
          erpPermissions: resolvedCtx.permissions,
          enabledModules: resolvedCtx.enabledModules,
        },
        fallbackRedirectUrl
      );
      redirectUrl = portalResolution.redirectUrl;
      selectedWorkspaceKey = portalResolution.workspaceKey;
      portalDenied = portalResolution.portalDenied;

      const wsKeys = resolvedCtx.workspaces
        .map((w) => w.key)
        .filter((k) => /^[a-z0-9_]{1,32}$/.test(k))
        .slice(0, 20);
      if (
        wsKeys.length > 0 &&
        (mappedRole === 'faculty' || mappedRole === 'accountant')
      ) {
        const expStr = result.maxAgeSeconds ? `${result.maxAgeSeconds}s` : '7d';
        cookieSessionToken = await createSessionToken(
          {
            sub: result.user.userId,
            tenantId: result.user.tenantId,
            role: result.user.role,
            email: result.user.email,
            firstName: result.user.firstName,
            lastName: result.user.lastName,
            mustChangePassword: false,
            erpWorkspaces: wsKeys,
          },
          expStr
        );
      }
    }

    // Browser sessions are authenticated by HttpOnly cookies. Do not expose
    // the bearer JWT or a mobile Supabase claim to JavaScript in web responses.
    const supabaseClaimToken = isExplicitWebLogin
      ? null
      : await signSupabaseMobileClaim({
          userId: result.user.userId,
          institutionId: result.user.tenantId,
          role: result.user.role,
        }).catch(() => null);

    const cookieOptions = getSessionCookieOptions(result.maxAgeSeconds);

    const response = NextResponse.json({
      success: true,
      ...(isExplicitWebLogin ? {} : { token: result.token, supabaseClaimToken }),
      ...(isExplicitWebLogin && portalDenied ? { portalDenied: true } : {}),
      user: result.user,
      redirectUrl,
    });

    response.cookies.set(SESSION_COOKIE_NAME, cookieSessionToken, cookieOptions);
    if (isExplicitWebLogin && selectedWorkspaceKey) {
      response.cookies.set('alpha_workspace', selectedWorkspaceKey, {
        ...getSessionCookieOptions(result.maxAgeSeconds),
      });
    }
    // Remove the legacy HMAC cookie on new sign-ins; legacy sessions remain
    // verifiable only for users who have not signed in again yet.
    response.cookies.set('alpha_session', '', {
      ...getSessionCookieOptions(0),
      expires: new Date(0),
    });

    // Enable refresh-cookie issuance only after the accompanying database
    // migration has been applied in the deployment environment.
    if (isExplicitWebLogin && process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true') {
      try {
        const refresh = await issueRefreshToken(
          {
            userId: result.user.userId,
            tenantId: result.user.tenantId,
            role: result.user.role,
            email: result.user.email,
            firstName: result.user.firstName,
            lastName: result.user.lastName,
            mustChangePassword: result.mustChangePassword,
          },
          { ipAddress, userAgent }
        );
        response.cookies.set('refresh_token', refresh.token, {
          ...getSessionCookieOptions(refresh.maxAgeSeconds),
          sameSite: 'lax',
        });
      } catch (refreshError) {
        console.error('[AUTH REFRESH TOKEN ISSUE ERROR]', refreshError);
        return NextResponse.json(
          { success: false, error: 'Secure session storage is temporarily unavailable. Please try again.' },
          { status: 503, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    // Existing alpha_session cookies remain temporarily verifiable by the
    // compatibility path until their existing expiry; new sessions use JWT only.
    return response;
  } catch (err: unknown) {
    const rawMsg = (err as Error)?.message || String(err) || '';
    console.error('[LOGIN API ERROR]', rawMsg, err);

    return NextResponse.json(
      { success: false, error: 'An unexpected authentication error occurred. Please try again.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
