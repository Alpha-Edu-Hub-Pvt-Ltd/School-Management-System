'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { AuthService } from '@/services/auth.service';
import { rateLimit } from '@/lib/rate-limit';
import { isAuthorizedSuperAdminEmail } from '@/lib/auth/superadmin';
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
  const cleanEmail = credentials.email.toLowerCase().trim();

  // Enforce Google OAuth only for Super Admin — no password login allowed
  if (cleanEmail.includes('superadmin') || isAuthorizedSuperAdminEmail(cleanEmail)) {
    return {
      success: false,
      error: 'Super Admin password login is disabled. Please sign in using your authorized Google account via "Super admin?".',
    };
  }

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

  const isInstitutionalStudent =
    result.user.role === 'STUDENT' || result.user.role === 'PARENT';
  if (isInstitutionalStudent) {
    return {
      success: false,
      code: 'STUDENT_APP_ONLY',
      error:
        'The web student dashboard has been retired. Please use the Alpha Edu Hub mobile app to sign in and access your student dashboard.',
    };
  }

  await setSessionCookie(result.token, result.maxAgeSeconds);

  const isInstitutionalAdmin = result.user.role === 'ADMIN';
  const isInstitutionalTeacher =
    result.user.role === 'TEACHER' || cleanEmail.endsWith('@alphaeduhub.in');

  let redirectUrl = result.mustChangePassword ? '/change-password' : getRoleDefaultPath(result.user.role);
  if (isInstitutionalAdmin) {
    redirectUrl = '/institution';
  } else if (isInstitutionalTeacher) {
    redirectUrl = '/new-teacher';
  }

  try {
    const { cookies: getCookies } = await import('next/headers');
    const cookieStore = getCookies();

    if (isInstitutionalAdmin || isInstitutionalTeacher) {
      const activeInstId = result.user.tenantId || '';
      if (activeInstId) {
        cookieStore.set('alpha_active_institution_id', activeInstId, {
          path: '/',
          httpOnly: false,
          sameSite: 'lax',
          maxAge: result.maxAgeSeconds || 86400,
        });
      }

      const { createSessionToken: createInstitutionalToken } = await import(
        '../../insititutional-stuct/src/lib/auth/session'
      );
      let sessionPayload: any = {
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
      const instToken = await createInstitutionalToken(sessionPayload);
      cookieStore.set('alpha_session', instToken, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        maxAge: result.maxAgeSeconds || 86400,
      });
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
  const ip = headerList.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const ipRl = await rateLimit({
    prefix: 'rl:forgot-pw-ip',
    key: ip,
    maxRequests: 10,
    windowSeconds: 600,
    failClosed: false,
  });
  if (!ipRl.allowed) {
    return {
      success: false,
      error: `Too many password reset requests from this network. Please wait ${ipRl.retryAfterSeconds} seconds.`,
      cooldownSeconds: ipRl.retryAfterSeconds,
      message: '',
    };
  }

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
  const ip = headerList.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const ipRl = await rateLimit({
    prefix: 'rl:otp-verify-ip',
    key: `${ip}:${validation.data.email.toLowerCase().trim()}`,
    maxRequests: 10,
    windowSeconds: 600,
    failClosed: false,
  });
  if (!ipRl.allowed) {
    return {
      success: false,
      error: `Too many verification attempts. Please wait ${ipRl.retryAfterSeconds} seconds.`,
    };
  }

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
