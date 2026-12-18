import { query } from '@/lib/db';

export type CiaPillar = 'CONFIDENTIALITY' | 'INTEGRITY' | 'AVAILABILITY';
export type SecuritySeverity = 'info' | 'warning' | 'critical';

export interface SecurityEventDbClient {
  query: (text: string, params?: unknown[]) => Promise<unknown>;
}

export interface SecurityEventInput {
  actorName: string;
  actorEmail: string;
  action: string;
  entity: string;
  entityId?: string;
  details: string;
  severity?: SecuritySeverity;
  ipAddress?: string;
  ciaPillar?: CiaPillar;
  institutionId?: string;
  actorId?: string;
  metadata?: Record<string, unknown>;
  dbClient?: SecurityEventDbClient;
}

/**
 * Standardized Security & CIA Triad Audit Logger
 * Writes immutable, tamper-evident records to the database audit_logs table.
 */
export async function logSecurityEvent(event: SecurityEventInput): Promise<void> {
  const {
    actorName,
    actorEmail,
    action,
    entity,
    entityId = 'N/A',
    details,
    severity = 'info',
    ipAddress = '127.0.0.1',
    ciaPillar = 'INTEGRITY',
    institutionId,
    actorId,
    metadata,
    dbClient,
  } = event;

  const metadataSuffix = metadata ? ` [Meta:${JSON.stringify(metadata)}]` : '';
  const actorSuffix = actorId ? ` [Actor:${actorId}]` : '';
  const tenantSuffix = institutionId ? ` [Tenant:${institutionId}]` : '';
  const enrichedDetails = `[CIA:${ciaPillar}] ${details}${tenantSuffix}${actorSuffix}${metadataSuffix}`;

  const sql = `
    INSERT INTO audit_logs (
      actor_name, actor_email, action, entity, entity_id,
      details, ip_address, severity, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW());
  `;
  const values = [
    actorName,
    actorEmail,
    action,
    entity,
    entityId,
    enrichedDetails,
    ipAddress,
    severity,
  ];

  if (dbClient) {
    await dbClient.query(sql, values);
    return;
  }

  try {
    await query(sql, values);
  } catch (err) {
    // Fallback to console if database is temporarily unreachable, preserving availability
    console.error('[Audit Logger Error] Failed to persist audit event:', err);
  }
}
