import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { InfrastructureSpace, InfrastructureSummary } from '@/types';
import { resolveTenant, isValidUUID } from '@/lib/tenant';
import { getCached, setCached, invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        spaces: [],
        summary: {
          totalSpaces: 0,
          totalCapacity: 0,
          classroomsCount: 0,
          labsCount: 0,
          officesCount: 0,
          smartboardsCount: 0,
          cctvSurveillanceCount: 0,
          wheelchairAccessibleSpaces: 0,
          blockSummaries: [],
        },
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
        },
      });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const spaceType = searchParams.get('space_type')?.trim() || '';
    const block = searchParams.get('block')?.trim() || '';
    const floor = searchParams.get('floor')?.trim() || '';

    const cacheKey = `api_institution_infra_${instId}_${search}_${spaceType}_${block}_${floor}`;
    const cached = getCached<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    // 2. Build filtered SQL query
    let sql = `
      SELECT 
        id, institution_id, room_number, name, space_type, building_block, floor_number,
        assigned_grade, assigned_section, standard_capacity, exam_capacity,
        exam_rows, exam_columns, has_smartboard, has_projector, has_air_conditioning,
        has_lab_stations, lab_workstation_count, is_wheelchair_accessible,
        has_cctv_surveillance, staff_workstations_count, nearest_restroom_distance_m,
        status, notes, created_at, updated_at
      FROM institutional_infrastructure
      WHERE institution_id = $1
    `;
    const params: any[] = [instId];

    if (search) {
      params.push(`%${search}%`);
      sql += ` AND (room_number ILIKE $${params.length} OR name ILIKE $${params.length} OR assigned_grade ILIKE $${params.length} OR building_block ILIKE $${params.length})`;
    }

    if (spaceType && spaceType !== 'all') {
      params.push(spaceType);
      sql += ` AND space_type = $${params.length}`;
    }

    if (block && block !== 'all') {
      params.push(block);
      sql += ` AND building_block = $${params.length}`;
    }

    if (floor && floor !== 'all') {
      params.push(floor);
      sql += ` AND floor_number = $${params.length}`;
    }

    sql += ` ORDER BY building_block ASC, floor_number ASC, room_number ASC;`;

    // 3. Concurrently fetch filtered spaces and overall summary stats
    const [spaces, summaryRes, blocksRes, floorsRes] = await Promise.all([
      query<InfrastructureSpace>(sql, params),
      query<{
        total_spaces: string;
        total_regular_capacity: string;
        total_exam_capacity: string;
        classroom_count: string;
        lab_count: string;
        staff_workstations: string;
        smart_spaces: string;
      }>(
        `SELECT 
          COUNT(*)::text as total_spaces,
          COALESCE(SUM(standard_capacity), 0)::text as total_regular_capacity,
          COALESCE(SUM(exam_capacity), 0)::text as total_exam_capacity,
          COUNT(CASE WHEN space_type = 'classroom' THEN 1 END)::text as classroom_count,
          COUNT(CASE WHEN space_type IN ('science_lab', 'computer_lab') THEN 1 END)::text as lab_count,
          COALESCE(SUM(staff_workstations_count), 0)::text as staff_workstations,
          COUNT(CASE WHEN has_smartboard = true OR has_projector = true THEN 1 END)::text as smart_spaces
        FROM institutional_infrastructure
        WHERE institution_id = $1;`,
        [instId]
      ),
      query<{ building_block: string }>(
        `SELECT DISTINCT building_block FROM institutional_infrastructure WHERE institution_id = $1 ORDER BY building_block ASC;`,
        [instId]
      ),
      query<{ floor_number: string }>(
        `SELECT DISTINCT floor_number FROM institutional_infrastructure WHERE institution_id = $1 ORDER BY floor_number ASC;`,
        [instId]
      ),
    ]);

    const s = summaryRes[0];
    const summary: InfrastructureSummary = {
      totalSpaces: parseInt(s?.total_spaces || '0', 10),
      totalRegularCapacity: parseInt(s?.total_regular_capacity || '0', 10),
      totalExamCapacity: parseInt(s?.total_exam_capacity || '0', 10),
      classroomCount: parseInt(s?.classroom_count || '0', 10),
      labCount: parseInt(s?.lab_count || '0', 10),
      staffWorkstationsCount: parseInt(s?.staff_workstations || '0', 10),
      smartSpacesCount: parseInt(s?.smart_spaces || '0', 10),
    };

    const payload = {
      success: true,
      spaces,
      summary,
      distinctBlocks: blocksRes.map((b) => b.building_block),
      distinctFloors: floorsRes.map((f) => f.floor_number),
    };

    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Error fetching institutional infrastructure:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch infrastructure spaces' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      room_number,
      name,
      space_type = 'classroom',
      building_block = 'Main Building',
      floor_number = 'Ground Floor',
      assigned_grade = null,
      assigned_section = null,
      standard_capacity = 40,
      exam_capacity = 20,
      exam_rows = 5,
      exam_columns = 4,
      has_smartboard = false,
      has_projector = false,
      has_air_conditioning = false,
      has_lab_stations = false,
      lab_workstation_count = 0,
      is_wheelchair_accessible = true,
      has_cctv_surveillance = false,
      staff_workstations_count = 0,
      nearest_restroom_distance_m = null,
      status = 'operational',
      notes = '',
    } = body;

    if (!room_number || !name) {
      return NextResponse.json(
        { success: false, error: 'Room number and name are required' },
        { status: 400 }
      );
    }

    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    const res = await query<InfrastructureSpace>(
      `INSERT INTO institutional_infrastructure (
        institution_id, room_number, name, space_type, building_block, floor_number,
        assigned_grade, assigned_section, standard_capacity, exam_capacity,
        exam_rows, exam_columns, has_smartboard, has_projector, has_air_conditioning,
        has_lab_stations, lab_workstation_count, is_wheelchair_accessible,
        has_cctv_surveillance, staff_workstations_count, nearest_restroom_distance_m,
        status, notes
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18,
        $19, $20, $21, $22, $23
      ) RETURNING *;`,
      [
        instId,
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
      ]
    );

    // Audit log
    await query(
      `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity) VALUES ($1, $2, $3, $4, $5, $6);`,
      [
        'Institutional Admin',
        'admin@institution.edu.in',
        'INFRA_SPACE_CREATED',
        `Room: ${room_number} (${name})`,
        `Provisioned ${space_type} in ${building_block} (${floor_number}), regular cap: ${standard_capacity}, exam cap: ${exam_capacity}`,
        'info',
      ]
    );

    // Invalidate infrastructure cache
    invalidateCache('api_institution_infra_');

    return NextResponse.json({ success: true, space: res[0] });
  } catch (error: any) {
    console.error('Error creating infrastructure space:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create space' },
      { status: 500 }
    );
  }
}
