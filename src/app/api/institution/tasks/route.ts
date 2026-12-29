import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';

import { invalidateCache, withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

let schemaPromise: Promise<void> | null = null;

async function ensureTasksSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await query(`
    CREATE TABLE IF NOT EXISTS institutional_campus_tasks (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
      task_code VARCHAR(40) NOT NULL,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(80) NOT NULL DEFAULT 'General',
      location VARCHAR(160),
      description TEXT,
      inventory_item_id UUID,
      inventory_item_name VARCHAR(255),
      estimated_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
      actual_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'PENDING_APPROVAL',
      proof_images JSONB NOT NULL DEFAULT '[]'::jsonb,
      completion_notes TEXT,
      admin_review_notes TEXT,
      created_by_name VARCHAR(140) DEFAULT 'Operations Desk',
      approved_by VARCHAR(140),
      expense_voucher_id UUID,
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowOperations: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    await ensureTasksSchema();

    const cacheKey = `api_institution_tasks_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 15, async () => {
    const [tasks, repairInventoryItems] = await Promise.all([
      query(
        `SELECT * FROM institutional_campus_tasks
         WHERE institution_id = $1
         ORDER BY CASE status
           WHEN 'SUBMITTED_FOR_REVIEW' THEN 0
           WHEN 'PENDING_APPROVAL' THEN 1
           WHEN 'IN_PROGRESS' THEN 2
           WHEN 'COMPLETED' THEN 3
           ELSE 4
         END, created_at DESC
         LIMIT 150;`,
        [instId]
      ),
      query(
        `SELECT id, asset_code, name, category, assigned_room, assigned_department, condition
         FROM institutional_inventory_items
         WHERE institution_id = $1 AND condition = 'NEEDS_REPAIR'
         ORDER BY name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const summary = {
      pendingApproval: tasks.filter((t: any) => t.status === 'PENDING_APPROVAL').length,
      inProgress: tasks.filter((t: any) => t.status === 'IN_PROGRESS').length,
      submittedForReview: tasks.filter((t: any) => t.status === 'SUBMITTED_FOR_REVIEW').length,
      completed: tasks.filter((t: any) => t.status === 'COMPLETED').length,
    };

    return {
      success: true,
      tasks,
      repairInventoryItems,
      summary,
    };
    });

    return NextResponse.json(payload, { headers: { 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load tasks.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = String(body?.action || '');

    const adminOnlyActions = new Set(['approve_task', 'reject_task', 'complete_task', 'request_rework']);
    const auth = adminOnlyActions.has(action)
      ? await requireInstitutionTenant(request)
      : await requireInstitutionTenant(request, null, { allowOperations: true });

    if (!auth.ok) return auth.response;
    const { instId, actor } = auth;

    await ensureTasksSchema();
    invalidateCache(`api_institution_tasks_${instId}`);

    if (action === 'create_task') {
      const title = String(body.title || '').trim();
      if (!title) {
        return NextResponse.json({ success: false, error: 'Task title is required.' }, { status: 400 });
      }
      const countRes = await query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM institutional_campus_tasks WHERE institution_id = $1;`,
        [instId]
      );
      const nextNum = Number(countRes[0]?.cnt || 0) + 1;
      const taskCode = `TSK-${String(nextNum).padStart(4, '0')}`;
      const isAdminCreator = actor.role === 'institution_admin' || actor.isSuperAdmin;
      const initialStatus = isAdminCreator && body.auto_approve !== false ? 'IN_PROGRESS' : 'PENDING_APPROVAL';

      const invId = body.inventory_item_id && isValidUUID(body.inventory_item_id) ? body.inventory_item_id : null;

      const inserted = await query(
        `INSERT INTO institutional_campus_tasks (
           institution_id, task_code, title, category, location, description,
           inventory_item_id, inventory_item_name, estimated_cost, status, created_by_name, approved_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *;`,
        [
          instId,
          taskCode,
          title,
          String(body.category || 'General').trim(),
          String(body.location || '').trim() || null,
          String(body.description || '').trim() || null,
          invId,
          String(body.inventory_item_name || '').trim() || null,
          Math.max(0, Number(body.estimated_cost) || 0),
          initialStatus,
          actor.name || 'Operations Desk',
          initialStatus === 'IN_PROGRESS' ? actor.name || 'Campus Admin' : null,
        ]
      );

      return NextResponse.json({
        success: true,
        task: inserted[0],
        message:
          initialStatus === 'IN_PROGRESS'
            ? `Task ${taskCode} created & assigned to Operations.`
            : `Task ${taskCode} submitted for Admin approval.`,
      });
    }

    if (action === 'approve_task' || action === 'reject_task') {
      const id = String(body.id || '').trim();
      if (!isValidUUID(id)) return NextResponse.json({ success: false, error: 'Valid task ID required.' }, { status: 400 });
      const nextStatus = action === 'approve_task' ? 'IN_PROGRESS' : 'REJECTED';
      await query(
        `UPDATE institutional_campus_tasks
         SET status = $1,
             approved_by = $2,
             admin_review_notes = COALESCE($3, admin_review_notes),
             updated_at = NOW()
         WHERE id = $4 AND institution_id = $5;`,
        [nextStatus, actor.name || 'Campus Admin', String(body.notes || '').trim() || null, id, instId]
      );
      return NextResponse.json({
        success: true,
        message: action === 'approve_task' ? 'Task approved & moved to active work.' : 'Task rejected.',
      });
    }

    if (action === 'submit_proof') {
      const id = String(body.id || '').trim();
      if (!isValidUUID(id)) return NextResponse.json({ success: false, error: 'Valid task ID required.' }, { status: 400 });

      const rawImages = Array.isArray(body.proof_images) ? body.proof_images.slice(0, 5) : [];
      if (rawImages.length === 0) {
        return NextResponse.json({ success: false, error: 'Upload at least one proof image before submitting.' }, { status: 400 });
      }
      const cleanImages = rawImages
        .filter((img: any) => typeof img?.dataUrl === 'string' && img.dataUrl.startsWith('data:image/'))
        .map((img: any) => ({
          name: String(img.name || 'proof.jpg').slice(0, 80),
          dataUrl: String(img.dataUrl),
          uploadedAt: new Date().toISOString(),
        }));

      if (cleanImages.length === 0) {
        return NextResponse.json({ success: false, error: 'Valid image files are required.' }, { status: 400 });
      }

      const actualCost = Math.max(0, Number(body.actual_cost) || 0);

      await query(
        `UPDATE institutional_campus_tasks
         SET status = 'SUBMITTED_FOR_REVIEW',
             proof_images = $1::jsonb,
             actual_cost = $2,
             completion_notes = $3,
             updated_at = NOW()
         WHERE id = $4 AND institution_id = $5 AND status = 'IN_PROGRESS';`,
        [
          JSON.stringify(cleanImages),
          actualCost,
          String(body.completion_notes || '').trim() || null,
          id,
          instId,
        ]
      );

      return NextResponse.json({
        success: true,
        message: 'Proof images submitted for Admin verification.',
      });
    }

    if (action === 'request_rework') {
      const id = String(body.id || '').trim();
      if (!isValidUUID(id)) return NextResponse.json({ success: false, error: 'Valid task ID required.' }, { status: 400 });
      await query(
        `UPDATE institutional_campus_tasks
         SET status = 'IN_PROGRESS',
             admin_review_notes = $1,
             updated_at = NOW()
         WHERE id = $2 AND institution_id = $3;`,
        [String(body.notes || 'Please upload clearer proof or complete remaining work.').trim(), id, instId]
      );
      return NextResponse.json({ success: true, message: 'Returned to Operations for rework.' });
    }

    if (action === 'complete_task') {
      const id = String(body.id || '').trim();
      if (!isValidUUID(id)) return NextResponse.json({ success: false, error: 'Valid task ID required.' }, { status: 400 });

      const rows = await query(
        `SELECT * FROM institutional_campus_tasks WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [id, instId]
      );
      if (!rows.length) return NextResponse.json({ success: false, error: 'Task not found.' }, { status: 404 });
      const task = rows[0];

      let voucherId: string | null = task.expense_voucher_id || null;
      const actualCost = Math.max(0, Number(task.actual_cost || 0));

      if (body.push_to_finance && actualCost > 0 && !voucherId) {
        const voucherNum = `EXP-${task.task_code}`;
        const expRows = await query<{ id: string }>(
          `INSERT INTO institutional_finance_expenses (
             institution_id, voucher_number, category, title, vendor_name, amount,
             payment_mode, expense_date, status, notes, recorded_by_name, approved_by
           ) VALUES ($1, $2, 'Maintenance', $3, $4, $5, 'BANK_TRANSFER', CURRENT_DATE, 'APPROVED', $6, $7, $8)
           RETURNING id;`,
          [
            instId,
            voucherNum,
            `${task.title} (${task.task_code})`,
            task.location || 'Campus Maintenance',
            actualCost,
            `Verified via task photo proof. ${task.completion_notes || ''}`.trim(),
            task.created_by_name || 'Operations Desk',
            actor.name || 'Campus Admin',
          ]
        ).catch(fallbackOnOptionalError([]));
        if (expRows[0]?.id) voucherId = expRows[0].id;
      }

      if (task.inventory_item_id && body.restore_asset !== false) {
        await query(
          `UPDATE institutional_inventory_items SET condition = 'GOOD', updated_at = NOW()
           WHERE id = $1 AND institution_id = $2;`,
          [task.inventory_item_id, instId]
        ).catch(fallbackOnOptionalError([]));
      }

      await query(
        `UPDATE institutional_campus_tasks
         SET status = 'COMPLETED',
             admin_review_notes = COALESCE($1, admin_review_notes),
             expense_voucher_id = COALESCE($2, expense_voucher_id),
             completed_at = NOW(),
             updated_at = NOW()
         WHERE id = $3 AND institution_id = $4;`,
        [String(body.notes || '').trim() || null, voucherId, id, instId]
      );

      return NextResponse.json({
        success: true,
        message: voucherId
          ? 'Task verified complete & approved bill pushed to Finance.'
          : 'Task verified & marked complete.',
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported task action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Task operation failed.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
