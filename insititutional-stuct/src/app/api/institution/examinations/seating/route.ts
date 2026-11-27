import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant, isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, seating: [] });
    }

    const { searchParams } = new URL(request.url);
    const examId = searchParams.get('exam_id');
    const roomId = searchParams.get('room_id');
    const classGrade = searchParams.get('class_grade');
    const studentId = searchParams.get('student_id');

    let sql = `
      SELECT s.*, r.name as room_name, r.building, r.floor, r.capacity as room_capacity
      FROM institutional_exam_seating s
      LEFT JOIN institutional_exam_rooms r ON r.id = s.room_id OR r.room_number = s.room_number
      WHERE s.institution_id = $1
    `;
    const params: any[] = [instId];

    if (examId) {
      params.push(examId);
      sql += ` AND s.exam_id = $${params.length}`;
    }

    if (roomId) {
      params.push(roomId);
      sql += ` AND (s.room_id = $${params.length} OR s.room_number = $${params.length})`;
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

    // Group seating by room for easy grid visualization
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
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;
    const body = await request.json();

    const {
      exam_id,
      room_allocations = [],
      pattern = 'alternate_class', // 'alternate_class', 'alternate_section', 'alternate_student'
    } = body;

    if (!exam_id) {
      return NextResponse.json({ success: false, error: 'Exam ID is required' }, { status: 400 });
    }

    // Verify examination
    const examRes = await query(
      `SELECT * FROM institutional_examinations WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [exam_id, instId]
    );

    if (examRes.length === 0) {
      return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
    }

    const exam = examRes[0];

    // Clear existing seating for this exam before re-generating
    await query(
      `DELETE FROM institutional_exam_seating WHERE exam_id = $1 AND institution_id = $2;`,
      [exam_id, instId]
    );

    let totalAllocatedStudents = 0;
    const createdAssignments: any[] = [];

    // Fetch all active students for this institution
    const allStudents = await query(
      `SELECT id, first_name, last_name, roll_number, admission_number, class_grade, section 
       FROM institutional_students 
       WHERE institution_id = $1 AND status = 'active'
       ORDER BY class_grade ASC, section ASC, roll_number ASC;`,
      [instId]
    );

    // If room allocations are provided, process room-by-room
    // room_allocations: [{ room_id, room_number, classes: ['Class 9', 'Class 10'], sections: ['A', 'A'] }]
    if (Array.isArray(room_allocations) && room_allocations.length > 0) {
      for (const alloc of room_allocations) {
        const { room_id, room_number, classes = [], sections = [] } = alloc;

        // Fetch room metadata
        const roomMeta = await query(
          `SELECT * FROM institutional_exam_rooms WHERE institution_id = $1 AND (id = $2 OR room_number = $3) LIMIT 1;`,
          [instId, room_id || '00000000-0000-0000-0000-000000000000', room_number]
        ).catch(() => []);

        const capacity = roomMeta[0]?.capacity || 40;
        const rowCount = roomMeta[0]?.row_count || 5;
        const colCount = roomMeta[0]?.col_count || 4;

        // Filter eligible students from the requested classes
        const classAStudents = allStudents.filter(
          (s: any) => s.class_grade === classes[0] && (!sections[0] || s.section === sections[0])
        );
        const classBStudents = classes[1]
          ? allStudents.filter((s: any) => s.class_grade === classes[1] && (!sections[1] || s.section === sections[1]))
          : [];

        let aIndex = 0;
        let bIndex = 0;
        let deskNum = 1;

        for (let r = 1; r <= rowCount; r++) {
          for (let c = 1; c <= colCount; c++) {
            if (deskNum > capacity) break;

            // Checkerboard alternate pattern:
            // (row + col) % 2 === 0 takes Class A, otherwise Class B
            const pickClassA = (r + c) % 2 === 0 || classBStudents.length === 0;

            let chosenStudent: any = null;
            if (pickClassA && aIndex < classAStudents.length) {
              chosenStudent = classAStudents[aIndex++];
            } else if (!pickClassA && bIndex < classBStudents.length) {
              chosenStudent = classBStudents[bIndex++];
            } else if (aIndex < classAStudents.length) {
              chosenStudent = classAStudents[aIndex++];
            } else if (bIndex < classBStudents.length) {
              chosenStudent = classBStudents[bIndex++];
            }

            if (chosenStudent) {
              const seatLabel = `R${r}-C${c}`;
              const fullName = `${chosenStudent.first_name} ${chosenStudent.last_name || ''}`.trim();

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
                  roomMeta[0]?.id || null,
                  room_number,
                  chosenStudent.id,
                  fullName,
                  chosenStudent.roll_number || String(deskNum),
                  chosenStudent.admission_number || '',
                  chosenStudent.class_grade,
                  chosenStudent.section,
                  deskNum,
                  seatLabel,
                  r,
                  c,
                  exam.start_date || null,
                ]
              );

              if (seatRes.length > 0) {
                createdAssignments.push(seatRes[0]);
                totalAllocatedStudents++;
              }
            }

            deskNum++;
          }
        }
      }
    } else {
      // Auto-partition eligible exam classes into available exam halls
      const targetGrades: string[] = Array.isArray(exam.target_grades) ? exam.target_grades : ['Class 10'];
      const examRooms = await query(
        `SELECT * FROM institutional_exam_rooms WHERE institution_id = $1 AND status = 'active' ORDER BY capacity DESC;`,
        [instId]
      );

      const availableRooms = examRooms.length > 0
        ? examRooms
        : [
            { id: null, room_number: 'HALL-A', name: 'Exam Hall A', capacity: 50, row_count: 5, col_count: 5 },
            { id: null, room_number: 'HALL-B', name: 'Exam Hall B', capacity: 40, row_count: 5, col_count: 4 },
          ];

      const eligibleStudents = allStudents.filter((s: any) => targetGrades.includes(s.class_grade));

      // Separate students by class to achieve alternate seating
      const studentsByClass: Record<string, any[]> = {};
      targetGrades.forEach((g) => {
        studentsByClass[g] = eligibleStudents.filter((s: any) => s.class_grade === g);
      });

      const classKeys = Object.keys(studentsByClass).filter((k) => studentsByClass[k].length > 0);
      let classPointer = 0;

      for (const room of availableRooms) {
        const capacity = room.capacity || 40;
        const rowCount = room.row_count || 5;
        const colCount = room.col_count || 4;
        let deskNum = 1;

        for (let r = 1; r <= rowCount; r++) {
          for (let c = 1; c <= colCount; c++) {
            if (deskNum > capacity) break;

            // Pick next class in round-robin to achieve alternate class placement
            let foundStudent: any = null;
            let attempts = 0;

            while (attempts < classKeys.length && !foundStudent) {
              const currentClass = classKeys[(classPointer + (r + c) % classKeys.length) % classKeys.length];
              if (studentsByClass[currentClass] && studentsByClass[currentClass].length > 0) {
                foundStudent = studentsByClass[currentClass].shift();
              }
              attempts++;
            }

            if (!foundStudent) {
              // Try any remaining class
              for (const k of classKeys) {
                if (studentsByClass[k] && studentsByClass[k].length > 0) {
                  foundStudent = studentsByClass[k].shift();
                  break;
                }
              }
            }

            if (foundStudent) {
              const seatLabel = `R${r}-C${c}`;
              const fullName = `${foundStudent.first_name} ${foundStudent.last_name || ''}`.trim();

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
                  room.id || null,
                  room.room_number,
                  foundStudent.id,
                  fullName,
                  foundStudent.roll_number || String(deskNum),
                  foundStudent.admission_number || '',
                  foundStudent.class_grade,
                  foundStudent.section,
                  deskNum,
                  seatLabel,
                  r,
                  c,
                  exam.start_date || null,
                ]
              );

              if (seatRes.length > 0) {
                createdAssignments.push(seatRes[0]);
                totalAllocatedStudents++;
              }
            }

            deskNum++;
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: `Generated conflict-free alternate seating plan for ${totalAllocatedStudents} students across examination halls.`,
      totalAllocatedStudents,
      assignments: createdAssignments,
    });
  } catch (error: any) {
    console.error('Error generating seating arrangement:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
