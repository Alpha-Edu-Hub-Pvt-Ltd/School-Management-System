import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, seating: [], byRoom: {}, totalCount: 0 });
    }

    const { searchParams } = new URL(request.url);
    const examId = searchParams.get('exam_id');
    const roomId = searchParams.get('room_id');
    const classGrade = searchParams.get('class_grade');
    const studentId = searchParams.get('student_id');

    let sql = `
      SELECT s.*, r.name as room_name, r.building, r.floor, r.capacity as room_capacity
      FROM institutional_exam_seating s
      LEFT JOIN institutional_exam_rooms r ON r.id = s.room_id OR (r.room_number = s.room_number AND r.institution_id = s.institution_id)
      WHERE s.institution_id = $1
    `;
    const params: any[] = [instId];

    if (examId) {
      params.push(examId);
      sql += ` AND s.exam_id = $${params.length}`;
    }

    if (roomId) {
      params.push(roomId);
      sql += ` AND (s.room_id::text = $${params.length} OR s.room_number = $${params.length})`;
    }

    if (classGrade) {
      params.push(classGrade);
      sql += ` AND s.class_grade = $${params.length}`;
    }

    if (studentId) {
      params.push(studentId);
      sql += ` AND s.student_id = $${params.length}`;
    }

    sql += ` ORDER BY s.room_number ASC, s.desk_number ASC;`;

    const seating = await query(sql, params);

    const byRoom: Record<string, any[]> = {};
    seating.forEach((seat: any) => {
      const rKey = seat.room_number || 'General';
      if (!byRoom[rKey]) byRoom[rKey] = [];
      byRoom[rKey].push(seat);
    });

    return NextResponse.json({
      success: true,
      seating,
      byRoom,
      totalCount: seating.length,
    });
  } catch (error: any) {
    console.error('Error fetching examination seating:', error);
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
      exam_id,
      room_ids = [],
      target_class_ids = [],
      sections = [],
      pattern = 'alternate_class', // 'alternate_class' | 'alternate_section' | 'sequential'
    } = body;

    if (!exam_id) {
      return NextResponse.json({ success: false, error: 'Exam ID is required' }, { status: 400 });
    }

    const examRes = await query(
      `SELECT * FROM institutional_examinations WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [exam_id, instId]
    );

    if (examRes.length === 0) {
      return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
    }

    const exam = examRes[0];

    // Fetch rooms for this institution
    let examRooms = await query(
      `SELECT * FROM institutional_exam_rooms WHERE institution_id = $1 AND status = 'active' ORDER BY room_number ASC;`,
      [instId]
    );

    if (Array.isArray(room_ids) && room_ids.length > 0) {
      const filtered = examRooms.filter((r: any) => room_ids.includes(r.id) || room_ids.includes(r.room_number));
      if (filtered.length > 0) examRooms = filtered;
    }

    if (examRooms.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No active examination rooms found. Add at least one exam hall first.' },
        { status: 400 }
      );
    }

    // Fetch active students using REAL Supabase columns (full_name, student_code, class_id)
    const targetGrades: string[] = Array.isArray(exam.target_grades) ? exam.target_grades : [];
    const examSections: string[] = Array.isArray(sections) && sections.length > 0
      ? sections
      : (Array.isArray(exam.sections) ? exam.sections : []);
    const allStudents = await query(
      `SELECT id, full_name, student_code, roll_number, class_id, class_grade, section
       FROM institutional_students
       WHERE institution_id = $1 AND status = 'active'
       ORDER BY class_grade ASC, section ASC, roll_number ASC, full_name ASC;`,
      [instId]
    );

    const eligibleStudents = allStudents.filter((s: any) => {
      if (Array.isArray(target_class_ids) && target_class_ids.length > 0) {
        return s.class_id && target_class_ids.includes(s.class_id);
      }
      const gradeMatch =
        targetGrades.length === 0 ||
        targetGrades.some((tg) => tg.toLowerCase() === String(s.class_grade || '').toLowerCase());
      const secMatch =
        examSections.length === 0 ||
        examSections.some((ts) => ts.toUpperCase() === String(s.section || 'A').toUpperCase());
      return gradeMatch && secMatch;
    });

    if (eligibleStudents.length === 0) {
      return NextResponse.json(
        { success: false, error: `No active students found matching target classes (${targetGrades.join(', ') || 'All'}).` },
        { status: 400 }
      );
    }

    // Clear existing seating for this exam before re-generating
    await query(
      `DELETE FROM institutional_exam_seating WHERE exam_id = $1 AND institution_id = $2;`,
      [exam_id, instId]
    );

    // Group students by class or section for interleaving
    const buckets: Record<string, any[]> = {};
    eligibleStudents.forEach((stu: any) => {
      const key =
        pattern === 'alternate_section'
          ? `${stu.class_grade}::${stu.section}`
          : pattern === 'sequential'
          ? 'ALL'
          : stu.class_grade || 'General';
      if (!buckets[key]) buckets[key] = [];
      buckets[key].push(stu);
    });

    const bucketKeys = Object.keys(buckets);
    const placedStudentIds = new Set<string>();
    const createdAssignments: any[] = [];

    for (const room of examRooms) {
      const rowCount = Number(room.row_count) || 5;
      const colCount = Number(room.col_count) || 4;
      const perBench = Number(room.students_per_bench) || 1;
      const maxCap = Math.min(Number(room.capacity) || rowCount * colCount * perBench, rowCount * colCount * perBench);
      let roomAllocated = 0;
      let deskNum = 1;

      for (let r = 1; r <= rowCount; r++) {
        for (let c = 1; c <= colCount; c++) {
          for (let b = 1; b <= perBench; b++) {
            if (roomAllocated >= maxCap) break;

            // Pick next available student from interleaved buckets
            let chosenStudent: any = null;
            const preferredIdx = (r + c + b) % bucketKeys.length;
            for (let offset = 0; offset < bucketKeys.length; offset++) {
              const bk = bucketKeys[(preferredIdx + offset) % bucketKeys.length];
              while (buckets[bk].length > 0 && placedStudentIds.has(buckets[bk][0].id)) {
                buckets[bk].shift();
              }
              if (buckets[bk].length > 0) {
                chosenStudent = buckets[bk].shift();
                break;
              }
            }

            if (!chosenStudent) break;
            placedStudentIds.add(chosenStudent.id);

            const seatLabel = perBench > 1 ? `R${r}-C${c}-S${b}` : `R${r}-C${c}`;
            const seatRes = await query(
              `INSERT INTO institutional_exam_seating (
                institution_id, exam_id, room_id, room_number,
                student_id, student_name, roll_number, admission_number,
                class_grade, section, desk_number, seat_label,
                row_number, col_number, exam_date
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
              RETURNING *;`,
              [
                instId,
                exam.id,
                room.id,
                room.room_number,
                chosenStudent.id,
                chosenStudent.full_name,
                chosenStudent.roll_number || String(deskNum),
                chosenStudent.student_code || '',
                chosenStudent.class_grade,
                chosenStudent.section || 'A',
                deskNum,
                seatLabel,
                r,
                c,
                exam.start_date || null,
              ]
            );

            if (seatRes.length > 0) {
              createdAssignments.push(seatRes[0]);
              roomAllocated++;
            }
          }
          deskNum++;
        }
      }
    }

    invalidateCache('api_institution_exams_');

    return NextResponse.json({
      success: true,
      message: `Allocated seats for ${createdAssignments.length} of ${eligibleStudents.length} eligible students across ${examRooms.length} room(s).`,
      totalAllocatedStudents: createdAssignments.length,
      unseatedCount: eligibleStudents.length - createdAssignments.length,
      assignments: createdAssignments,
    });
  } catch (error: any) {
    console.error('Error generating seating arrangement:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();
    const { id, room_number, desk_number, seat_label } = body;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Seating ID is required.' }, { status: 400 });
    }

    let resolvedRoomId: string | null = null;
    if (room_number) {
      const rRows = await query(
        `SELECT id FROM institutional_exam_rooms WHERE institution_id = $1 AND room_number = $2 LIMIT 1;`,
        [instId, room_number]
      );
      if (rRows[0]) resolvedRoomId = rRows[0].id;
    }

    const updated = await query(
      `UPDATE institutional_exam_seating
       SET room_id = COALESCE($1, room_id),
           room_number = COALESCE($2, room_number),
           desk_number = COALESCE($3, desk_number),
           seat_label = COALESCE($4, seat_label)
       WHERE id = $5 AND institution_id = $6
       RETURNING *;`,
      [resolvedRoomId, room_number || null, desk_number ? Number(desk_number) : null, seat_label || null, id, instId]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: 'Seat record not found.' }, { status: 404 });
    }

    invalidateCache('api_institution_exams_');
    return NextResponse.json({ success: true, seat: updated[0], message: 'Seat updated.' });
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
    const examId = searchParams.get('exam_id');
    if (id) {
      await query(`DELETE FROM institutional_exam_seating WHERE id = $1 AND institution_id = $2;`, [id, instId]);
      invalidateCache('api_institution_exams_');
      return NextResponse.json({ success: true, message: 'Student seat cleared.' });
    }
    if (!examId) {
      return NextResponse.json({ success: false, error: 'exam_id or id is required' }, { status: 400 });
    }
    await query(`DELETE FROM institutional_exam_seating WHERE exam_id = $1 AND institution_id = $2;`, [examId, instId]);
    invalidateCache('api_institution_exams_');
    return NextResponse.json({ success: true, message: 'Seating plan cleared.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
