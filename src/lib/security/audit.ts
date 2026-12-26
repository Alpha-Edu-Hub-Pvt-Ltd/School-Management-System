import { query } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';

export type CiaPillar = 'CONFIDENTIALITY' | 'INTEGRITY' | 'AVAILABILITY';
export type SecuritySeverity = 'info' | 'warning' | 'critical';

export interface SecurityEventInput {
  actorName: string;
  actorEmail: string;
  actorUserId?: string;
  actorRole?: string;
  action: string;
  entity: string;
  entityId?: string;
  details: string;
  severity?: SecuritySeverity;
  ipAddress?: string;
  ciaPillar?: CiaPillar;
  institutionId?: string;
  moduleKey?: string;
  metadata?: Record<string, unknown>;
}

const REDACTED_KEYS = /(password|secret|token|hash|otp|cookie|authorization|api_key|apikey)/i;

export function sanitizeAuditMetadata(input?: Record<string, unknown>): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.test(key)) {
      clean[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

/**
 * Standardized Security & CIA Triad Audit Logger.
 * Writes structured tenant-scoped records to audit_logs (migration 014 columns),
 * with automatic fallback to legacy columns if migration 014 is not yet applied.
 */
export async function logSecurityEvent(event: SecurityEventInput): Promise<void> {
  const {
    actorName,
    actorEmail,
    actorUserId = null,
    actorRole = null,
    action,
    entity,
    entityId = 'N/A',
    details,
    severity = 'info',
    ipAddress = '0.0.0.0',
    ciaPillar = 'INTEGRITY',
    institutionId,
    moduleKey = null,
    metadata,
  } = event;

  const validInstId = institutionId && isValidUUID(institutionId) ? institutionId : null;
  const safeMeta = sanitizeAuditMetadata(metadata);
  const enrichedDetails = `[CIA:${ciaPillar}] ${details}${validInstId ? ` [Tenant:${validInstId}]` : ''}`;

  try {
    await query(
      `
      INSERT INTO audit_logs (
        actor_name, actor_email, action, entity, entity_id,
        details, ip_address, severity,
        institution_id, actor_user_id, actor_role, module_key, metadata,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid, $10, $11, $12, $13::jsonb, NOW());
      `,
      [
        actorName,
        actorEmail,
        action,
        entity,
        entityId,
        enrichedDetails,
        ipAddress,
        severity,
        validInstId,
        actorUserId,
        actorRole,
        moduleKey,
        JSON.stringify(safeMeta),
      ]
    );
  } catch (err: any) {
    // Graceful fallback before migration 014 adds structured columns
    if (err?.code === '42703') {
      try {
        await query(
          `
          INSERT INTO audit_logs (
            actor_name, actor_email, action, entity, entity_id,
            details, ip_address, severity, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW());
          `,
          [actorName, actorEmail, action, entity, entityId, enrichedDetails, ipAddress, severity]
        );
        return;
      } catch (fallbackErr) {
        console.error('[Audit Logger Error] Fallback insert failed:', fallbackErr);
        return;
      }
    }
    // Preserve availability if DB is temporarily unreachable
    console.error('[Audit Logger Error] Failed to persist audit event:', err);
  }
}
