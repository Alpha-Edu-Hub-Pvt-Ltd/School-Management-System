import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';

import { invalidateCache, withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

let schemaPromise: Promise<void> | null = null;

async function ensureInventorySchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await query(`
    CREATE TABLE IF NOT EXISTS institutional_inventory_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
      asset_code VARCHAR(64) NOT NULL,
      name VARCHAR(255) NOT NULL,
      category VARCHAR(80) NOT NULL DEFAULT 'General',
      quantity INTEGER NOT NULL DEFAULT 0,
      min_threshold INTEGER NOT NULL DEFAULT 5,
      unit VARCHAR(32) NOT NULL DEFAULT 'pcs',
      unit_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
      condition VARCHAR(32) NOT NULL DEFAULT 'GOOD',
      assigned_room VARCHAR(100),
      assigned_department VARCHAR(100),
      assigned_staff_name VARCHAR(140),
      vendor_name VARCHAR(160),
      warranty_expiry DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS institutional_inventory_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
      item_id UUID NOT NULL REFERENCES institutional_inventory_items(id) ON DELETE CASCADE,
      asset_code VARCHAR(64) NOT NULL,
      item_name VARCHAR(255) NOT NULL,
      movement_type VARCHAR(24) NOT NULL,
      quantity_delta INTEGER NOT NULL DEFAULT 0,
      balance_after INTEGER NOT NULL DEFAULT 0,
      room_or_dept VARCHAR(160),
      performed_by VARCHAR(140) DEFAULT 'Operations Desk',
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

    await ensureInventorySchema();

    const cacheKey = `api_institution_inventory_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
    const [items, logs] = await Promise.all([
      query(
        `SELECT * FROM institutional_inventory_items
         WHERE institution_id = $1
         ORDER BY (quantity <= min_threshold) DESC, category ASC, name ASC;`,
        [instId]
      ),
      query(
        `SELECT * FROM institutional_inventory_logs
         WHERE institution_id = $1
         ORDER BY created_at DESC
         LIMIT 250;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const lowStockItems = items.filter((i: any) => Number(i.quantity || 0) <= Number(i.min_threshold || 0));
    const repairItems = items.filter((i: any) => ['NEEDS_REPAIR', 'CONDEMNED'].includes(String(i.condition || '').toUpperCase()));
    const totalUnits = items.reduce((s: number, i: any) => s + Number(i.quantity || 0), 0);
    const totalValuation = items.reduce(
      (s: number, i: any) => s + Number(i.quantity || 0) * Number(i.unit_cost || 0),
      0
    );

    return {
      success: true,
      items,
      logs,
      lowStockItems,
      repairItems,
      summary: {
        totalItems: items.length,
        totalUnits,
        lowStockCount: lowStockItems.length,
        repairCount: repairItems.length,
        totalValuation,
      },
    };
    });

    return NextResponse.json(payload, { headers: { 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load inventory.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowOperations: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    await ensureInventorySchema();
    invalidateCache(`api_institution_inventory_${instId}`);
    const body = await request.json();
    const action = String(body?.action || '');

    if (action === 'add_item') {
      const name = String(body.name || '').trim();
      if (!name) return NextResponse.json({ success: false, error: 'Asset / item name is required.' }, { status: 400 });

      const countRes = await query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM institutional_inventory_items WHERE institution_id = $1;`,
        [instId]
      );
      const nextNum = Number(countRes[0]?.cnt || 0) + 1;
      const assetCode = String(body.asset_code || '').trim() || `AST-${String(nextNum).padStart(4, '0')}`;
      const qty = Math.max(0, Number(body.quantity) || 0);
      const minThreshold = Math.max(0, Number(body.min_threshold) || 5);
      const unitCost = Math.max(0, Number(body.unit_cost) || 0);

      const inserted = await query(
        `INSERT INTO institutional_inventory_items (
           institution_id, asset_code, name, category, quantity, min_threshold, unit, unit_cost,
           condition, assigned_room, assigned_department, assigned_staff_name, vendor_name, warranty_expiry
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING *;`,
        [
          instId,
          assetCode,
          name,
          String(body.category || 'General').trim(),
          qty,
          minThreshold,
          String(body.unit || 'pcs').trim(),
          unitCost,
          String(body.condition || 'GOOD').toUpperCase(),
          String(body.assigned_room || '').trim() || null,
          String(body.assigned_department || '').trim() || null,
          String(body.assigned_staff_name || '').trim() || null,
          String(body.vendor_name || '').trim() || null,
          body.warranty_expiry ? String(body.warranty_expiry).slice(0, 10) : null,
        ]
      );

      if (qty > 0) {
        await query(
          `INSERT INTO institutional_inventory_logs (
             institution_id, item_id, asset_code, item_name, movement_type, quantity_delta, balance_after, room_or_dept, notes
           ) VALUES ($1, $2, $3, $4, 'STOCK_IN', $5, $5, $6, 'Initial stock entry');`,
          [
            instId,
            inserted[0].id,
            assetCode,
            name,
            qty,
            [body.assigned_room, body.assigned_department].filter(Boolean).join(' · ') || 'Central Store',
          ]
        );
      }

      return NextResponse.json({ success: true, item: inserted[0], message: `Added ${assetCode} (${name}).` });
    }

    if (action === 'stock_move') {
      const id = String(body.id || '').trim();
      const movementType = body.movement_type === 'STOCK_OUT' ? 'STOCK_OUT' : 'STOCK_IN';
      const qty = Math.max(1, Number(body.quantity) || 0);
      if (!isValidUUID(id)) return NextResponse.json({ success: false, error: 'Valid item ID required.' }, { status: 400 });

      const rows = await query(
        `SELECT * FROM institutional_inventory_items WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [id, instId]
      );
      if (!rows.length) return NextResponse.json({ success: false, error: 'Item not found.' }, { status: 404 });
      const item = rows[0];

      const delta = movementType === 'STOCK_IN' ? qty : -qty;
      const nextBalance = Number(item.quantity || 0) + delta;
      if (nextBalance < 0) {
        return NextResponse.json(
          { success: false, error: `Insufficient stock (${item.quantity} ${item.unit} available).` },
          { status: 409 }
        );
      }

      await query(
        `UPDATE institutional_inventory_items SET quantity = $1, updated_at = NOW() WHERE id = $2 AND institution_id = $3;`,
        [nextBalance, id, instId]
      );
      await query(
        `INSERT INTO institutional_inventory_logs (
           institution_id, item_id, asset_code, item_name, movement_type, quantity_delta, balance_after, room_or_dept, notes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
        [
          instId,
          id,
          item.asset_code,
          item.name,
          movementType,
          delta,
          nextBalance,
          String(body.room_or_dept || '').trim() || item.assigned_room || item.assigned_department || 'Central Store',
          String(body.notes || '').trim() || null,
        ]
      );

      return NextResponse.json({
        success: true,
        message: `${movementType === 'STOCK_IN' ? 'Added' : 'Issued'} ${qty} ${item.unit} (Balance: ${nextBalance}).`,
      });
    }

    if (action === 'assign_location') {
      const id = String(body.id || '').trim();
      if (!isValidUUID(id)) return NextResponse.json({ success: false, error: 'Valid item ID required.' }, { status: 400 });

      const rows = await query(
        `SELECT * FROM institutional_inventory_items WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [id, instId]
      );
      if (!rows.length) return NextResponse.json({ success: false, error: 'Item not found.' }, { status: 404 });
      const item = rows[0];

      const room = String(body.assigned_room || '').trim() || null;
      const dept = String(body.assigned_department || '').trim() || null;
      const staffName = String(body.assigned_staff_name || '').trim() || null;
      const condition = String(body.condition || item.condition || 'GOOD').toUpperCase();

      await query(
        `UPDATE institutional_inventory_items
         SET assigned_room = $1,
             assigned_department = $2,
             assigned_staff_name = $3,
             condition = $4,
             updated_at = NOW()
         WHERE id = $5 AND institution_id = $6;`,
        [room, dept, staffName, condition, id, instId]
      );

      await query(
        `INSERT INTO institutional_inventory_logs (
           institution_id, item_id, asset_code, item_name, movement_type, quantity_delta, balance_after, room_or_dept, notes
         ) VALUES ($1, $2, $3, $4, 'ASSIGNMENT', 0, $5, $6, $7);`,
        [
          instId,
          id,
          item.asset_code,
          item.name,
          Number(item.quantity || 0),
          [room, dept, staffName].filter(Boolean).join(' · ') || 'Unassigned',
          `Condition: ${condition}`,
        ]
      );

      return NextResponse.json({ success: true, message: 'Asset assignment & condition updated.' });
    }

    if (action === 'delete_item') {
      const id = String(body.id || '').trim();
      if (!isValidUUID(id)) return NextResponse.json({ success: false, error: 'Valid item ID required.' }, { status: 400 });
      await query(`DELETE FROM institutional_inventory_items WHERE id = $1 AND institution_id = $2;`, [id, instId]);
      return NextResponse.json({ success: true, message: 'Asset removed.' });
    }

    return NextResponse.json({ success: false, error: 'Unsupported inventory action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Inventory action failed.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
