import { NextResponse } from 'next/server';
import { requireRootOwner } from '@/lib/auth/guards';
import { isRootOwnerEmail } from '@/lib/auth/superadmin';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';
import { deleteInstitutionCascade } from '@/lib/institution-deletion';
import { removeInstitutionRazorpaySecrets } from '@/lib/security/payment-secrets';
import { isR2Configured, uploadObjectToR2 } from '@/lib/storage/r2';
import { getGlobalMaintenanceState, setGlobalMaintenanceState } from '@/lib/maintenance';

export const dynamic = 'force-dynamic';

async function safeTableRows(sql: string, params: unknown[]): Promise<any[]> {
  try {
    return await query(sql, params);
  } catch {
    return [];
  }
}

export async function GET(request: Request) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const [maintenance, institutions, plans, auditRows] = await Promise.all([
      getGlobalMaintenanceState(),
      query(`
        SELECT id, name, slug, domain, status, plan_id, monthly_fee, student_count, staff_count, created_at
        FROM institutions
        ORDER BY created_at DESC;
      `),
      query(`
        SELECT id, name, monthly_price, student_limit, staff_limit, description, is_active
        FROM subscription_plans
        ORDER BY monthly_price ASC;
      `),
      safeTableRows(
        `
        SELECT id, actor_name, actor_email, action, entity, entity_id, details, ip_address, severity, created_at
        FROM audit_logs
        ORDER BY created_at DESC
        LIMIT 120;
        `,
        []
      ),
    ]);

    const rootAuditLogs = auditRows.map((row) => ({
      ...row,
      isRootActor: isRootOwnerEmail(row.actor_email),
    }));

    return NextResponse.json({
      success: true,
      maintenance,
      r2Configured: isR2Configured(),
      institutions,
      plans,
      rootAuditLogs,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load root controls' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json().catch(() => ({}));
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'set_global_maintenance') {
      const enabled = Boolean(body?.enabled);
      const readOnly = Boolean(body?.readOnly);
      const message = typeof body?.message === 'string' ? body.message : undefined;

      const maintenance = await setGlobalMaintenanceState({
        enabled,
        readOnly,
        message,
        updatedBy: auth.actor.email,
      });

      await logInstitutionAudit({
        actorName: auth.actor.name || 'Root Owner',
        actorEmail: auth.actor.email,
        action: enabled ? 'GLOBAL_MAINTENANCE_ENABLED' : 'GLOBAL_MAINTENANCE_DISABLED',
        entity: 'platform_settings',
        entityId: 'maintenance_mode',
        details: `Global maintenance=${enabled}, readOnly=${readOnly}. Message: "${maintenance.message}"`,
        severity: enabled ? 'warning' : 'info',
      });

      return NextResponse.json({ success: true, maintenance });
    }

    if (action === 'set_institution_maintenance') {
      const institutionId = typeof body?.institutionId === 'string' ? body.institutionId.trim() : '';
      const targetStatus = body?.maintenance ? 'maintenance' : 'active';
      if (!isValidUUID(institutionId)) {
        return NextResponse.json({ success: false, error: 'Valid institutionId is required' }, { status: 400 });
      }

      const updated = await query(
        `UPDATE institutions SET status = $1, updated_at = NOW() WHERE id = $2::uuid RETURNING id, name, status;`,
        [targetStatus, institutionId]
      );
      if (!updated.length) {
        return NextResponse.json({ success: false, error: 'Institution not found' }, { status: 404 });
      }

      invalidateCache('api_institutions_');
      invalidateCache(`api_inst_profile_public_${institutionId}`);
      invalidateCache(`api_inst_profile_root_${institutionId}`);

      await logInstitutionAudit({
        institutionId,
        actorName: auth.actor.name || 'Root Owner',
        actorEmail: auth.actor.email,
        action: targetStatus === 'maintenance' ? 'INSTITUTION_MAINTENANCE_ENABLED' : 'INSTITUTION_MAINTENANCE_DISABLED',
        entity: 'institutions',
        entityId: institutionId,
        details: `Set ${updated[0].name} status to ${targetStatus}.`,
        severity: targetStatus === 'maintenance' ? 'warning' : 'info',
      });

      return NextResponse.json({ success: true, institution: updated[0] });
    }

    if (action === 'update_subscription_plan') {
      const planId = typeof body?.planId === 'string' ? body.planId.trim() : '';
      const monthlyPrice = Number(body?.monthlyPrice);
      const studentLimit = Number(body?.studentLimit);
      const staffLimit = Number(body?.staffLimit);
      const description = typeof body?.description === 'string' ? body.description.trim() : '';
      const isActive = body?.isActive !== false;

      if (!planId) {
        return NextResponse.json({ success: false, error: 'planId is required' }, { status: 400 });
      }
      if (!Number.isFinite(monthlyPrice) || monthlyPrice < 0) {
        return NextResponse.json({ success: false, error: 'Valid monthlyPrice is required' }, { status: 400 });
      }
      if (!Number.isFinite(studentLimit) || studentLimit < 1 || !Number.isFinite(staffLimit) || staffLimit < 1) {
        return NextResponse.json({ success: false, error: 'Valid student and staff limits are required' }, { status: 400 });
      }

      const updated = await query(
        `
        UPDATE subscription_plans
        SET monthly_price = $1,
            student_limit = $2,
            staff_limit = $3,
            description = $4,
            is_active = $5
        WHERE id = $6
        RETURNING *;
        `,
        [monthlyPrice, Math.round(studentLimit), Math.round(staffLimit), description, isActive, planId]
      );
      if (!updated.length) {
        return NextResponse.json({ success: false, error: 'Subscription plan not found' }, { status: 404 });
      }

      invalidateCache('api_subscriptions_overview_v1');
      invalidateCache('api_dashboard_');

      await logInstitutionAudit({
        actorName: auth.actor.name || 'Root Owner',
        actorEmail: auth.actor.email,
        action: 'SUBSCRIPTION_TIER_UPDATED',
        entity: 'subscription_plans',
        entityId: planId,
        details: `Updated plan "${updated[0].name}": ₹${monthlyPrice}/mo, ${studentLimit} students, ${staffLimit} staff, active=${isActive}.`,
        severity: 'warning',
      });

      return NextResponse.json({ success: true, plan: updated[0] });
    }

    if (action === 'hard_delete_institution') {
      const institutionId = typeof body?.institutionId === 'string' ? body.institutionId.trim() : '';
      const confirmName = typeof body?.confirmName === 'string' ? body.confirmName.trim() : '';

      if (!isValidUUID(institutionId)) {
        return NextResponse.json({ success: false, error: 'Valid institutionId is required' }, { status: 400 });
      }

      const instRows = await query(`SELECT * FROM institutions WHERE id = $1::uuid LIMIT 1;`, [institutionId]);
      if (!instRows.length) {
        return NextResponse.json({ success: false, error: 'Institution not found' }, { status: 404 });
      }
      const institution = instRows[0];

      if (!confirmName || confirmName !== String(institution.name).trim()) {
        return NextResponse.json(
          { success: false, error: `Confirmation name mismatch. Type "${institution.name}" exactly to proceed.` },
          { status: 400 }
        );
      }

      // 1. Mandatory pre-delete R2 JSON snapshot
      let snapshotKey: string | null = null;
      const [
        classes,
        students,
        teachers,
        notices,
        feeStructures,
        feeRecords,
        attendanceRecords,
        examinations,
        examMarks,
        assignments,
      ] = await Promise.all([
        safeTableRows(`SELECT * FROM institutional_classes WHERE institution_id = $1;`, [institutionId]),
        safeTableRows(`SELECT * FROM institutional_students WHERE institution_id = $1;`, [institutionId]),
        safeTableRows(`SELECT * FROM institutional_staff WHERE institution_id = $1;`, [institutionId]),
        safeTableRows(`SELECT * FROM institutional_notices WHERE institution_id = $1;`, [institutionId]),
        safeTableRows(`SELECT * FROM institutional_fee_structures WHERE institution_id = $1;`, [institutionId]),
        safeTableRows(`SELECT * FROM institutional_fee_receipts WHERE institution_id = $1;`, [institutionId]),
        safeTableRows(`SELECT * FROM institutional_attendance_records WHERE institution_id = $1;`, [institutionId]),
        safeTableRows(`SELECT * FROM institutional_examinations WHERE institution_id = $1;`, [institutionId]),
        safeTableRows(`SELECT * FROM institutional_exam_marks WHERE institution_id = $1;`, [institutionId]),
        safeTableRows(`SELECT * FROM institutional_assignments WHERE institution_id = $1;`, [institutionId]),
      ]);

      const snapshotPayload = {
        schemaVersion: 2,
        trigger: 'PRE_HARD_DELETE',
        exportedAt: new Date().toISOString(),
        deletedBy: auth.actor.email,
        institution,
        tables: {
          institutional_classes: classes,
          institutional_students: students,
          institutional_staff: teachers,
          institutional_notices: notices,
          institutional_fee_structures: feeStructures,
          institutional_fee_receipts: feeRecords,
          institutional_attendance_records: attendanceRecords,
          institutional_examinations: examinations,
          institutional_exam_marks: examMarks,
          institutional_assignments: assignments,
        },
      };

      if (isR2Configured()) {
        const slug = String(institution.slug || institution.id)
          .toLowerCase()
          .replace(/[^a-z0-9-_]/g, '-');
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        snapshotKey = `backups/pre-delete/predelete_${slug}_${stamp}.json`;
        await uploadObjectToR2({
          key: snapshotKey,
          body: JSON.stringify(snapshotPayload, null, 2),
          contentType: 'application/json',
        });
      }

      // 2. Purge encrypted payment secrets & cascade delete all DB records
      await removeInstitutionRazorpaySecrets(institutionId).catch(fallbackOnOptionalError(undefined));
      const deleteResult = await deleteInstitutionCascade(institutionId);
      if (!deleteResult.success) {
        return NextResponse.json(
          { success: false, error: deleteResult.error || 'Hard delete failed' },
          { status: 503 }
        );
      }

      invalidateCache('api_institutions_');
      invalidateCache('api_dashboard_');
      invalidateCache(`api_inst_profile_public_${institutionId}`);
      invalidateCache(`api_inst_profile_root_${institutionId}`);

      await logInstitutionAudit({
        institutionId,
        actorName: auth.actor.name || 'Root Owner',
        actorEmail: auth.actor.email,
        action: 'INSTITUTION_HARD_DELETED',
        entity: 'institutions',
        entityId: institutionId,
        details: `Permanently purged "${institution.name}" (${deleteResult.totalRecordsDeleted} child rows). Pre-delete R2 snapshot: ${snapshotKey || 'R2 not configured'}.`,
        severity: 'critical',
      });

      return NextResponse.json({
        success: true,
        snapshotKey,
        totalRecordsDeleted: deleteResult.totalRecordsDeleted,
        message: `Permanently deleted "${institution.name}" (${deleteResult.totalRecordsDeleted} child records purged).`,
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported root control action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Root control operation failed' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
