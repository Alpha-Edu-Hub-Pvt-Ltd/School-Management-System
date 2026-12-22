import { NextResponse } from 'next/server';
import { createSessionToken } from '@/lib/jwt';
import { authenticateRequest } from '@/lib/mobile-api';
import { getSessionFromCookies, setSessionCookie, getSessionCookieOptions } from '@/lib/session';
import { issueRefreshToken } from '@/lib/auth/refresh-tokens';
import { cookies } from 'next/headers';
import { ChangePasswordSchema } from '@/lib/validations/auth';
import { AuthService } from '@/services/auth.service';
import { extractClientIp, rateLimit } from '@/lib/rate-limit';
import type { RoleType } from '@/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const ipAddress = extractClientIp(request);
  const ipRate = await rateLimit({
    prefix: 'rl:auth-change-pw',
    key: ipAddress,
    maxRequests: 15,
    windowSeconds: 900,
    failClosed: process.env.REDIS_FAIL_CLOSED === 'true',
  });
  if (!ipRate.allowed) {
    return NextResponse.json(
      { success: false, error: `Too many password change attempts. Please wait ${ipRate.retryAfterSeconds}s.` },
      { status: 429, headers: { 'Retry-After': String(ipRate.retryAfterSeconds) } }
    );
  }
  const rawBody = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const normalizedBody = rawBody
    ? {
        currentPassword:
          typeof rawBody.currentPassword === 'string'
            ? rawBody.currentPassword
            : typeof rawBody.oldPassword === 'string'
              ? rawBody.oldPassword
              : '',
        newPassword: typeof rawBody.newPassword === 'string' ? rawBody.newPassword : '',
        confirmPassword:
          typeof rawBody.confirmPassword === 'string'
            ? rawBody.confirmPassword
            : typeof rawBody.newPassword === 'string'
              ? rawBody.newPassword
              : '',
      }
    : null;

  const validation = ChangePasswordSchema.safeParse(normalizedBody);
  if (!validation.success) {
    return NextResponse.json(
      { success: false, error: validation.error.issues[0].message },
      { status: 400 }
    );
  }

  const cookieSession = await getSessionFromCookies();
  const bearerSession = cookieSession ? null : await authenticateRequest(request);
  const userId = cookieSession?.sub || bearerSession?.userId;

  if (!userId) {
    return NextResponse.json(
      { success: false, error: 'You must be signed in to change your password.' },
      { status: 401 }
    );
  }

  const result = await AuthService.changePassword(
    userId,
    validation.data.currentPassword,
    validation.data.newPassword
  );

  if (!result.success) {
    return NextResponse.json(result, { status: 400 });
  }

  const rawRole = String(cookieSession?.role || bearerSession?.role || 'STUDENT').toUpperCase();
  const roleMap: Record<string, RoleType> = {
    SUPER_ADMIN: 'SUPER_ADMIN',
    ADMIN: 'ADMIN',
    INSTITUTION_ADMIN: 'ADMIN',
    ACCOUNTANT: 'ACCOUNTANT',
    TEACHER: 'TEACHER',
    FACULTY: 'TEACHER',
    STUDENT: 'STUDENT',
    PARENT: 'PARENT',
  };
  const role = roleMap[rawRole] || 'STUDENT';
  const rawTenantId = cookieSession?.tenantId ?? bearerSession?.tenantId ?? null;
  const tenantId = role === 'SUPER_ADMIN' ? null : rawTenantId;
  const email = cookieSession?.email || bearerSession?.email || '';
  const updatedToken = await createSessionToken({
    sub: userId,
    tenantId,
    role,
    email,
    firstName: cookieSession?.firstName || bearerSession?.firstName || '',
    lastName: cookieSession?.lastName || bearerSession?.lastName || '',
    mustChangePassword: false,
  });

  if (cookieSession) {
    await setSessionCookie(updatedToken);

    if (process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true') {
      const refresh = await issueRefreshToken({
        userId,
        tenantId,
        role,
        email,
        firstName: cookieSession.firstName || '',
        lastName: cookieSession.lastName || '',
        mustChangePassword: false,
      }, {
        userAgent: request.headers.get('user-agent') || undefined,
        ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined,
      });
      const cookieStore = await cookies();
      cookieStore.set('refresh_token', refresh.token, {
        ...getSessionCookieOptions(refresh.maxAgeSeconds),
        sameSite: 'lax',
      });
    }
  }

  // Cookie-authenticated browsers already received the replacement JWT in
  // an HttpOnly cookie; only bearer/mobile clients need the token in JSON.
  return NextResponse.json({
    ...result,
    ...(cookieSession ? {} : { token: updatedToken }),
  }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}
