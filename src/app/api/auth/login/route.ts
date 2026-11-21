import { NextResponse } from 'next/server';
import { LoginSchema } from '@/lib/validations/auth';
import { getRoleDefaultPath, getSessionCookieOptions, SESSION_COOKIE_NAME } from '@/lib/session';
import { AuthService } from '@/services/auth.service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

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
    const ipAddress = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || undefined;
    const userAgent = request.headers.get('user-agent') || undefined;

    const result = await AuthService.login({ email, password }, tenantId || null, { ipAddress, userAgent });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Invalid email or password.' },
        { status: 401 }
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

    const cleanEmail = email.toLowerCase().trim();
    const isInstitutionalAdmin =
      cleanEmail === 'newadmin@schoolerp.in' ||
      cleanEmail === 'ananya@greenvalleyschool.edu.in' ||
      cleanEmail === 'ananya@apex-international-academy.edu.in' ||
      cleanEmail === 'admin@apex-international-academy.edu.in';
    const isInstitutionalTeacher =
      result.user.role === 'TEACHER' ||
      cleanEmail.endsWith('@alphaeduhub.in') ||
      cleanEmail === 'newteacher@schoolerp.in' ||
      cleanEmail === 'manoj.tiwari@greenvalleyschool.edu.in' ||
      cleanEmail === 'manoj.tiwari@apex-international-academy.edu.in';
    const isInstitutionalStudent =
      cleanEmail === 'newstudent@schoolerp.in' ||
      cleanEmail === 'student@greenvalleyschool.edu.in' ||
      cleanEmail === 'student@apex-international-academy.edu.in';

    let redirectUrl = result.mustChangePassword ? '/change-password' : getRoleDefaultPath(result.user.role);
    if (isInstitutionalAdmin) {
      redirectUrl = '/institution';
    } else if (isInstitutionalTeacher) {
      redirectUrl = '/new-teacher';
    } else if (isInstitutionalStudent) {
      redirectUrl = '/new-student';
    }

    const cookieOptions = getSessionCookieOptions(result.maxAgeSeconds);

    const response = NextResponse.json({
      success: true,
      user: result.user,
      redirectUrl,
    });

    response.cookies.set(SESSION_COOKIE_NAME, result.token, cookieOptions);

    // If logging into the new institutional structure, issue alpha_session and active institution cookies
    if (isInstitutionalAdmin || isInstitutionalTeacher || isInstitutionalStudent) {
      response.cookies.set('alpha_active_institution_id', '1d3f0120-3bc2-4e42-92a2-fa67f86ae760', {
        path: '/',
        httpOnly: false,
        sameSite: 'lax',
        maxAge: result.maxAgeSeconds || 86400,
      });

      try {
        const { createSessionToken: createInstitutionalToken, PRESET_USERS } = await import(
          '../../../../../insititutional-stuct/src/lib/auth/session'
        );
        let sessionPayload = PRESET_USERS.institution_admin;
        if (isInstitutionalTeacher) {
          sessionPayload = {
            userId: result.user.userId,
            name: `${result.user.firstName} ${result.user.lastName}`.trim() || 'Faculty Member',
            email: result.user.email,
            role: 'faculty',
            institutionId: result.user.tenantId || '1d3f0120-3bc2-4e42-92a2-fa67f86ae760',
            institutionName: 'Apex International Academy',
            issuedAt: Date.now(),
            expiresAt: Date.now() + 24 * 60 * 60 * 1000,
          };
        } else if (isInstitutionalStudent) {
          sessionPayload = {
            userId: 'a0000000-0000-0000-0000-000000000006',
            name: 'Aarav Mehta',
            email: cleanEmail,
            role: 'student' as any,
            institutionId: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760',
            institutionName: 'Apex International Academy',
            issuedAt: Date.now(),
            expiresAt: Date.now() + 24 * 60 * 60 * 1000,
          };
        }
        const instToken = await createInstitutionalToken(sessionPayload);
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
    const rawMsg = (err as any)?.message || String(err) || '';
    console.error('[LOGIN API ERROR]', rawMsg, err);

    let userFacingError = 'An unexpected authentication error occurred. Please try again.';
    if (
      rawMsg.includes("Can't reach database") ||
      rawMsg.includes('Prisma') ||
      rawMsg.includes('ECONNREFUSED')
    ) {
      userFacingError =
        'Database connection is unavailable. Please click one of the 1-Click Demo Logins below to explore the portal.';
    } else if (rawMsg) {
      userFacingError = rawMsg;
    }

    return NextResponse.json(
      {
        success: false,
        error: userFacingError,
      },
      { status: 500 }
    );
  }
}
