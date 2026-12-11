import { NextResponse } from 'next/server';
import { getHttpErrorStatus, query } from '@/lib/db';
import { authenticateRequest } from '@/lib/mobile-api';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const ALLOWED_PLATFORMS = new Set(['ios', 'android', 'web', 'unknown']);

export async function POST(request: Request) {
  try {
    const ipAddress =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'mobile';

    const rl = await rateLimit({
      prefix: 'rl:mobile-crash',
      key: ipAddress,
      maxRequests: 15,
      windowSeconds: 60,
      failClosed: false,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many crash reports. Please retry shortly.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const mobileAuth = await authenticateRequest(request);
    if (!mobileAuth) {
      return NextResponse.json(
        { success: false, error: 'Authentication required to submit crash telemetry.' },
        { status: 401 }
      );
    }

    const rawLength = Number(request.headers.get('content-length') || 0);
    if (rawLength > 32_768) {
      return NextResponse.json(
        { success: false, error: 'Payload too large.' },
        { status: 413 }
      );
    }

    const body = await request.json().catch(() => null);
    const message = String(body?.message || '').trim().slice(0, 500);
    if (!message) {
      return NextResponse.json(
        { success: false, error: 'Crash message is required.' },
        { status: 400 }
      );
    }

    const stack = String(body?.stack || '').trim().slice(0, 2000);
    const screen = String(body?.screen || 'unknown').trim().slice(0, 120);
    const rawPlatform = String(body?.platform || 'unknown').trim().toLowerCase();
    const platform = ALLOWED_PLATFORMS.has(rawPlatform) ? rawPlatform : 'unknown';
    const appVersion = String(body?.appVersion || '1.0.0').trim().slice(0, 40);

    // Bind actor identity & tenant strictly from verified JWT claims (never body inputs)
    const verifiedUserId = String(mobileAuth.userId || 'unknown').slice(0, 120);
    const verifiedTenantId = String(mobileAuth.tenantId || screen || 'mobile').slice(0, 120);

    await query(
      `INSERT INTO audit_logs (
         actor_name, actor_email, action, entity, entity_id, details, ip_address, severity
       )
       VALUES ($1, $2, 'MOBILE_CRASH_REPORT', 'mobile_app', $3, $4, $5, 'ERROR');`,
      [
        `Mobile(${platform}/${appVersion}/${mobileAuth.role})`,
        verifiedUserId,
        verifiedTenantId,
        JSON.stringify({ screen, message, stack, tenantId: mobileAuth.tenantId }).slice(0, 3500),
        ipAddress,
      ]
    );

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'Failed to record mobile crash report.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
