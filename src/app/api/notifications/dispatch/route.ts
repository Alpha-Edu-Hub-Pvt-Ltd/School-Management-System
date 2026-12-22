import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import {
  dispatchInstitutionalPush,
  PushCategory,
} from '@/lib/pushNotifications';
import { getHttpErrorStatus, query } from '@/lib/db';
import { publishBackgroundJob } from '@/lib/queue/qstash';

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

    const body = await request.json().catch(() => null);
    const targetUserIds: string[] = Array.isArray(body?.targetUserIds)
      ? Array.from(new Set(body.targetUserIds.map((id: unknown) => String(id || '').trim()).filter(Boolean)))
      : [];

    const isAdminOrFaculty =
      actor.isSuperAdmin || actor.isInstitutionAdmin || actor.role === 'faculty';
    const isDirectUserMessage =
      (actor.role === 'student' || actor.role === 'parent') &&
      targetUserIds.length > 0 &&
      targetUserIds.length <= 5;

    if (!isAdminOrFaculty && !isDirectUserMessage) {
      return NextResponse.json(
        { success: false, error: 'Forbidden' },
        { status: 403 }
      );
    }

    const requestedInstId = typeof body?.institutionId === 'string' ? body.institutionId.trim() : '';
    if (!actor.isSuperAdmin && requestedInstId && requestedInstId !== String(actor.tenantId || '')) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Cross-tenant notification dispatch denied.' },
        { status: 403 }
      );
    }

    const title = String(body?.title || '').trim();
    const messageBody = String(body?.body || '').trim();
    const category = ALLOWED_CATEGORIES.includes(body?.category)
      ? (body.category as PushCategory)
      : 'circular';
    const targetInstId = actor.isSuperAdmin
      ? String(requestedInstId || actor.tenantId || '')
      : String(actor.tenantId || '');

    if (!targetInstId || !title || !messageBody) {
      return NextResponse.json(
        { success: false, error: 'institutionId, title, and body are required.' },
        { status: 400 }
      );
    }

    // M4: Students and parents may only notify verified active staff/admins within their own institution.
    if (isDirectUserMessage && !isAdminOrFaculty) {
      const staffRows = await query<{ id: string }>(
        `SELECT id::text AS id FROM institutional_staff
         WHERE institution_id = $1 AND id::text = ANY($2::text[]) AND status = 'active';`,
        [targetInstId, targetUserIds]
      );
      if (staffRows.length !== targetUserIds.length) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Students and parents may only notify authorized school staff.' },
          { status: 403 }
        );
      }
    }

    const pushPayload = {
      institutionId: targetInstId,
      title,
      body: messageBody,
      category,
      targetRoles:
        isAdminOrFaculty && Array.isArray(body?.targetRoles)
          ? body.targetRoles
          : undefined,
      targetUserIds: targetUserIds.length > 0 ? targetUserIds : undefined,
      route: typeof body?.route === 'string' ? body.route : undefined,
      data: body?.data && typeof body.data === 'object' ? body.data : undefined,
    };

    // Offload school/role-wide broadcasts to Upstash QStash when configured;
    // keep 1-on-1 DMs (targetUserIds) synchronous for instant delivery.
    if (targetUserIds.length === 0) {
      const queued = await publishBackgroundJob({
        type: 'push_notification',
        data: pushPayload,
      });
      if (queued.queued) {
        return NextResponse.json({
          success: true,
          queued: true,
          messageId: queued.messageId,
          sent: 0,
          skipped: 0,
        });
      }
    }

    const result = await dispatchInstitutionalPush(pushPayload);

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
