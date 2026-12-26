import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { isValidUUID } from '@/lib/tenant';
import { requireSuperAdmin, requireModuleOwner } from '@/lib/auth/guards';
import {
  ALL_FEATURE_KEYS,
  MODULE_REGISTRY,
  resolveEffectiveModules,
  validateModulePatch,
} from '@/lib/auth/module-registry';
import { bumpInstitutionPermVersion } from '@/lib/auth/permissions';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSuperAdmin(request);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid institution UUID is required' }, { status: 400 });
  }

  try {
    const rows = await query<{ id: string; name: string; plan_id: string | null; status: string; features: Record<string, unknown> | null }>(
      `SELECT id, name, plan_id, status, features FROM institutions WHERE id = $1::uuid LIMIT 1;`,
      [id]
    );
    if (!rows.length) {
      return NextResponse.json({ success: false, error: 'Institution not found' }, { status: 404 });
    }
    const inst = rows[0];
    const effective = resolveEffectiveModules(inst.features);
    const modules = ALL_FEATURE_KEYS.map((key) => ({
      ...MODULE_REGISTRY[key],
      enabled: effective[key],
      explicitlySet: Boolean(
        inst.features && Object.prototype.hasOwnProperty.call(inst.features, key)
      ),
    }));

    return NextResponse.json({
      success: true,
      institution: { id: inst.id, name: inst.name, plan_id: inst.plan_id, status: inst.status },
      rawFeatures: inst.features || {},
      modules,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to load institution modules' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireModuleOwner(request);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid institution UUID is required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const rawPatch = body?.modules ?? body?.features ?? body;
    const validation = validateModulePatch(rawPatch);
    if (!validation.ok) {
      return NextResponse.json({ success: false, error: validation.error }, { status: 400 });
    }

    const beforeRows = await query<{ id: string; name: string; features: Record<string, unknown> | null }>(
      `SELECT id, name, features FROM institutions WHERE id = $1::uuid LIMIT 1;`,
      [id]
    );
    if (!beforeRows.length) {
      return NextResponse.json({ success: false, error: 'Institution not found' }, { status: 404 });
    }
    const beforeEffective = resolveEffectiveModules(beforeRows[0].features);

    // Atomic JSONB merge preserves all untouched modules and unknown keys
    const updated = await query<{ id: string; name: string; features: Record<string, unknown> | null }>(
      `UPDATE institutions
       SET features = COALESCE(features, '{}'::jsonb) || $1::jsonb,
           updated_at = NOW()
       WHERE id = $2::uuid
       RETURNING id, name, features;`,
      [JSON.stringify(validation.patch), id]
    );

    const afterEffective = resolveEffectiveModules(updated[0]?.features || {});
    const changedDiff: Record<string, { from: boolean; to: boolean }> = {};
    for (const [key, nextVal] of Object.entries(validation.patch)) {
      const prevVal = beforeEffective[key as keyof typeof beforeEffective];
      if (prevVal !== nextVal) {
        changedDiff[key] = { from: prevVal, to: nextVal };
      }
    }

    await bumpInstitutionPermVersion(id);
    for (const prefix of [
      `api_inst_profile_public_${id}`,
      `api_inst_profile_root_${id}`,
      `api_institution_data_${id}`,
      'api_institutions_',
      'api_superadmin_module_analytics',
    ]) {
      invalidateCache(prefix);
    }

    await logInstitutionAudit({
      institutionId: id,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'platform',
      metadata: { diff: changedDiff },
      action: 'INSTITUTION_MODULES_UPDATED',
      entity: 'institutions',
      entityId: id,
      details: `Updated modules for "${beforeRows[0].name}": ${Object.keys(changedDiff).join(', ') || 'no-op'}`,
      severity: Object.values(changedDiff).some((d) => d.to === false) ? 'warning' : 'info',
    });

    return NextResponse.json({
      success: true,
      institutionId: id,
      features: updated[0]?.features || {},
      effectiveModules: afterEffective,
      changed: changedDiff,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to update institution modules' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
