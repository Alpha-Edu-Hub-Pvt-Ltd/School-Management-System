import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { ResetPasswordSchema } from '@/lib/validations/auth';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { AuthService } from '@/services/auth.service';
import { resolveTenantByHostname } from '@/lib/tenant';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * POST /api/auth/reset-password
 * Verifies a 6-digit password reset OTP and updates the user's password hash.
 */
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

    const validation = ResetPasswordSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error:
            validation.error.issues[0]?.message ||
            'Please provide a valid email, 6-digit code, and strong password.',
        },
        { status: 400 }
      );
    }

    const ip = extractClientIp(request);
    const cleanEmail = validation.data.email.toLowerCase().trim();

    const rl = await rateLimit({
      prefix: 'rl:api-reset-pw',
      key: `${ip}:${cleanEmail}`,
      maxRequests: 10,
      windowSeconds: 600,
      failClosed: process.env.REDIS_FAIL_CLOSED === 'true',
    });

    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many reset attempts. Please wait ${rl.retryAfterSeconds} seconds.`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rl.retryAfterSeconds) },
        }
      );
    }

    const rawHost = request.headers.get('host') || '';
    let tenantId: string | null = request.headers.get('x-tenant-id');
    if (!tenantId && rawHost) {
      const ctx = await resolveTenantByHostname(rawHost);
      tenantId = ctx?.tenantId || null;
    }

    const res = await AuthService.verifyOtpAndResetPassword(
      cleanEmail,
      validation.data.otp,
      validation.data.newPassword,
      tenantId
    );

    return NextResponse.json(res, { status: res.success ? 200 : 400 });
  } catch (err) {
    console.error('[API_RESET_PASSWORD_ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Unable to reset password right now.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
