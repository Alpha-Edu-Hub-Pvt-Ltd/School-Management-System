import { NextResponse } from 'next/server';
import { getHttpErrorStatus, query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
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
    const platform = String(body?.platform || 'unknown').trim().slice(0, 40);
    const appVersion = String(body?.appVersion || '1.0.0').trim().slice(0, 40);
    const userId = String(body?.userId || 'anonymous').trim().slice(0, 120);
    const institutionId = String(body?.institutionId || '').trim().slice(0, 120);
    const ipAddress =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'mobile';

    await query(
      `INSERT INTO audit_logs (
         actor_name, actor_email, action, entity, entity_id, details, ip_address, severity
       )
       VALUES ($1, $2, 'MOBILE_CRASH_REPORT', 'mobile_app', $3, $4, $5, 'ERROR');`,
      [
        `Mobile(${platform}/${appVersion})`,
        userId,
        institutionId || screen,
        JSON.stringify({ screen, message, stack }).slice(0, 3500),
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
