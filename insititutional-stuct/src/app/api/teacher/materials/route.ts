import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const staffId = searchParams.get('staff_id') || searchParams.get('teacher_id');
    const classGrade = searchParams.get('class_grade') || searchParams.get('grade');
    const section = searchParams.get('section');
    const subject = searchParams.get('subject');

    const tenant = await resolveTenant(request);
    let instId = tenant.id;

    // If teacher ID provided, verify teacher and get their institution
    if (staffId) {
      const staffRes = await query(
        `SELECT id, institution_id, full_name FROM institutional_staff WHERE id::text = $1 OR staff_code = $1 LIMIT 1;`,
        [staffId]
      );
      if (staffRes.length > 0 && !instId) {
        instId = staffRes[0].institution_id;
      }
    }

    if (!instId) {
      // Fallback: get institution from first materials row or default institution
      const firstMat = await query(`SELECT institution_id FROM institutional_study_materials LIMIT 1;`);
      if (firstMat.length > 0) {
        instId = firstMat[0].institution_id;
      } else {
        const firstInst = await query(`SELECT id FROM institutions LIMIT 1;`);
        if (firstInst.length > 0) instId = firstInst[0].id;
      }
    }

    const whereClauses: string[] = ['institution_id = $1'];
    const queryParams: any[] = [instId];

    if (classGrade) {
      queryParams.push(classGrade);
      whereClauses.push(`class_grade = $${queryParams.length}`);
    }

    if (section) {
      queryParams.push(section);
      whereClauses.push(`section = $${queryParams.length}`);
    }

    if (subject) {
      queryParams.push(`%${subject}%`);
      whereClauses.push(`subject ILIKE $${queryParams.length}`);
    }

    if (staffId) {
      queryParams.push(staffId);
      whereClauses.push(`(uploaded_by::text = $${queryParams.length})`);
    }

    const sql = `
      SELECT id, institution_id, uploaded_by, teacher_name, class_grade, section,
             subject, title, description, file_url, file_name, file_size_bytes, file_type,
             created_at, updated_at
      FROM institutional_study_materials
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY created_at DESC;
    `;

    const materials = await query(sql, queryParams);

    return NextResponse.json({
      success: true,
      count: materials.length,
      materials: materials.map((m: any) => ({
        id: m.id,
        title: m.title,
        description: m.description,
        subject: m.subject,
        classGrade: m.class_grade,
        section: m.section,
        targetClass: `${m.class_grade} - Section ${m.section}`,
        fileUrl: m.file_url,
        fileName: m.file_name,
        fileSizeBytes: Number(m.file_size_bytes) || 0,
        fileType: m.file_type || 'application/pdf',
        teacherName: m.teacher_name,
        uploadedBy: m.uploaded_by,
        createdAt: m.created_at,
        updatedAt: m.updated_at,
      })),
    });
  } catch (error: any) {
    console.error('Error fetching study materials:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch courseware materials.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      staff_id,
      teacher_id,
      teacher_name,
      class_grade,
      classGrade,
      section,
      subject,
      title,
      description,
      file_url,
      fileUrl,
      file_name,
      fileName,
      file_size_bytes,
      fileSizeBytes,
      file_type,
      fileType,
    } = body;

    const targetStaffId = staff_id || teacher_id;
    const finalTitle = title?.trim();
    const finalUrl = (file_url || fileUrl)?.trim();
    const finalClassGrade = (class_grade || classGrade || 'Class 10').trim();
    const finalSection = (section || 'A').trim();
    const finalSubject = (subject || 'General').trim();
    const finalFileName = (file_name || fileName || `${finalTitle || 'Document'}.pdf`).trim();
    const finalSizeBytes = Number(file_size_bytes || fileSizeBytes) || 0;
    const finalFileType = file_type || fileType || 'application/pdf';

    if (!finalTitle) {
      return NextResponse.json(
        { success: false, error: 'Document title is required.' },
        { status: 400 }
      );
    }

    if (!finalUrl) {
      return NextResponse.json(
        { success: false, error: 'File URL is required.' },
        { status: 400 }
      );
    }

    // Resolve teacher and institution
    let teacher: any = null;
    if (targetStaffId) {
      const res = await query(
        `SELECT id, institution_id, full_name, email FROM institutional_staff WHERE id::text = $1 OR staff_code = $1 LIMIT 1;`,
        [targetStaffId]
      );
      if (res.length > 0) teacher = res[0];
    }

    if (!teacher) {
      const tenant = await resolveTenant(request);
      const res = await query(
        `SELECT id, institution_id, full_name, email FROM institutional_staff WHERE ($1::uuid IS NULL OR institution_id = $1) LIMIT 1;`,
        [tenant.id || null]
      );
      if (res.length > 0) teacher = res[0];
    }

    if (!teacher) {
      return NextResponse.json(
        { success: false, error: 'Authorizing staff record not found.' },
        { status: 404 }
      );
    }

    const finalTeacherName = teacher_name || teacher.full_name;

    const insertRes = await query(
      `INSERT INTO institutional_study_materials (
        id, institution_id, uploaded_by, teacher_name,
        class_grade, section, subject, title, description,
        file_url, file_name, file_size_bytes, file_type,
        created_at, updated_at
      )
      VALUES (
        gen_random_uuid(), $1, $2, $3,
        $4, $5, $6, $7, $8,
        $9, $10, $11, $12,
        NOW(), NOW()
      )
      RETURNING *;`,
      [
        teacher.institution_id,
        teacher.id,
        finalTeacherName,
        finalClassGrade,
        finalSection,
        finalSubject,
        finalTitle,
        description || null,
        finalUrl,
        finalFileName,
        finalSizeBytes,
        finalFileType,
      ]
    );

    const inserted = insertRes[0];

    // Audit log
    try {
      await query(
        `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'STUDY_MATERIAL_PUBLISHED', 'institutional_study_materials', $3, $4, 'info', NOW());`,
        [
          teacher.full_name,
          teacher.email,
          inserted.id,
          `${teacher.full_name} published course material: "${finalTitle}" for ${finalClassGrade}-${finalSection}`,
        ]
      );
    } catch {}

    return NextResponse.json({
      success: true,
      message: 'Study material successfully published to repository.',
      material: {
        id: inserted.id,
        title: inserted.title,
        description: inserted.description,
        subject: inserted.subject,
        classGrade: inserted.class_grade,
        section: inserted.section,
        targetClass: `${inserted.class_grade} - Section ${inserted.section}`,
        fileUrl: inserted.file_url,
        fileName: inserted.file_name,
        fileSizeBytes: Number(inserted.file_size_bytes) || 0,
        fileType: inserted.file_type,
        teacherName: inserted.teacher_name,
        uploadedBy: inserted.uploaded_by,
        createdAt: inserted.created_at,
      },
    });
  } catch (error: any) {
    console.error('Error publishing study material:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to publish study material.' },
      { status: 500 }
    );
  }
}
