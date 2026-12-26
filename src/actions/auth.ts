'use server';

import { redirect } from 'next/navigation';
import { cookies, headers } from 'next/headers';
import { AuthService } from '@/services/auth.service';
import { rateLimit } from '@/lib/rate-limit';
import { isAuthorizedSuperAdminEmail } from '@/lib/auth/superadmin';
import { isInstitutionFeatureEnabled } from '@/lib/auth/features';
import {
  getGoogleOAuthConfiguration,
  isTurnstileConfigured,
  type GoogleOAuthConfigStatus,
} from '@/lib/security/feature-gates';
import {
  setSessionCookie,
  clearSessionCookie,
  getSessionCookieOptions,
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
import { revokeRefreshTokenFamily } from '@/lib/auth/refresh-tokens';
import { issueRefreshToken } from '@/lib/auth/refresh-tokens';
import { resolveTenantByHostname } from '@/lib/tenant';
import type { AuthResult } from '@/types';

async function clearRefreshCookie() {
  (await cookies()).set('refresh_token', '', {
    ...getSessionCookieOptions(0),
    expires: new Date(0),
  });
}

/**
 * Server Action for authenticating users.
 * Validates credentials against scoped tenant context and issues HTTP-only session cookie
 * or initiates 2FA OTP challenge for Staff/Admins.
 */
export async function loginAction(input: LoginInput): Promise<AuthResult> {
  // 1. Boundary Zod validation
  const validationResult = LoginSchema.safeParse(input);
  if (!validationResult.success) {
    const errorMsg = validationResult.error.issues.map((e) => e.message).join(', ');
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
  const headerList = await headers();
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

  if (result.user.role === 'PARENT') {
    return {
      success: false,
      code: 'STUDENT_APP_ONLY',
      error:
        'The web parent dashboard has been retired. Please use the Alpha Edu Hub mobile app to sign in.',
    };
  }
  const isInstitutionalStudent = result.user.role === 'STUDENT';
  if (isInstitutionalStudent) {
    const studentWebEnabled = await isInstitutionFeatureEnabled(
      result.user.tenantId,
      'student_web_portal',
      false
    );
    if (!studentWebEnabled) {
      return {
        success: false,
        code: 'STUDENT_APP_ONLY',
        error:
          'The web student portal is not enabled for your institution. Please use the Alpha Edu Hub mobile app to sign in.',
      };
    }
  }

  await setSessionCookie(result.token, result.maxAgeSeconds);
  (await cookies()).set('alpha_session', '', {
    ...getSessionCookieOptions(0),
    expires: new Date(0),
  });

  if (process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true') {
    try {
      const refresh = await issueRefreshToken({
        userId: result.user.userId,
        tenantId: result.user.tenantId,
        role: result.user.role,
        email: result.user.email,
        firstName: result.user.firstName,
        lastName: result.user.lastName,
        mustChangePassword: result.mustChangePassword,
      }, { ipAddress, userAgent });
      (await cookies()).set('refresh_token', refresh.token, {
        ...getSessionCookieOptions(refresh.maxAgeSeconds),
        sameSite: 'lax',
      });
    } catch (error) {
      console.error('[SERVER ACTION REFRESH TOKEN ISSUE ERROR]', error);
      await clearSessionCookie();
      await clearRefreshCookie();
      return { success: false, error: 'Secure session storage is temporarily unavailable. Please try again.' };
    }
  }

  const isInstitutionalAdmin = result.user.role === 'ADMIN';
  const isInstitutionalTeacher =
    result.user.role === 'TEACHER' || cleanEmail.endsWith('@alphaeduhub.in');

  let redirectUrl = result.mustChangePassword ? '/change-password' : getRoleDefaultPath(result.user.role);
  if (!result.mustChangePassword && isInstitutionalAdmin) {
    redirectUrl = '/institution';
  } else if (!result.mustChangePassword && result.user.role === 'ACCOUNTANT') {
    redirectUrl = '/institution/fees';
  } else if (!result.mustChangePassword && isInstitutionalStudent) {
    redirectUrl = '/student';
  } else if (!result.mustChangePassword && isInstitutionalTeacher) {
    redirectUrl = '/new-teacher';
  }

  try {
    const cookieStore = await cookies();

    // New sign-ins use only the canonical HttpOnly session_token JWT.
    // Keep the non-authentication tenant hint for client-side tenant selection;
    // API authorization always derives tenant scope from the verified JWT.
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
    }

    // Expire the old HMAC credential on successful re-authentication.
    cookieStore.set('alpha_session', '', {
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 0,
      expires: new Date(0),
    });
  } catch (err) {
    console.error('[Institutional Session Cleanup Error]:', err);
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
      error: validation.error.issues[0]?.message || 'Please provide a valid 6-digit OTP.',
    };
  }

  const headerList = await headers();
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

  if (process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true') {
    try {
      const refresh = await issueRefreshToken({
        userId: result.user.userId,
        tenantId: result.user.tenantId,
        role: result.user.role,
        email: result.user.email,
        firstName: result.user.firstName,
        lastName: result.user.lastName,
        mustChangePassword: result.mustChangePassword,
      }, { ipAddress, userAgent });
      (await cookies()).set('refresh_token', refresh.token, {
        ...getSessionCookieOptions(refresh.maxAgeSeconds),
        sameSite: 'lax',
      });
    } catch (error) {
      console.error('[OTP REFRESH TOKEN ISSUE ERROR]', error);
      await clearSessionCookie();
      await clearRefreshCookie();
      return { success: false, error: 'Secure session storage is temporarily unavailable. Please try again.' };
    }
  }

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
  const cookieStore = await cookies();
  const session = await getSessionFromCookies();
  const refreshToken = cookieStore.get('refresh_token')?.value;
  if (session) {
    await revokeAllUserSessions(session.sub);
  } else if (refreshToken) {
    await revokeRefreshTokenFamily(refreshToken);
  }

  await clearSessionCookie();
  cookieStore.delete('alpha_session');
  cookieStore.delete('refresh_token');
  cookieStore.delete('alpha_workspace');
  redirect('/login');
}

/**
 * Returns non-secret client/server authentication configuration flags so the
 * login UI never displays mismatched or unsupported login methods.
 */
export async function getPublicAuthCapabilitiesAction(): Promise<{
  googleOAuth: GoogleOAuthConfigStatus;
  turnstileConfigured: boolean;
}> {
  return {
    googleOAuth: getGoogleOAuthConfiguration(),
    turnstileConfigured: isTurnstileConfigured(),
  };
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
      error: validation.error.issues[0]?.message || 'Please provide a valid email.',
      message: '',
    };
  }

  const headerList = await headers();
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
      error: validation.error.issues[0]?.message || 'Invalid input verification values.',
    };
  }

  const headerList = await headers();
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
      error: validation.error.issues[0]?.message || 'Password validation failed.',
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
    if (process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true') {
      const refresh = await issueRefreshToken({
        userId: session.sub,
        tenantId: session.tenantId,
        role: session.role,
        email: session.email,
        firstName: session.firstName,
        lastName: session.lastName,
        mustChangePassword: false,
      });
      (await cookies()).set('refresh_token', refresh.token, {
        ...getSessionCookieOptions(refresh.maxAgeSeconds),
        sameSite: 'lax',
      });
    }
  }

  return result;
}
