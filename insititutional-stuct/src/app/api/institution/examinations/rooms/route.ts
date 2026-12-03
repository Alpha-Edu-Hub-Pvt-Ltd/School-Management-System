import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, rooms: [] });
    }

    // Fetch rooms from institutional_exam_rooms
    let rooms = await query(
      `SELECT * FROM institutional_exam_rooms 
       WHERE institution_id = $1 
       ORDER BY room_number ASC;`,
      [instId]
    ).catch(fallbackOnOptionalError([]));

    const url = new URL(request.url);
    const shouldSeed = url.searchParams.get('seed') === 'true';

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
      ).catch(fallbackOnOptionalError([]));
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
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();

    const {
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

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Room ID is required' }, { status: 400 });
    }

    await query(`DELETE FROM institutional_exam_rooms WHERE id = $1 AND institution_id = $2;`, [id, instId]);
    return NextResponse.json({ success: true, message: 'Examination room deleted.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
