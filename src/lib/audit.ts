import crypto from 'crypto';
import { after } from 'next/server';
import { query } from '@/lib/db';

interface AuditParams {
  institutionId?: string | null;
  actorName?: string;
  actorEmail?: string;
  action: string;
  entity: string;
  entityId?: string | null;
  details: string;
  severity?: 'info' | 'warning' | 'critical' | 'success';
  prefixInstitutionInDetails?: boolean;
}

/**
 * Schedules a non-blocking background write using Next.js `after()` (Vercel `waitUntil`)
 * when inside a request scope, falling back cleanly to fire-and-forget in unit tests/scripts.
 */
export function scheduleBackgroundWrite(task: () => Promise<void>): void {
  const safeRun = async () => {
    try {
      await task();
    } catch {
      // Non-blocking audit logging
    }
  };
  try {
    after(safeRun);
  } catch {
    void safeRun();
  }
}

/** Write a governance event to audit_logs after returning the HTTP response. */
export function logInstitutionAudit({
  institutionId,
  actorName = 'Institutional Admin',
  actorEmail = 'admin@campus.alphaeduhub.in',
  action,
  entity,
  entityId = null,
  details,
  severity = 'info',
  prefixInstitutionInDetails = true,
}: AuditParams): Promise<void> {
  const id = crypto.randomUUID();
  const scopedDetails =
    institutionId && prefixInstitutionInDetails ? `[${institutionId}] ${details}` : details;

  scheduleBackgroundWrite(async () => {
    await query(
      `INSERT INTO audit_logs (
         id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW());`,
      [
        id,
        actorName,
        actorEmail,
        action,
        entity,
        entityId ? String(entityId) : null,
        scopedDetails,
        severity,
      ]
    );
  });

  return Promise.resolve();
}
