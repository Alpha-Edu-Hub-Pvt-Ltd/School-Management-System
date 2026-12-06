import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { LoginSchema } from '@/lib/validations/auth';
import { getSessionCookieOptions, SESSION_COOKIE_NAME } from '@/lib/session';
import { isAuthorizedSuperAdminEmail } from '@/lib/auth/superadmin';
import { signSupabaseMobileClaim } from '@/lib/auth/mobileSupabaseClaim';
import { AuthService } from '@/services/auth.service';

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
        { success: false, error: validation.error.errors[0]?.message || 'Invalid credentials input.' },
        { status: 400 }
      );
    }

    const { email, password, tenantId } = validation.data;
    const cleanEmail = email.toLowerCase().trim();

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
    const isInstitutionalStudent =
      result.user.role === 'STUDENT' || result.user.role === 'PARENT';
    const clientPlatform = (request.headers.get('x-client-platform') || '').toLowerCase();
    const secFetchMode = (request.headers.get('sec-fetch-mode') || '').toLowerCase();
    const secFetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
    const originHeader = (request.headers.get('origin') || '').toLowerCase();
    const isExplicitWebLogin =
      clientPlatform === 'web' ||
      (clientPlatform !== 'mobile' &&
        (secFetchSite === 'same-origin' ||
          secFetchMode === 'cors' ||
          originHeader.includes('alphaeduhub.in')));

    if (isInstitutionalStudent && isExplicitWebLogin) {
      return NextResponse.json(
        {
          success: false,
          code: 'STUDENT_APP_ONLY',
          error:
            'The web student dashboard has been retired. Please use the Alpha Edu Hub mobile app to sign in and access your student dashboard.',
        },
        { status: 403 }
      );
    }

    // Teacher: role is TEACHER OR email ends with @alphaeduhub.in
    const isInstitutionalTeacher =
      result.user.role === 'TEACHER' || cleanEmail.endsWith('@alphaeduhub.in');

    let redirectUrl = result.mustChangePassword ? '/change-password' : '/login';
    if (isInstitutionalAdmin) {
      redirectUrl = '/institution';
    } else if (isInstitutionalTeacher) {
      redirectUrl = '/new-teacher';
    }

    const supabaseClaimToken = await signSupabaseMobileClaim({
      userId: result.user.userId,
      institutionId: result.user.tenantId,
      role: result.user.role,
    }).catch(() => null);

    const cookieOptions = getSessionCookieOptions(result.maxAgeSeconds);

    const response = NextResponse.json({
      success: true,
      token: result.token,
      supabaseClaimToken,
      user: result.user,
      redirectUrl,
    });

    response.cookies.set(SESSION_COOKIE_NAME, result.token, cookieOptions);

    // Issue institutional session cookies for Admin / Faculty flows
    if (isInstitutionalAdmin || isInstitutionalTeacher) {
      const activeInstId = result.user.tenantId || '';
      if (activeInstId) {
        response.cookies.set('alpha_active_institution_id', activeInstId, {
          path: '/',
          httpOnly: false,
          sameSite: 'lax',
          maxAge: result.maxAgeSeconds || 86400,
        });
      }

      try {
        const { createSessionToken: createInstitutionalToken } = await import('@/lib/auth/session');

        let sessionPayload: {
          userId: string;
          name: string;
          email: string;
          role: string;
          institutionId: string;
          institutionName: string;
          issuedAt: number;
          expiresAt: number;
        } = {
          userId: result.user.userId,
          name: `${result.user.firstName} ${result.user.lastName}`.trim() || 'Institution Admin',
          email: result.user.email,
          role: 'institution_admin',
          institutionId: activeInstId,
          institutionName: result.user.firstName || 'Institution',
          issuedAt: Date.now(),
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        };

        if (isInstitutionalTeacher) {
          sessionPayload = {
            ...sessionPayload,
            name: `${result.user.firstName} ${result.user.lastName}`.trim() || 'Faculty Member',
            role: 'faculty',
          };
        }

        const instToken = await createInstitutionalToken(sessionPayload as any);
        response.cookies.set('alpha_session', instToken, {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          maxAge: result.maxAgeSeconds || 86400,
        });
      } catch (e) {
        console.error('[Institutional Session Cookie Error]:', e);
      }
    }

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
