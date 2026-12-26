import crypto from 'crypto';
import { query } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { sanitizeAuditMetadata } from '@/lib/security/audit';

interface AuditParams {
  institutionId?: string | null;
  actorName?: string;
  actorEmail?: string;
  actorUserId?: string | null;
  actorRole?: string | null;
  moduleKey?: string | null;
  metadata?: Record<string, unknown>;
  action: string;
  entity: string;
  entityId?: string | null;
  details: string;
  severity?: 'info' | 'warning' | 'critical';
}

/** Write a tenant-scoped governance event to audit_logs safely without failing caller mutations. */
export async function logInstitutionAudit({
  institutionId,
  actorName = 'System',
  actorEmail = 'system@alphaeduhub.in',
  actorUserId = null,
  actorRole = null,
  moduleKey = null,
  metadata,
  action,
  entity,
  entityId = null,
  details,
  severity = 'info',
}: AuditParams): Promise<void> {
  const id = crypto.randomUUID();
  const validInstId = institutionId && isValidUUID(institutionId) ? institutionId : null;
  const scopedDetails = validInstId ? `[${validInstId}] ${details}` : details;
  const safeMeta = sanitizeAuditMetadata(metadata);

  try {
    await query(
      `INSERT INTO audit_logs (
         id, actor_name, actor_email, action, entity, entity_id, details, severity,
         institution_id, actor_user_id, actor_role, module_key, metadata, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid, $10, $11, $12, $13::jsonb, NOW());`,
      [
        id,
        actorName,
        actorEmail,
        action,
        entity,
        entityId ? String(entityId) : null,
        scopedDetails,
        severity,
        validInstId,
        actorUserId,
        actorRole,
        moduleKey,
        JSON.stringify(safeMeta),
      ]
    );
  } catch (err: any) {
    if (err?.code === '42703') {
      try {
        await query(
          `INSERT INTO audit_logs (
             id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW());`,
          [id, actorName, actorEmail, action, entity, entityId ? String(entityId) : null, scopedDetails, severity]
        );
      } catch {
        // Non-blocking audit logging
      }
    }
  }
}
