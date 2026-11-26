import { NextResponse } from 'next/server';
import { LoginSchema } from '@/lib/validations/auth';
import { getSessionCookieOptions, SESSION_COOKIE_NAME } from '@/lib/session';
import { AuthService } from '@/services/auth.service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Authorised super admin emails — Google OAuth only
const SUPER_ADMIN_EMAILS = new Set([
  'vikas@alphaeduhub.com',
  'anupamyadav6477@gmail.com',
  'viveksingaraddi@gmail.com',
  'sandeepsl0603@gmail.com',
  'saritamalasamudra@gmail.com',
  'chetankumarsounshi@gmail.com',
  'bilalhyder889@gmail.com',
  'alphaeduhub360@gmail.com',
]);

export async function POST(request: Request) {
  try {
    const body = await request.json();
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
    if (SUPER_ADMIN_EMAILS.has(cleanEmail) || cleanEmail.includes('superadmin')) {
      return NextResponse.json(
        {
          success: false,
          error: 'Super Admin password login is disabled. Please sign in using your authorized Google account via "Super admin?".',
        },
        { status: 403 }
      );
    }

    const ipAddress = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || undefined;
    const userAgent = request.headers.get('user-agent') || undefined;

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
    const isInstitutionalStudent = result.user.role === 'STUDENT';
    // Teacher: role is TEACHER OR email ends with @alphaeduhub.in (but not a student)
    const isInstitutionalTeacher =
      result.user.role === 'TEACHER' ||
      (cleanEmail.endsWith('@alphaeduhub.in') && !isInstitutionalStudent);

    let redirectUrl = result.mustChangePassword ? '/change-password' : '/login';
    if (isInstitutionalAdmin) {
      redirectUrl = '/institution';
    } else if (isInstitutionalStudent) {
      redirectUrl = '/new-student';
    } else if (isInstitutionalTeacher) {
      redirectUrl = '/new-teacher';
    }

    const cookieOptions = getSessionCookieOptions(result.maxAgeSeconds);

    const response = NextResponse.json({
      success: true,
      token: result.token,
      user: result.user,
      redirectUrl,
    });

    response.cookies.set(SESSION_COOKIE_NAME, result.token, cookieOptions);

    // Issue institutional session cookies for all institutional users
    if (isInstitutionalAdmin || isInstitutionalTeacher || isInstitutionalStudent) {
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
        const { createSessionToken: createInstitutionalToken } = await import(
          '../../../../../insititutional-stuct/src/lib/auth/session'
        );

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
        } else if (isInstitutionalStudent) {
          sessionPayload = {
            ...sessionPayload,
            role: 'student',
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
      { status: 500 }
    );
  }
}
