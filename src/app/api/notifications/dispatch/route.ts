import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import {
  dispatchInstitutionalPush,
  PushCategory,
} from '@/lib/pushNotifications';
import { getHttpErrorStatus } from '@/lib/db';

export const dynamic = 'force-dynamic';

const ALLOWED_CATEGORIES: PushCategory[] = ['exam', 'homework', 'circular'];

export async function POST(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    if (
      !actor.isSuperAdmin &&
      !actor.isInstitutionAdmin &&
      actor.role !== 'faculty'
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const title = String(body?.title || '').trim();
    const messageBody = String(body?.body || '').trim();
    const category = ALLOWED_CATEGORIES.includes(body?.category)
      ? (body.category as PushCategory)
      : 'circular';
    const targetInstId = actor.isSuperAdmin
      ? String(body?.institutionId || actor.tenantId || '')
      : String(actor.tenantId || '');

    if (!targetInstId || !title || !messageBody) {
      return NextResponse.json(
        { success: false, error: 'institutionId, title, and body are required.' },
        { status: 400 }
      );
    }

    const result = await dispatchInstitutionalPush({
      institutionId: targetInstId,
      title,
      body: messageBody,
      category,
      targetRoles: Array.isArray(body?.targetRoles) ? body.targetRoles : undefined,
      targetUserIds: Array.isArray(body?.targetUserIds) ? body.targetUserIds : undefined,
      route: typeof body?.route === 'string' ? body.route : undefined,
      data: body?.data && typeof body.data === 'object' ? body.data : undefined,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'Failed to dispatch notifications.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
