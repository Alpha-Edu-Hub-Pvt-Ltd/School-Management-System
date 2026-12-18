import { NextResponse } from 'next/server';
import { getDbPool, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { invalidateTenantCache } from '@/lib/tenant-cache';
import { logSecurityEvent } from '@/lib/security/audit';
import { requireSuperAdminOrInstitutionAdmin } from '@/lib/auth/guards';
import { extractClientIp } from '@/lib/rate-limit';
import { isValidUUID } from '@/lib/tenant';
import {
  ArchiveRecordBodySchema,
  ArchiveRecordParamsSchema,
  matchesDeleteConfirmation,
} from '@/lib/validations/archive';

export type ArchiveEntityKind = 'student' | 'staff';

interface ArchivedRecordRow {
  id: string;
  full_name: string;
  code: string | null;
  class_grade?: string | null;
  section?: string | null;
  department?: string | null;
  designation?: string | null;
}

interface ArchiveEntityConfig {
  label: string;
  table: string;
  auditAction: string;
  notFoundMessage: string;
  errorMessage: string;
  archiveSql: string;
  countSql: string;
  buildMetadata: (row: ArchivedRecordRow) => Record<string, unknown>;
}

const ARCHIVE_ENTITY_CONFIG: Record<ArchiveEntityKind, ArchiveEntityConfig> = {
  student: {
    label: 'student',
    table: 'institutional_students',
    auditAction: 'student.archived',
    notFoundMessage: 'Student record not found',
    errorMessage: 'Could not delete student',
    archiveSql: `
      UPDATE institutional_students
      SET deleted_at = NOW(), updated_at = NOW()
      WHERE id = $1 AND institution_id = $2 AND deleted_at IS NULL
      RETURNING id, full_name, student_code AS code, class_grade, section;
    `,
    countSql: `
      UPDATE institutions
      SET student_count = (
        SELECT COUNT(*)::int
        FROM institutional_students
        WHERE institution_id = $1 AND deleted_at IS NULL
      )
      WHERE id = $1;
    `,
    buildMetadata: (row) => ({
      name: row.full_name,
      studentCode: row.code ?? null,
      classGrade: row.class_grade ?? null,
      section: row.section ?? null,
    }),
  },
  staff: {
    label: 'staff member',
    table: 'institutional_staff',
    auditAction: 'staff.archived',
    notFoundMessage: 'Staff member not found',
    errorMessage: 'Could not delete staff member',
    archiveSql: `
      UPDATE institutional_staff
      SET status = 'archived', updated_at = NOW()
      WHERE id = $1 AND institution_id = $2 AND LOWER(COALESCE(status, 'active')) <> 'archived'
      RETURNING id, full_name, staff_code AS code, department, designation;
    `,
    countSql: `
      UPDATE institutions
      SET staff_count = (
        SELECT COUNT(*)::int
        FROM institutional_staff
        WHERE institution_id = $1 AND LOWER(COALESCE(status, 'active')) <> 'archived'
      )
      WHERE id = $1;
    `,
    buildMetadata: (row) => ({
      name: row.full_name,
      staffCode: row.code ?? null,
      department: row.department ?? null,
      designation: row.designation ?? null,
    }),
  },
};

function hasCrossTenantOverride(request: Request, actorTenantId: string): boolean {
  const headerInst = request.headers.get('x-institution-id')?.trim();
  if (headerInst && headerInst !== actorTenantId) return true;
  try {
    const url = new URL(request.url);
    const queryInst = (url.searchParams.get('institutionId') || url.searchParams.get('institution_id'))?.trim();
    if (queryInst && queryInst !== actorTenantId) return true;
  } catch {
    // Ignore malformed URL edge cases in unit contexts
  }
  return false;
}

async function parseOptionalArchiveBody(
  request: Request
): Promise<{ ok: true; confirmName?: string } | { ok: false; response: NextResponse }> {
  const rawBody = await request.text();
  if (!rawBody || !rawBody.trim()) {
    return { ok: true };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Invalid JSON request body' }, { status: 400 }),
    };
  }

  const parsed = ArchiveRecordBodySchema.safeParse(parsedJson);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Invalid request body' },
        { status: 400 }
      ),
    };
  }

  return { ok: true, confirmName: parsed.data.confirmName };
}

/**
 * Shared transactional soft-archive handler for institutional students and staff.
 * Enforces ADMIN-only authorization, strict tenant isolation from session actor,
 * Zod boundary validation, atomic DB update + audit logging, and cache invalidation.
 */
export async function handleArchiveEntityRequest(
  request: Request,
  paramsPromise: Promise<{ id: string }>,
  kind: ArchiveEntityKind
): Promise<NextResponse> {
  const config = ARCHIVE_ENTITY_CONFIG[kind];

  try {
    const auth = await requireSuperAdminOrInstitutionAdmin(request);
    if (!auth.ok) return auth.response;

    if (auth.actor.role !== 'institution_admin' || !auth.actor.tenantId || !isValidUUID(auth.actor.tenantId)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const tenantId = auth.actor.tenantId;
    if (hasCrossTenantOverride(request, tenantId)) {
      return NextResponse.json({ success: false, error: 'Forbidden: Cross-tenant access denied' }, { status: 403 });
    }

    const rawParams = await paramsPromise;
    const parsedParams = ArchiveRecordParamsSchema.safeParse(rawParams);
    if (!parsedParams.success) {
      return NextResponse.json(
        { success: false, error: `Valid ${config.label} UUID is required` },
        { status: 400 }
      );
    }

    const bodyCheck = await parseOptionalArchiveBody(request);
    if (!bodyCheck.ok) return bodyCheck.response;

    const recordId = parsedParams.data.id;
    const pool = getDbPool();
    const client = await pool.connect();
    let archivedRow: ArchivedRecordRow | null = null;

    try {
      await client.query('BEGIN');

      const updateResult = (await client.query(config.archiveSql, [recordId, tenantId])) as {
        rows?: ArchivedRecordRow[];
      };
      const rows = Array.isArray(updateResult?.rows) ? updateResult.rows : [];
      if (rows.length === 0) {
        await client.query('ROLLBACK');
        return NextResponse.json({ success: false, error: config.notFoundMessage }, { status: 404 });
      }

      archivedRow = rows[0];

      if (
        bodyCheck.confirmName !== undefined &&
        !matchesDeleteConfirmation(bodyCheck.confirmName, archivedRow.full_name)
      ) {
        await client.query('ROLLBACK');
        return NextResponse.json(
          { success: false, error: 'Confirmation name does not match the record name' },
          { status: 400 }
        );
      }

      await client.query(config.countSql, [tenantId]);

      const metadata = config.buildMetadata(archivedRow);
      await logSecurityEvent({
        actorId: auth.actor.userId,
        actorName: auth.actor.name || 'Institutional Administrator',
        actorEmail: auth.actor.email || 'admin@institution.local',
        action: config.auditAction,
        entity: config.table,
        entityId: archivedRow.id,
        details: `Soft-archived ${config.label} ${archivedRow.full_name}${archivedRow.code ? ` (${archivedRow.code})` : ''}`,
        ipAddress: extractClientIp(request),
        severity: 'warning',
        ciaPillar: 'INTEGRITY',
        institutionId: tenantId,
        metadata,
        dbClient: client,
      });

      await client.query('COMMIT');
    } catch (txError) {
      await client.query('ROLLBACK').catch(() => {});
      throw txError;
    } finally {
      client.release();
    }

    for (const prefix of [
      'api_institution_',
      'api_teacher_',
      'api_dashboard',
      'dashboard_',
      'api_institutions',
      'auth:account-status:',
    ]) {
      invalidateCache(prefix);
    }
    invalidateTenantCache(tenantId);

    return NextResponse.json({
      success: true,
      archived: true,
      record: {
        id: archivedRow.id,
        full_name: archivedRow.full_name,
      },
    });
  } catch (error: unknown) {
    console.error(`Error soft-archiving ${kind}:`, error);
    return NextResponse.json(
      { success: false, error: config.errorMessage },
      { status: getHttpErrorStatus(error) }
    );
  }
}
