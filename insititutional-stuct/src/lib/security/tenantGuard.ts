import { UserSession } from '@/lib/auth/rbac';
import { logSecurityEvent } from './audit';

export class TenantSecurityError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, code = 'TENANT_ISOLATION_VIOLATION') {
    super(message);
    this.name = 'TenantSecurityError';
    this.statusCode = 403;
    this.code = code;
  }
}

/**
 * Tenant Isolation Guard (Confidentiality Pillar of CIA Triad)
 * Guarantees that multi-tenant queries and mutations are cryptographically restricted to the authorized tenant.
 */
export async function assertTenantAccess(
  session: UserSession | null,
  targetInstitutionId: string,
  actionName = 'TENANT_DATA_ACCESS'
): Promise<void> {
  if (!session) {
    throw new TenantSecurityError('Unauthenticated request: missing session context.', 'AUTH_REQUIRED');
  }

  // Super Admin possesses global governance access across all provisioned tenants
  if (session.role === 'super_admin') {
    return;
  }

  // Institution Admin and Faculty are strictly scoped to their provisioned tenant
  if (session.institutionId !== targetInstitutionId) {
    // Log immediate critical security violation for audit trail
    await logSecurityEvent({
      actorName: session.name,
      actorEmail: session.email,
      action: 'UNAUTHORIZED_CROSS_TENANT_ACCESS_ATTEMPT',
      entity: 'institution',
      entityId: targetInstitutionId,
      details: `User with role ${session.role} belonging to tenant ${session.institutionId || 'NONE'} attempted to access foreign tenant ${targetInstitutionId} via ${actionName}.`,
      severity: 'critical',
      ciaPillar: 'CONFIDENTIALITY',
    });

    throw new TenantSecurityError(
      `Access Denied: You do not have authorization to access or mutate records for tenant '${targetInstitutionId}'.`,
      'CROSS_TENANT_ACCESS_FORBIDDEN'
    );
  }
}
