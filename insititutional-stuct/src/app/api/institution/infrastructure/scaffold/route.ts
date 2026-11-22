import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';
import { invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    // Standard institutional infrastructure template (16 spaces)
    const templateSpaces = [
      // Academic Classrooms
      { room: '101', name: 'Classroom 9-A', type: 'classroom', block: 'Academic Block A', floor: 'Ground Floor', grade: '9', sec: 'A', cap: 40, examCap: 20, rows: 5, cols: 4, smart: true, proj: true, ac: false },
      { room: '102', name: 'Classroom 9-B', type: 'classroom', block: 'Academic Block A', floor: 'Ground Floor', grade: '9', sec: 'B', cap: 40, examCap: 20, rows: 5, cols: 4, smart: true, proj: false, ac: false },
      { room: '201', name: 'Classroom 10-A', type: 'classroom', block: 'Academic Block A', floor: '1st Floor', grade: '10', sec: 'A', cap: 42, examCap: 21, rows: 6, cols: 4, smart: true, proj: true, ac: true },
      { room: '202', name: 'Classroom 10-B', type: 'classroom', block: 'Academic Block A', floor: '1st Floor', grade: '10', sec: 'B', cap: 42, examCap: 21, rows: 6, cols: 4, smart: true, proj: true, ac: false },
      { room: '301', name: 'Classroom 11-Science', type: 'classroom', block: 'Senior Wing', floor: '2nd Floor', grade: '11', sec: 'Sci', cap: 38, examCap: 19, rows: 5, cols: 4, smart: true, proj: true, ac: true },
      { room: '302', name: 'Classroom 12-Science', type: 'classroom', block: 'Senior Wing', floor: '2nd Floor', grade: '12', sec: 'Sci', cap: 38, examCap: 19, rows: 5, cols: 4, smart: true, proj: true, ac: true },

      // STEM & Computer Labs
      { room: 'LAB-PHY-01', name: 'Physics Laboratory', type: 'science_lab', block: 'Science Wing', floor: '1st Floor', grade: null, sec: null, cap: 35, examCap: 18, rows: 4, cols: 4, smart: true, proj: true, ac: true, labStations: 30 },
      { room: 'LAB-CHEM-01', name: 'Chemistry Laboratory', type: 'science_lab', block: 'Science Wing', floor: '1st Floor', grade: null, sec: null, cap: 35, examCap: 18, rows: 4, cols: 4, smart: false, proj: true, ac: false, labStations: 30 },
      { room: 'LAB-COMP-01', name: 'Computer Science & AI Lab', type: 'computer_lab', block: 'Academic Block A', floor: '2nd Floor', grade: null, sec: null, cap: 45, examCap: 25, rows: 5, cols: 5, smart: true, proj: true, ac: true, labStations: 40 },

      // Central Library & Knowledge Center
      { room: 'LIB-MAIN', name: 'Central Academic Library', type: 'library', block: 'Main Building', floor: 'Ground Floor', grade: null, sec: null, cap: 80, examCap: 40, rows: 8, cols: 5, smart: false, proj: true, ac: true },

      // Faculty Hub & Staff Rooms
      { room: 'SR-MATH-SCI', name: 'Mathematics & Science Faculty Hub', type: 'staff_room', block: 'Academic Block A', floor: '1st Floor', grade: null, sec: null, cap: 25, examCap: 0, rows: 0, cols: 0, smart: false, proj: false, ac: true, staffDesks: 18, restroomDist: 15 },
      { room: 'SR-HUM-LANG', name: 'Languages & Humanities Staff Lounge', type: 'staff_room', block: 'Academic Block A', floor: 'Ground Floor', grade: null, sec: null, cap: 20, examCap: 0, rows: 0, cols: 0, smart: false, proj: false, ac: true, staffDesks: 14, restroomDist: 20 },

      // Multi-Purpose Exam & Assembly Hall
      { room: 'AUD-01', name: 'Multi-Purpose Examination Hall', type: 'exam_hall', block: 'Auditorium Complex', floor: 'Ground Floor', grade: null, sec: null, cap: 240, examCap: 120, rows: 12, cols: 10, smart: true, proj: true, ac: true, cctv: true },

      // Amenities & Health
      { room: 'REST-GF-BOYS', name: 'Ground Floor Restroom (Boys)', type: 'restroom', block: 'Academic Block A', floor: 'Ground Floor', grade: null, sec: null, cap: 0, examCap: 0, rows: 0, cols: 0 },
      { room: 'REST-GF-GIRLS', name: 'Ground Floor Restroom (Girls)', type: 'restroom', block: 'Academic Block A', floor: 'Ground Floor', grade: null, sec: null, cap: 0, examCap: 0, rows: 0, cols: 0 },
      { room: 'REST-1F-STAFF', name: 'Faculty Restroom & Washroom', type: 'restroom', block: 'Academic Block A', floor: '1st Floor', grade: null, sec: null, cap: 0, examCap: 0, rows: 0, cols: 0 },
    ];

    const inserted = [];
    for (const s of templateSpaces) {
      const res = await query(
        `INSERT INTO institutional_infrastructure (
          institution_id, room_number, name, space_type, building_block, floor_number,
          assigned_grade, assigned_section, standard_capacity, exam_capacity,
          exam_rows, exam_columns, has_smartboard, has_projector, has_air_conditioning,
          has_lab_stations, lab_workstation_count, staff_workstations_count,
          nearest_restroom_distance_m, has_cctv_surveillance, status
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18,
          $19, $20, 'operational'
        ) RETURNING *;`,
        [
          instId,
          s.room,
          s.name,
          s.type,
          s.block,
          s.floor,
          s.grade || null,
          s.sec || null,
          s.cap,
          s.examCap,
          s.rows,
          s.cols,
          s.smart || false,
          s.proj || false,
          s.ac || false,
          (s.labStations || 0) > 0,
          s.labStations || 0,
          s.staffDesks || 0,
          s.restroomDist || 25,
          Boolean(s.cctv),
        ]
      );
      inserted.push(res[0]);
    }

    // Provision founding core faculty if this institution has 0 teachers
    const staffCheck = await query(
      `SELECT COUNT(*)::int as count FROM institutional_staff WHERE institution_id = $1;`,
      [instId]
    );
    let facultySeeded = 0;

    if (staffCheck[0]?.count === 0) {
      const foundingTeachers = [
        {
          code: 'STF-FAC-001',
          name: 'Dr. Rajesh Kumar',
          email: `rajesh.kumar@${tenant.slug || 'campus'}.edu.in`,
          phone: '+91 98140 12345',
          designation: 'PGT Physics & Science Head',
          dept: 'Science',
          subjects: ['Physics', 'Science'],
        },
        {
          code: 'STF-FAC-002',
          name: 'Riya Sharma',
          email: `riya.sharma@${tenant.slug || 'campus'}.edu.in`,
          phone: '+91 98140 23456',
          designation: 'TGT Senior Mathematics',
          dept: 'Mathematics',
          subjects: ['Mathematics', 'Arithmetic'],
        },
        {
          code: 'STF-FAC-003',
          name: 'Manoj Tiwari',
          email: `manoj.tiwari@${tenant.slug || 'campus'}.edu.in`,
          phone: '+91 98140 34567',
          designation: 'TGT Mathematics',
          dept: 'Mathematics',
          subjects: ['Mathematics', 'Basic Geometry'],
        },
        {
          code: 'STF-FAC-004',
          name: 'Ananya Iyer',
          email: `ananya.iyer@${tenant.slug || 'campus'}.edu.in`,
          phone: '+91 98140 45678',
          designation: 'PGT English Literature',
          dept: 'Languages',
          subjects: ['English', 'Literature'],
        },
        {
          code: 'STF-FAC-005',
          name: 'Vikram Patel',
          email: `vikram.patel@${tenant.slug || 'campus'}.edu.in`,
          phone: '+91 98140 56789',
          designation: 'TGT Social Science & History',
          dept: 'Humanities',
          subjects: ['Social Science', 'History'],
        },
        {
          code: 'STF-FAC-006',
          name: 'Kavita Rao',
          email: `kavita.rao@${tenant.slug || 'campus'}.edu.in`,
          phone: '+91 98140 67890',
          designation: 'TGT Biology & Environmental Studies',
          dept: 'Science',
          subjects: ['Biology', 'Science'],
        },
        {
          code: 'STF-FAC-007',
          name: 'Deepa Mehta',
          email: `deepa.mehta@${tenant.slug || 'campus'}.edu.in`,
          phone: '+91 98140 78901',
          designation: 'TGT Computer Science & AI',
          dept: 'Computer Science',
          subjects: ['Computer Science', 'AI'],
        },
        {
          code: 'STF-FAC-008',
          name: 'Suresh Verma',
          email: `suresh.verma@${tenant.slug || 'campus'}.edu.in`,
          phone: '+91 98140 89012',
          designation: 'Senior Physical Education Coach',
          dept: 'Sports',
          subjects: ['Physical Education'],
        },
      ];

      for (const t of foundingTeachers) {
        await query(
          `INSERT INTO institutional_staff (
            institution_id, staff_code, full_name, email, phone, designation,
            staff_type, department, employment_type, monthly_salary,
            academic_duties, status, created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            'Teacher', $7, 'Full-time', 45000,
            $8::jsonb, 'active', NOW(), NOW()
          );`,
          [
            instId,
            t.code,
            t.name,
            t.email,
            t.phone,
            t.designation,
            t.dept,
            JSON.stringify({
              subjects: t.subjects,
              classes_taught: ['Class 9 - A', 'Class 9 - B', 'Class 10 - A', 'Class 10 - B'],
              periods_per_week: 0,
              weekly_workload_hours: '0 Hours',
              timetable: [],
            }),
          ]
        );
        facultySeeded++;
      }

      await query(
        `UPDATE institutions SET staff_count = (SELECT COUNT(*) FROM institutional_staff WHERE institution_id = $1) WHERE id = $1;`,
        [instId]
      );
    }

    // Invalidate caches
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache('api_institution_data');
    invalidateCache('api_dashboard');

    // Audit log
    try {
      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity) VALUES ($1, $2, $3, $4, $5, $6);`,
        [
          'Institutional Admin',
          tenant.domain || 'admin@institution.edu.in',
          'INFRA_SCAFFOLD_PROVISIONED',
          `Institution: ${tenant.name}`,
          `Scaffolded ${inserted.length} infrastructure spaces and seeded ${facultySeeded} founding academic faculty.`,
          'info',
        ]
      );
    } catch {
      // Audit log non-blocking
    }

    return NextResponse.json({
      success: true,
      message: `Successfully scaffolded ${inserted.length} campus infrastructure spaces${facultySeeded > 0 ? ` and provisioned ${facultySeeded} founding faculty members` : ''}.`,
      count: inserted.length,
      facultySeeded,
    });
  } catch (error: any) {
    console.error('Error scaffolding infrastructure:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Scaffolding failed' },
      { status: 500 }
    );
  }
}
