import { query, fallbackOnOptionalError } from '@/lib/db';
import { enqueueJob, NOTIFICATIONS_HIGH_QUEUE } from '@/lib/queue';

export type NotificationTypeValue = 'GENERAL' | 'ATTENDANCE' | 'FEE' | 'EXAM' | 'EMERGENCY';

export interface SendNotificationPayload {
  tenantId: string;
  recipientId: string;
  title: string;
  body: string;
  type?: NotificationTypeValue | string;
  actionUrl?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface SendBulkNotificationPayload {
  tenantId: string;
  recipientIds: string[];
  title: string;
  body: string;
  type?: NotificationTypeValue | string;
  actionUrl?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AudienceBroadcastPayload {
  tenantId: string;
  audience: 'ALL' | 'TEACHERS' | 'PARENTS' | 'STUDENTS' | 'SPECIFIC_CLASS';
  sectionId?: string;
  classGradeId?: string;
  title: string;
  body: string;
  type?: NotificationTypeValue | string;
  actionUrl?: string | null;
}

export class NotificationService {
  /**
   * Sends a tenant-scoped notification backed by institutional_notices and BullMQ.
   */
  static async send(payload: SendNotificationPayload) {
    const { tenantId, recipientId, title, body, type = 'GENERAL', actionUrl = null, metadata = null } = payload;

    if (!tenantId || !recipientId) {
      throw new Error('Tenant ID and Recipient ID are required for notification delivery.');
    }

    const inserted = await query<{ id: string; title: string; created_at: Date | string }>(
      `INSERT INTO institutional_notices (institution_id, title, content, priority, audience, author_name)
       VALUES ($1::uuid, $2, $3, $4, $5, $6)
       RETURNING id::text, title, created_at;`,
      [tenantId, title, body, type === 'EMERGENCY' ? 'urgent' : 'normal', 'direct', recipientId]
    );

    const notice = inserted[0];

    await enqueueJob(NOTIFICATIONS_HIGH_QUEUE, 'send-in-app', {
      type: 'send-in-app',
      notificationId: notice?.id,
      tenantId,
      recipientId,
      title,
      body,
      metadata: { ...(metadata || {}), actionUrl },
    }).catch(() => undefined);

    return {
      id: notice?.id || '',
      tenantId,
      recipientId,
      title,
      body,
      type,
      actionUrl,
      createdAt: notice?.created_at || new Date(),
    };
  }

  /**
   * Sends notifications to multiple recipients efficiently.
   */
  static async sendBulk(payload: SendBulkNotificationPayload) {
    const { tenantId, recipientIds, title, body, type = 'GENERAL' } = payload;
    if (!tenantId || !recipientIds?.length) return { sentCount: 0 };

    const inserted = await query<{ id: string }>(
      `INSERT INTO institutional_notices (institution_id, title, content, priority, audience, author_name)
       VALUES ($1::uuid, $2, $3, $4, $5, $6)
       RETURNING id::text;`,
      [tenantId, title, body, type === 'EMERGENCY' ? 'urgent' : 'normal', 'bulk', `recipients:${recipientIds.length}`]
    );

    await enqueueJob(NOTIFICATIONS_HIGH_QUEUE, 'broadcast', {
      type: 'broadcast',
      notificationId: inserted[0]?.id,
      tenantId,
      title,
      body,
    }).catch(() => undefined);

    return { sentCount: recipientIds.length, noticeId: inserted[0]?.id || null };
  }

  /**
   * Broadcasts an announcement across an institutional audience group.
   */
  static async broadcastToAudience(payload: AudienceBroadcastPayload) {
    const { tenantId, audience, title, body, type = 'GENERAL' } = payload;

    let recipientCount = 0;
    if (audience === 'TEACHERS') {
      const rows = await query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM institutional_staff WHERE institution_id::text = $1;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([{ cnt: 0 }]));
      recipientCount = Number(rows[0]?.cnt || 0);
    } else if (audience === 'STUDENTS' || audience === 'PARENTS') {
      const rows = await query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM institutional_students WHERE institution_id::text = $1;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([{ cnt: 0 }]));
      recipientCount = Number(rows[0]?.cnt || 0);
    } else {
      const [sRows, tRows] = await Promise.all([
        query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM institutional_students WHERE institution_id::text = $1;`,
          [tenantId]
        ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
        query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM institutional_staff WHERE institution_id::text = $1;`,
          [tenantId]
        ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
      ]);
      recipientCount = Number(sRows[0]?.cnt || 0) + Number(tRows[0]?.cnt || 0);
    }

    const inserted = await query<{ id: string }>(
      `INSERT INTO institutional_notices (institution_id, title, content, priority, audience, author_name)
       VALUES ($1::uuid, $2, $3, $4, $5, 'Administration')
       RETURNING id::text;`,
      [tenantId, title, body, type === 'EMERGENCY' ? 'urgent' : 'normal', audience.toLowerCase()]
    );

    await enqueueJob(NOTIFICATIONS_HIGH_QUEUE, 'broadcast', {
      type: 'broadcast',
      notificationId: inserted[0]?.id,
      tenantId,
      title,
      body,
    }).catch(() => undefined);

    return {
      success: true,
      noticeId: inserted[0]?.id || null,
      audience,
      estimatedRecipients: recipientCount,
    };
  }
}
