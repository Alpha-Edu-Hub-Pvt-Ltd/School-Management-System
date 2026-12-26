import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache, withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, rooms: [] });
    }

    const url = new URL(request.url);
    const shouldSeed = url.searchParams.get('seed') === 'true';

    if (!shouldSeed) {
      const cacheKey = `api_institution_exam_rooms_${instId}`;
      const { data: payload, hit } = await withCachedQuery(cacheKey, 30, async () => {
        const rooms = await query(
          `SELECT * FROM institutional_exam_rooms 
           WHERE institution_id = $1 
           ORDER BY room_number ASC;`,
          [instId]
        );
        return {
          success: true,
          rooms,
          totalCount: rooms.length,
        };
      });
      return NextResponse.json(payload, {
        headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
      });
    }

    // Fetch rooms from institutional_exam_rooms
    let rooms = await query(
      `SELECT * FROM institutional_exam_rooms 
       WHERE institution_id = $1 
       ORDER BY room_number ASC;`,
      [instId]
    );

    // Only seed standard halls if explicitly requested by admin
    if (shouldSeed && rooms.length === 0) {
      const defaultRooms = [
        { name: 'Central Examination Hall A', room_number: 'HALL-A', building: 'Main Academic Wing', floor: 'Floor 1', capacity: 60, bench_count: 30, students_per_bench: 2, row_count: 6, col_count: 5, arrangement_type: 'alternate_class' },
        { name: 'Central Examination Hall B', room_number: 'HALL-B', building: 'Main Academic Wing', floor: 'Floor 2', capacity: 60, bench_count: 30, students_per_bench: 2, row_count: 6, col_count: 5, arrangement_type: 'alternate_class' },
      ];

      for (const r of defaultRooms) {
        await query(
          `INSERT INTO institutional_exam_rooms (
            institution_id, name, room_number, building, floor,
            capacity, bench_count, students_per_bench, row_count, col_count, arrangement_type, status
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'active');`,
          [instId, r.name, r.room_number, r.building, r.floor, r.capacity, r.bench_count, r.students_per_bench, r.row_count, r.col_count, r.arrangement_type]
        ).catch(() => {});
      }

      rooms = await query(
        `SELECT * FROM institutional_exam_rooms 
         WHERE institution_id = $1 
         ORDER BY room_number ASC;`,
        [instId]
      );
    }

    return NextResponse.json({
      success: true,
      rooms,
      totalCount: rooms.length,
    });
  } catch (error: any) {
    console.error('Error fetching examination rooms:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();

    const {
      action,
      name,
      room_number,
      building = 'Main Academic Block',
      floor = 'Ground Floor',
      capacity = 40,
      bench_count = 20,
      students_per_bench = 2,
      row_count = 5,
      col_count = 4,
      arrangement_type = 'alternate_class',
    } = body;

    if (action === 'import_classrooms') {
      const classRows = await query(
        `SELECT DISTINCT room_number, class_label FROM institutional_classes
         WHERE institution_id = $1 AND is_active = true AND room_number IS NOT NULL AND TRIM(room_number) != '';`,
        [instId]
      );
      const existing = await query(
        `SELECT LOWER(room_number) as rn FROM institutional_exam_rooms WHERE institution_id = $1;`,
        [instId]
      );
      const existingSet = new Set(existing.map((r: any) => r.rn));
      let importedCount = 0;
      for (const cls of classRows) {
        const rn = String(cls.room_number).trim();
        if (!rn || existingSet.has(rn.toLowerCase())) continue;
        await query(
          `INSERT INTO institutional_exam_rooms (
             institution_id, name, room_number, building, floor,
             capacity, bench_count, students_per_bench, row_count, col_count, arrangement_type, status
           ) VALUES ($1, $2, $3, 'Campus Block', 'Floor 1', 30, 15, 2, 5, 3, 'alternate_class', 'active');`,
          [instId, `Room ${rn}${cls.class_label ? ` (${cls.class_label})` : ''}`, rn]
        ).catch(() => {});
        existingSet.add(rn.toLowerCase());
        importedCount++;
      }
      invalidateCache('api_institution_exam_rooms_');
      return NextResponse.json({
        success: true,
        importedCount,
        message: importedCount > 0 ? `Imported ${importedCount} classroom(s) as examination halls.` : 'All campus classrooms are already configured as exam halls.',
      });
    }

    if (!room_number || !name) {
      return NextResponse.json({ success: false, error: 'Room name and number are required' }, { status: 400 });
    }

    const res = await query(
      `INSERT INTO institutional_exam_rooms (
        institution_id, name, room_number, building, floor,
        capacity, bench_count, students_per_bench, row_count, col_count, arrangement_type, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'active')
      RETURNING *;`,
      [
        instId,
        name.trim(),
        room_number.trim(),
        building,
        floor,
        Number(capacity) || 40,
        Number(bench_count) || 20,
        Number(students_per_bench) || 2,
        Number(row_count) || 5,
        Number(col_count) || 4,
        arrangement_type,
      ]
    );

    invalidateCache('api_institution_exam_rooms_');
    return NextResponse.json({
      success: true,
      room: res[0],
      message: `Examination room "${name}" (${room_number}) configured successfully.`,
    });
  } catch (error: any) {
    console.error('Error creating examination room:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();
    const {
      id,
      name,
      room_number,
      building,
      floor,
      capacity,
      bench_count,
      students_per_bench,
      row_count,
      col_count,
      arrangement_type,
    } = body;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Room ID is required' }, { status: 400 });
    }

    const updated = await query(
      `UPDATE institutional_exam_rooms
       SET name = COALESCE($1, name),
           room_number = COALESCE($2, room_number),
           building = COALESCE($3, building),
           floor = COALESCE($4, floor),
           capacity = COALESCE($5, capacity),
           bench_count = COALESCE($6, bench_count),
           students_per_bench = COALESCE($7, students_per_bench),
           row_count = COALESCE($8, row_count),
           col_count = COALESCE($9, col_count),
           arrangement_type = COALESCE($10, arrangement_type),
           updated_at = NOW()
       WHERE id = $11 AND institution_id = $12
       RETURNING *;`,
      [
        name ? String(name).trim() : null,
        room_number ? String(room_number).trim() : null,
        building ?? null,
        floor ?? null,
        capacity ? Number(capacity) : null,
        bench_count ? Number(bench_count) : null,
        students_per_bench ? Number(students_per_bench) : null,
        row_count ? Number(row_count) : null,
        col_count ? Number(col_count) : null,
        arrangement_type ?? null,
        id,
        instId,
      ]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: 'Room not found' }, { status: 404 });
    }

    invalidateCache('api_institution_exam_rooms_');
    return NextResponse.json({ success: true, room: updated[0], message: 'Examination room updated.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Room ID is required' }, { status: 400 });
    }

    await query(`DELETE FROM institutional_exam_rooms WHERE id = $1 AND institution_id = $2;`, [id, instId]);
    invalidateCache('api_institution_exam_rooms_');
    return NextResponse.json({ success: true, message: 'Examination room deleted.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
