import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant, isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, rooms: [] });
    }

    // Fetch rooms from institutional_exam_rooms
    let rooms = await query(
      `SELECT * FROM institutional_exam_rooms 
       WHERE institution_id = $1 
       ORDER BY room_number ASC;`,
      [instId]
    ).catch(() => []);

    // If no rooms exist in institutional_exam_rooms, auto-seed standard campus examination halls
    if (rooms.length === 0) {
      const defaultRooms = [
        { name: 'Central Examination Hall A', room_number: 'HALL-A', building: 'Main Academic Wing', floor: 'Floor 1', capacity: 60, bench_count: 30, students_per_bench: 2, row_count: 6, col_count: 5, arrangement_type: 'alternate_class' },
        { name: 'Central Examination Hall B', room_number: 'HALL-B', building: 'Main Academic Wing', floor: 'Floor 2', capacity: 60, bench_count: 30, students_per_bench: 2, row_count: 6, col_count: 5, arrangement_type: 'alternate_class' },
        { name: 'Senior Academic Room 101', room_number: '101', building: 'Block B - Secondary', floor: 'Ground Floor', capacity: 40, bench_count: 20, students_per_bench: 2, row_count: 5, col_count: 4, arrangement_type: 'alternate_class' },
        { name: 'Senior Academic Room 102', room_number: '102', building: 'Block B - Secondary', floor: 'Ground Floor', capacity: 40, bench_count: 20, students_per_bench: 2, row_count: 5, col_count: 4, arrangement_type: 'alternate_class' },
        { name: 'Science Lecture Theater', room_number: 'SLT-1', building: 'Science & Discovery Center', floor: 'Floor 1', capacity: 50, bench_count: 25, students_per_bench: 2, row_count: 5, col_count: 5, arrangement_type: 'alternate_class' },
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
      ).catch(() => []);
    }

    return NextResponse.json({
      success: true,
      rooms,
      totalCount: rooms.length,
    });
  } catch (error: any) {
    console.error('Error fetching examination rooms:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;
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
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
