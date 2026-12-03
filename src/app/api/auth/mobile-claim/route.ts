import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { signSupabaseMobileClaim } from '@/lib/auth/mobileSupabaseClaim';
import { getHttpErrorStatus } from '@/lib/db';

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

    if (!actor.tenantId) {
      return NextResponse.json(
        { success: false, error: 'Missing tenant context on session.' },
        { status: 400 }
      );
    }

    const ttlSeconds = 60 * 60 * 24 * 7;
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
