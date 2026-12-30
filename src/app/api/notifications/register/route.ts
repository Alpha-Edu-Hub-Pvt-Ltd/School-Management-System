import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';

function isValidExpoToken(token: string): boolean {
  return (
    token.startsWith('ExponentPushToken[') ||
    token.startsWith('ExpoPushToken[')
  );
}

function normalizePushRole(role?: string | null): string {
  const upper = String(role || 'STUDENT').trim().toUpperCase();
  if (upper === 'FACULTY' || upper === 'TEACHER') return 'TEACHER';
  if (upper === 'DRIVER' || upper === 'CONDUCTOR') return 'DRIVER';
  if (upper === 'ADMIN' || upper === 'INSTITUTION_ADMIN') return 'ADMIN';
  if (upper === 'PARENT') return 'PARENT';
  return 'STUDENT';
}

export async function GET(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const rows = await query<{
      exam_alerts: boolean;
      homework_alerts: boolean;
      circular_alerts: boolean;
    }>(
      `SELECT exam_alerts, homework_alerts, circular_alerts
       FROM user_push_tokens
       WHERE user_id = $1 AND institution_id = $2::uuid
       ORDER BY updated_at DESC
       LIMIT 1;`,
      [auth.userId, auth.tenantId]
    );

    return NextResponse.json({
      success: true,
      preferences: rows[0] ?? {
        exam_alerts: true,
        homework_alerts: true,
        circular_alerts: true,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'Failed to load notification preferences' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth || !auth.tenantId) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid request body' }, { status: 400 });
    }

    const expoPushToken = String(body.expo_push_token || '').trim();
    if (!expoPushToken || !isValidExpoToken(expoPushToken)) {
      return NextResponse.json(
        { success: false, error: 'A valid Expo push token is required' },
        { status: 400 }
      );
    }

    const platform = body.platform ? String(body.platform).slice(0, 32) : null;
    const examAlerts = typeof body.exam_alerts === 'boolean' ? body.exam_alerts : true;
    const homeworkAlerts = typeof body.homework_alerts === 'boolean' ? body.homework_alerts : true;
    const circularAlerts = typeof body.circular_alerts === 'boolean' ? body.circular_alerts : true;
    const normalizedRole = normalizePushRole(auth.role);

    // Ensure a physical device token is never bound to a previous user on a shared device
    await query(
      `DELETE FROM user_push_tokens WHERE expo_push_token = $1 AND user_id <> $2;`,
      [expoPushToken, auth.userId]
    ).catch(() => {});

    await query(
      `INSERT INTO user_push_tokens (
         institution_id, user_id, user_role, expo_push_token, platform,
         exam_alerts, homework_alerts, circular_alerts, updated_at
       )
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (user_id, expo_push_token)
       DO UPDATE SET
         institution_id = EXCLUDED.institution_id,
         user_role = EXCLUDED.user_role,
         platform = COALESCE(EXCLUDED.platform, user_push_tokens.platform),
         exam_alerts = COALESCE($6, user_push_tokens.exam_alerts),
         homework_alerts = COALESCE($7, user_push_tokens.homework_alerts),
         circular_alerts = COALESCE($8, user_push_tokens.circular_alerts),
         updated_at = NOW();`,
      [
        auth.tenantId,
        auth.userId,
        normalizedRole,
        expoPushToken,
        platform,
        examAlerts,
        homeworkAlerts,
        circularAlerts,
      ]
    );

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'Failed to register push token' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const rawToken =
      typeof body?.expo_push_token === 'string'
        ? body.expo_push_token
        : url.searchParams.get('expo_push_token') || '';
    const token = rawToken.trim();
    const allDevices =
      body?.all === true || url.searchParams.get('all') === 'true';
    if (token) {
      await query(
        `DELETE FROM user_push_tokens WHERE user_id = $1 AND expo_push_token = $2;`,
        [auth.userId, token]
      );
    } else if (allDevices) {
      await query(
        `DELETE FROM user_push_tokens WHERE user_id = $1;`,
        [auth.userId]
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'Failed to remove push token' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
