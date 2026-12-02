import crypto from 'crypto';
import { query } from '@/lib/db';

interface AuditParams {
  institutionId?: string | null;
  actorName?: string;
  actorEmail?: string;
  action: string;
  entity: string;
  entityId?: string | null;
  details: string;
  severity?: 'info' | 'warning' | 'critical';
}

/** Write a governance event to audit_logs safely without failing caller mutations. */
export async function logInstitutionAudit({
  institutionId,
  actorName = 'Institutional Admin',
  actorEmail = 'admin@campus.alphaeduhub.in',
  action,
  entity,
  entityId = null,
  details,
  severity = 'info',
}: AuditParams): Promise<void> {
  try {
    const id = crypto.randomUUID();
    const scopedDetails = institutionId ? `[${institutionId}] ${details}` : details;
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
  } catch {
    // Non-blocking audit logging
  }
}
