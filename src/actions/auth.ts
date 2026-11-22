'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { AuthService } from '@/services/auth.service';
import {
  setSessionCookie,
  clearSessionCookie,
  getSessionFromCookies,
  getRoleDefaultPath,
  createSessionToken,
} from '@/lib/session';
import {
  LoginSchema,
  ForgotPasswordSchema,
  ResetPasswordSchema,
  ChangePasswordSchema,
  VerifyLoginOtpSchema,
  type LoginInput,
  type ForgotPasswordInput,
  type ResetPasswordInput,
  type ChangePasswordInput,
  type VerifyLoginOtpInput,
} from '@/lib/validations/auth';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import { resolveTenantByHostname } from '@/lib/tenant';
import type { AuthResult } from '@/types';

/**
 * Server Action for authenticating users.
 * Validates credentials against scoped tenant context and issues HTTP-only session cookie
 * or initiates 2FA OTP challenge for Staff/Admins.
 */
export async function loginAction(input: LoginInput): Promise<AuthResult> {
  // 1. Boundary Zod validation
  const validationResult = LoginSchema.safeParse(input);
  if (!validationResult.success) {
    const errorMsg = validationResult.error.errors.map((e) => e.message).join(', ');
    return {
      success: false,
      error: errorMsg || 'Invalid input credentials.',
    };
  }

  const credentials = validationResult.data;

  // 2. Resolve Tenant Context server-side from request headers or verified host
  const headerList = headers();
  const headerTenantId = headerList.get('x-tenant-id');
  const isSuperAdminDomain = headerList.get('x-is-superadmin-domain') === 'true';
  const ipAddress = headerList.get('x-forwarded-for')?.split(',')[0].trim() || headerList.get('x-real-ip') || undefined;
  const userAgent = headerList.get('user-agent') || undefined;

  const rawHost = headerList.get('host') || '';
  let resolvedTenantId = credentials.tenantId || headerTenantId || null;

  if (!resolvedTenantId && !isSuperAdminDomain && rawHost) {
    const tenantContext = await resolveTenantByHostname(rawHost);
    if (tenantContext) {
      resolvedTenantId = tenantContext.tenantId;
    }
  }

  // 4. Authenticate with AuthService
  const result = await AuthService.login(credentials, resolvedTenantId, { ipAddress, userAgent });

  if (!result.success) {
    return {
      success: false,
      error: result.error || 'Authentication failed.',
    };
  }

  // 5. If 2FA OTP is required (Teacher / Admin / SuperAdmin), return challenge info
  if (result.requiresOtp && result.challengeId) {
    return {
      success: true,
      requiresOtp: true,
      challengeId: result.challengeId,
      emailHint: result.emailHint,
      role: result.role,
    };
  }

  if (!result.token || !result.user) {
    return {
      success: false,
      error: 'Authentication failed to issue session.',
    };
  }

  // 6. Direct routine login for Students / Parents (7-day session)
  await setSessionCookie(result.token, result.maxAgeSeconds);

  const cleanEmail = credentials.email.toLowerCase().trim();
  const isNewSuperAdmin =
    cleanEmail === 'newsuperadmin@schoolerp.in' ||
    cleanEmail === 'vikas@alphaeduhub.com';
  const isClassicSuperAdmin =
    cleanEmail === 'superadmin@schoolerp.in';

  const isInstitutionalAdmin =
    cleanEmail === 'newadmin@schoolerp.in' ||
    cleanEmail === 'ananya@greenvalleyschool.edu.in' ||
    cleanEmail === 'ananya@apex-international-academy.edu.in' ||
    cleanEmail === 'admin@apex-international-academy.edu.in' ||
    (result.user.role === 'ADMIN' && result.user.tenantId !== '3c9a7747-cffd-40e1-be07-374b47817e5f');
  const isInstitutionalTeacher =
    cleanEmail === 'newteacher@schoolerp.in' ||
    cleanEmail.endsWith('@alphaeduhub.in') ||
    cleanEmail === 'manoj.tiwari@greenvalleyschool.edu.in' ||
    cleanEmail === 'manoj.tiwari@apex-international-academy.edu.in' ||
    (result.user.role === 'TEACHER' && result.user.tenantId !== '3c9a7747-cffd-40e1-be07-374b47817e5f');
  const isInstitutionalStudent =
    cleanEmail === 'newstudent@schoolerp.in' ||
    cleanEmail === 'student@greenvalleyschool.edu.in' ||
    cleanEmail === 'student@apex-international-academy.edu.in' ||
    (result.user.role === 'STUDENT' && result.user.tenantId !== '3c9a7747-cffd-40e1-be07-374b47817e5f');

  let redirectUrl = result.mustChangePassword ? '/change-password' : getRoleDefaultPath(result.user.role);
  if (isNewSuperAdmin) {
    redirectUrl = '/new-superadmin';
  } else if (isClassicSuperAdmin) {
    redirectUrl = '/superadmin';
  } else if (isInstitutionalAdmin) {
    redirectUrl = '/institution';
  } else if (isInstitutionalTeacher) {
    redirectUrl = '/new-teacher';
  } else if (isInstitutionalStudent) {
    redirectUrl = '/new-student';
  }

  try {
    const { cookies: getCookies } = await import('next/headers');
    const cookieStore = getCookies();

    if (isNewSuperAdmin) {
      const { createSessionToken: createInstitutionalToken, PRESET_USERS } = await import(
        '../../insititutional-stuct/src/lib/auth/session'
      );
      const instToken = await createInstitutionalToken(PRESET_USERS.super_admin);
      cookieStore.set('alpha_session', instToken, {
        path: '/',
        httpOnly: false,
        sameSite: 'lax',
        maxAge: result.maxAgeSeconds || 86400,
      });
      cookieStore.set('alpha_active_institution_id', '1d3f0120-3bc2-4e42-92a2-fa67f86ae760', {
        path: '/',
        httpOnly: false,
        sameSite: 'lax',
        maxAge: result.maxAgeSeconds || 86400,
      });
    } else if (isInstitutionalAdmin || isInstitutionalTeacher || isInstitutionalStudent) {
      cookieStore.set('alpha_active_institution_id', result.user.tenantId || '1d3f0120-3bc2-4e42-92a2-fa67f86ae760', {
        path: '/',
        httpOnly: false,
        sameSite: 'lax',
        maxAge: result.maxAgeSeconds || 86400,
      });

      const { createSessionToken: createInstitutionalToken, PRESET_USERS } = await import(
        '../../insititutional-stuct/src/lib/auth/session'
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
      cookieStore.set('alpha_session', instToken, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        maxAge: result.maxAgeSeconds || 86400,
      });
    } else if (isClassicSuperAdmin || result.user.tenantId === '3c9a7747-cffd-40e1-be07-374b47817e5f') {
      cookieStore.set('alpha_session', '', { path: '/', maxAge: 0 });
      cookieStore.set('alpha_active_institution_id', '', { path: '/', maxAge: 0 });
    }
  } catch (err) {
    console.error('[Institutional Session Error]:', err);
  }

  return {
    success: true,
    user: result.user,
    redirectUrl,
  };
}

/**
 * Server Action to verify 2FA OTP for Teacher, Admin, and SuperAdmin logins.
 * Issues role-tailored session cookie:
 * - Teacher: 24-hour session
 * - Admin / SuperAdmin: 4-hour session
 */
export async function verifyLoginOtpAction(input: VerifyLoginOtpInput): Promise<AuthResult> {
  const validation = VerifyLoginOtpSchema.safeParse(input);
  if (!validation.success) {
    return {
      success: false,
      error: validation.error.errors[0]?.message || 'Please provide a valid 6-digit OTP.',
    };
  }

  const headerList = headers();
  const ipAddress = headerList.get('x-forwarded-for')?.split(',')[0].trim() || headerList.get('x-real-ip') || undefined;
  const userAgent = headerList.get('user-agent') || undefined;


  const result = await AuthService.verifyLogin2FA(
    validation.data.challengeId,
    validation.data.otp,
    { ipAddress, userAgent }
  );

  if (!result.success || !result.token || !result.user) {
    return {
      success: false,
      error: result.error || 'Verification failed.',
    };
  }

  // Set HTTP-only secure cookie with role-tailored TTL
  await setSessionCookie(result.token, result.maxAgeSeconds);

  const redirectUrl = result.mustChangePassword ? '/change-password' : getRoleDefaultPath(result.user.role);

  return {
    success: true,
    user: result.user,
    redirectUrl,
  };
}

/**
 * Server Action to sign out current user by revoking all sessions, purging the session cookie and redirecting to /login.
 */
export async function logoutAction(): Promise<void> {
  // Fire background session revocation so Redis latency never blocks logout
  getSessionFromCookies()
    .then((session) => {
      if (session?.sub) {
        revokeAllUserSessions(session.sub).catch(() => {});
      }
    })
    .catch(() => {});

  await clearSessionCookie();
  redirect('/login');
}

/**
 * Server Action to retrieve the current active user session.
 */
export async function getCurrentUserAction() {
  return getSessionFromCookies();
}

/**
 * Server Action to request an OTP code for password reset via Resend.
 */
export async function forgotPasswordAction(
  input: ForgotPasswordInput
): Promise<{ success: boolean; message: string; cooldownSeconds?: number; error?: string }> {
  const validation = ForgotPasswordSchema.safeParse(input);
  if (!validation.success) {
    return {
      success: false,
      error: validation.error.errors[0]?.message || 'Please provide a valid email.',
      message: '',
    };
  }

  const headerList = headers();
  let tenantId = headerList.get('x-tenant-id');
  if (!tenantId) {
    const rawHost = headerList.get('host') || '';
    if (rawHost) {
      const ctx = await resolveTenantByHostname(rawHost);
      tenantId = ctx?.tenantId || null;
    }
  }

  return AuthService.requestPasswordResetOtp(validation.data.email, tenantId);
}

/**
 * Server Action to resend an OTP code for password reset with rate-limiting & cooldown enforcement.
 */
export async function resendPasswordResetOtpAction(
  input: ForgotPasswordInput
): Promise<{ success: boolean; message: string; cooldownSeconds?: number; error?: string }> {
  return forgotPasswordAction(input);
}

/**
 * Server Action to verify OTP code and update password.
 */
export async function verifyOtpAndResetAction(
  input: ResetPasswordInput
): Promise<{ success: boolean; message?: string; error?: string }> {
  const validation = ResetPasswordSchema.safeParse(input);
  if (!validation.success) {
    return {
      success: false,
      error: validation.error.errors[0]?.message || 'Invalid input verification values.',
    };
  }

  const headerList = headers();
  let tenantId = headerList.get('x-tenant-id');
  if (!tenantId) {
    const rawHost = headerList.get('host') || '';
    if (rawHost) {
      const ctx = await resolveTenantByHostname(rawHost);
      tenantId = ctx?.tenantId || null;
    }
  }

  return AuthService.verifyOtpAndResetPassword(
    validation.data.email,
    validation.data.otp,
    validation.data.newPassword,
    tenantId
  );
}

/**
 * Server Action for an authenticated user to change their password.
 */
export async function changePasswordAction(
  input: ChangePasswordInput
): Promise<{ success: boolean; message?: string; error?: string }> {
  const session = await getSessionFromCookies();
  if (!session) {
    return {
      success: false,
      error: 'You must be signed in to perform this action.',
    };
  }

  const validation = ChangePasswordSchema.safeParse(input);
  if (!validation.success) {
    return {
      success: false,
      error: validation.error.errors[0]?.message || 'Password validation failed.',
    };
  }

  const result = await AuthService.changePassword(
    session.sub,
    validation.data.currentPassword,
    validation.data.newPassword
  );

  if (result.success) {
    // Re-issue updated session token clearing mustChangePassword flag
    const updatedToken = await createSessionToken({
      sub: session.sub,
      tenantId: session.tenantId,
      role: session.role,
      email: session.email,
      firstName: session.firstName,
      lastName: session.lastName,
      mustChangePassword: false,
    });
    await setSessionCookie(updatedToken);
  }

  return result;
}
