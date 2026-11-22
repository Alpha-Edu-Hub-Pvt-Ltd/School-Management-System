import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { InfrastructureSpace } from '@/types';

export const dynamic = 'force-dynamic';

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const spaceId = params.id;
    const body = await request.json();

    const existing = await query<InfrastructureSpace>(
      `SELECT * FROM institutional_infrastructure WHERE id = $1;`,
      [spaceId]
    );

    if (!existing.length) {
      return NextResponse.json({ success: false, error: 'Space not found' }, { status: 404 });
    }

    const current = existing[0];

    const {
      room_number = current.room_number,
      name = current.name,
      space_type = current.space_type,
      building_block = current.building_block,
      floor_number = current.floor_number,
      assigned_grade = current.assigned_grade,
      assigned_section = current.assigned_section,
      standard_capacity = current.standard_capacity,
      exam_capacity = current.exam_capacity,
      exam_rows = current.exam_rows,
      exam_columns = current.exam_columns,
      has_smartboard = current.has_smartboard,
      has_projector = current.has_projector,
      has_air_conditioning = current.has_air_conditioning,
      has_lab_stations = current.has_lab_stations,
      lab_workstation_count = current.lab_workstation_count,
      is_wheelchair_accessible = current.is_wheelchair_accessible,
      has_cctv_surveillance = current.has_cctv_surveillance,
      staff_workstations_count = current.staff_workstations_count,
      nearest_restroom_distance_m = current.nearest_restroom_distance_m,
      status = current.status,
      notes = current.notes,
    } = body;

    const res = await query<InfrastructureSpace>(
      `UPDATE institutional_infrastructure
       SET room_number = $1,
           name = $2,
           space_type = $3,
           building_block = $4,
           floor_number = $5,
           assigned_grade = $6,
           assigned_section = $7,
           standard_capacity = $8,
           exam_capacity = $9,
           exam_rows = $10,
           exam_columns = $11,
           has_smartboard = $12,
           has_projector = $13,
           has_air_conditioning = $14,
           has_lab_stations = $15,
           lab_workstation_count = $16,
           is_wheelchair_accessible = $17,
           has_cctv_surveillance = $18,
           staff_workstations_count = $19,
           nearest_restroom_distance_m = $20,
           status = $21,
           notes = $22,
           updated_at = NOW()
       WHERE id = $23
       RETURNING *;`,
      [
        room_number,
        name,
        space_type,
        building_block,
        floor_number,
        assigned_grade || null,
        assigned_section || null,
        parseInt(standard_capacity, 10) || 40,
        parseInt(exam_capacity, 10) || 20,
        parseInt(exam_rows, 10) || 5,
        parseInt(exam_columns, 10) || 4,
        Boolean(has_smartboard),
        Boolean(has_projector),
        Boolean(has_air_conditioning),
        Boolean(has_lab_stations),
        parseInt(lab_workstation_count, 10) || 0,
        Boolean(is_wheelchair_accessible),
        Boolean(has_cctv_surveillance),
        parseInt(staff_workstations_count, 10) || 0,
        nearest_restroom_distance_m ? parseInt(nearest_restroom_distance_m, 10) : null,
        status,
        notes || '',
        spaceId,
      ]
    );

    // Audit log
    await query(
      `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity) VALUES ($1, $2, $3, $4, $5, $6);`,
      [
        'Institutional Admin',
        'admin@institution.edu.in',
        'INFRA_SPACE_UPDATED',
        `Room: ${room_number}`,
        `Updated configuration for ${name} (${space_type})`,
        'info',
      ]
    );

    return NextResponse.json({ success: true, space: res[0] });
  } catch (error: any) {
    console.error('Error updating infrastructure space:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update space' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const spaceId = params.id;

    const existing = await query<InfrastructureSpace>(
      `SELECT room_number, name FROM institutional_infrastructure WHERE id = $1;`,
      [spaceId]
    );

    if (!existing.length) {
      return NextResponse.json({ success: false, error: 'Space not found' }, { status: 404 });
    }

    const { room_number, name } = existing[0];

    await query(`DELETE FROM institutional_infrastructure WHERE id = $1;`, [spaceId]);

    // Audit log
    await query(
      `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity) VALUES ($1, $2, $3, $4, $5, $6);`,
      [
        'Institutional Admin',
        'admin@institution.edu.in',
        'INFRA_SPACE_DELETED',
        `Room: ${room_number}`,
        `Decommissioned space: ${name}`,
        'warning',
      ]
    );

    return NextResponse.json({ success: true, message: `Space ${room_number} deleted.` });
  } catch (error: any) {
    console.error('Error deleting infrastructure space:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete space' },
      { status: 500 }
    );
  }
}
