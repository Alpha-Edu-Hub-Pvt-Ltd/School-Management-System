import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { signSupabaseMobileClaim } from '@/lib/auth/mobileSupabaseClaim';
import { getHttpErrorStatus } from '@/lib/db';
import { extractClientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const claimRate = await rateLimit({
      prefix: 'rl:auth-mobile-claim',
      key: `${actor.userId}:${extractClientIp(request)}`,
      maxRequests: 30,
      windowSeconds: 300,
      failClosed: process.env.REDIS_FAIL_CLOSED === 'true',
    });
    if (!claimRate.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many token refresh requests. Please try again shortly.' },
        { status: 429, headers: { 'Retry-After': String(claimRate.retryAfterSeconds) } }
      );
    }

    if (!actor.tenantId) {
      return NextResponse.json(
        { success: false, error: 'Missing tenant context on session.' },
        { status: 400 }
      );
    }

    const configuredTtl = Number(process.env.MOBILE_SUPABASE_CLAIM_TTL_SECONDS || 15 * 60);
    const ttlSeconds = Math.min(3600, Math.max(300, Number.isFinite(configuredTtl) ? configuredTtl : 15 * 60));
    const supabaseClaimToken = await signSupabaseMobileClaim({
      userId: actor.userId,
      institutionId: actor.tenantId,
      role: actor.role.toUpperCase(),
      ttlSeconds,
    });

    return NextResponse.json({
      success: true,
      supabaseClaimToken,
      expiresInSeconds: ttlSeconds,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'Failed to issue Supabase claim token.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
