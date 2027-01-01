import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { withCachedQuery, invalidateCache } from '@/lib/cache';
import { logInstitutionAudit } from '@/lib/audit';
import { ensureCanonicalSubject } from '@/lib/subjects';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

const DEFAULT_EXAM_START_TIME = '09:00 AM';
const DEFAULT_EXAM_END_TIME = '12:00 PM';
const DEFAULT_EXAM_DURATION_MINUTES = 180;

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId, tenant } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        examinations: [],
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
        },
      });
    }

    const url = new URL(request.url);
    const statusParam = (url.searchParams.get('status') || '').trim();
    const phaseParam = (url.searchParams.get('phase') || '').trim();
    const yearParam = (url.searchParams.get('academic_year') || '').trim();
    const classParam = (url.searchParams.get('class_grade') || url.searchParams.get('class') || '').trim();
    const idParam = (url.searchParams.get('id') || '').trim();
    const includeMarks = url.searchParams.get('include_marks') === 'true';

    const cacheKey = `api_institution_exams_${instId}_${statusParam.toLowerCase()}_${phaseParam.toLowerCase()}_${yearParam.toLowerCase()}_${classParam.toLowerCase()}_${idParam}_${includeMarks ? 'm' : 'n'}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 30, async () => {

    let sql = `
      SELECT 
        e.*,
        COALESCE(
          (SELECT COUNT(DISTINCT m.student_id)::int 
           FROM institutional_exam_marks m 
           WHERE m.exam_id = e.id AND m.marks_obtained IS NOT NULL), 
          0
        ) as evaluated_students_count,
        COALESCE(
          (SELECT COUNT(DISTINCT s.id)::int 
           FROM institutional_students s 
           WHERE s.deleted_at IS NULL AND s.institution_id = e.institution_id
             AND s.class_grade = ANY(ARRAY(SELECT jsonb_array_elements_text(e.target_grades)))),
          0
        ) as eligible_students_count,
        COALESCE(
          (SELECT ROUND(AVG(m.percentage), 1) 
           FROM institutional_exam_marks m 
           WHERE m.exam_id = e.id AND m.marks_obtained IS NOT NULL),
          0
        ) as average_score,
        COALESCE(
          (SELECT ROUND(COUNT(CASE WHEN m.is_pass THEN 1 END)::numeric / NULLIF(COUNT(m.id), 0) * 100, 1)
           FROM institutional_exam_marks m 
           WHERE m.exam_id = e.id AND m.marks_obtained IS NOT NULL),
          0
        ) as pass_percentage,
        COALESCE(
          (SELECT COUNT(*)::int FROM institutional_exam_papers p WHERE p.exam_id = e.id),
          0
        ) as total_papers_count,
        COALESCE(
          (SELECT COUNT(DISTINCT p.room_number)::int FROM institutional_exam_papers p WHERE p.exam_id = e.id AND p.room_number IS NOT NULL),
          0
        ) as allocated_rooms_count,
        COALESCE(
          (SELECT COUNT(*)::int FROM institutional_exam_duties d WHERE d.exam_id = e.id),
          0
        ) as total_duties_count,
        COALESCE(
          (SELECT COUNT(*)::int FROM institutional_exam_seating st WHERE st.exam_id = e.id),
          0
        ) as total_seated_students_count,
        COALESCE(
          (SELECT COUNT(*)::int FROM institutional_exam_marks m WHERE m.exam_id = e.id AND m.status = 'draft'),
          0
        ) as draft_marks_count,
        COALESCE(
          (SELECT COUNT(*)::int FROM institutional_exam_marks m WHERE m.exam_id = e.id AND m.status = 'submitted'),
          0
        ) as submitted_marks_count,
        COALESCE(
          (SELECT COUNT(*)::int FROM institutional_exam_marks m WHERE m.exam_id = e.id AND m.status = 'published'),
          0
        ) as published_marks_count
      FROM institutional_examinations e
      WHERE e.institution_id = $1
    `;
    const params: any[] = [instId];

    // Safe, case-insensitive filter matching that NEVER filters out data when 'all' is passed
    if (idParam) {
      params.push(idParam);
      sql += ` AND e.id = $${params.length}`;
    }

    if (statusParam && statusParam.toLowerCase() !== 'all') {
      params.push(statusParam);
      sql += ` AND LOWER(e.status) = LOWER($${params.length})`;
    } else {
      sql += ` AND LOWER(COALESCE(e.status, 'Draft')) <> 'archived'`;
    }

    if (phaseParam && phaseParam.toLowerCase() !== 'all') {
      params.push(phaseParam);
      sql += ` AND LOWER(e.phase) = LOWER($${params.length})`;
    }

    if (yearParam && yearParam.toLowerCase() !== 'all') {
      params.push(yearParam);
      sql += ` AND LOWER(e.academic_year) = LOWER($${params.length})`;
    }

    if (classParam && classParam.toLowerCase() !== 'all') {
      params.push(`%${classParam}%`);
      sql += ` AND e.target_grades::text ILIKE $${params.length}`;
    }

    sql += ` ORDER BY e.created_at DESC;`;

    const exams = await query(sql, params);

    // Fetch associated papers for these examinations concurrently
    const examIds = exams.map((ex: any) => ex.id);
    let papersByExam: Record<string, any[]> = {};

    if (examIds.length > 0) {
      const papers = await query(
        `SELECT * FROM institutional_exam_papers 
         WHERE exam_id = ANY($1::uuid[])
         ORDER BY exam_date ASC, start_time ASC;`,
        [examIds]
      );

      papers.forEach((p: any) => {
        if (!papersByExam[p.exam_id]) papersByExam[p.exam_id] = [];
        papersByExam[p.exam_id].push(p);
      });
    }

    // Attach papers and calculate summary statistics
    const enrichedExams = exams.map((ex: any) => ({
      ...ex,
      papers: papersByExam[ex.id] || [],
    }));

    // Concurrently fetch duties, available classes, sections, classrooms, faculty, grading scales, and class curricula
    const [duties, classRows, secRows, classroomRows, subRows, facultyRows, gradingScales, classSubjectRows, subjectsCatalog] = await Promise.all([
      query(
        `SELECT d.*, e.title as exam_title, e.phase as exam_phase,
                s.full_name as verified_staff_name, s.staff_code, s.designation
         FROM institutional_exam_duties d
         LEFT JOIN institutional_examinations e ON e.id = d.exam_id
         LEFT JOIN institutional_staff s ON s.id = d.staff_id
         WHERE d.institution_id = $1
         ORDER BY d.exam_date ASC, d.start_time ASC;`,
        [instId]
      ),
      query(
        `SELECT DISTINCT class_grade FROM institutional_students 
         WHERE deleted_at IS NULL AND institution_id = $1 AND class_grade IS NOT NULL AND TRIM(class_grade) != ''
         ORDER BY class_grade ASC;`,
        [instId]
      ),
      query(
        `SELECT DISTINCT section FROM institutional_students 
         WHERE deleted_at IS NULL AND institution_id = $1 AND section IS NOT NULL AND TRIM(section) != ''
         ORDER BY section ASC;`,
        [instId]
      ),
      query(
        `SELECT c.id, c.class_grade as assigned_grade, c.section as assigned_section,
                c.class_label, c.room_number, c.homeroom_teacher_id, c.subjects,
                (SELECT COUNT(*)::int FROM institutional_students st WHERE st.deleted_at IS NULL AND st.class_id = c.id AND st.status = 'active') as student_count
         FROM institutional_classes c
         WHERE c.institution_id = $1 AND c.is_active = true
         ORDER BY c.class_grade ASC, c.section ASC;`,
        [instId]
      ),
      query(
        `SELECT DISTINCT subject FROM institutional_timetable_master 
         WHERE institution_id = $1 AND subject IS NOT NULL AND TRIM(subject) != ''
         ORDER BY subject ASC;`,
        [instId]
      ),
      query(
        `SELECT id, staff_code, full_name, email, designation, department, staff_type, academic_duties FROM institutional_staff 
         WHERE institution_id = $1 AND status = 'active'
         ORDER BY full_name ASC;`,
        [instId]
      ),
      query(
        `SELECT id, scale_name, is_default, pass_percentage FROM institutional_grading_scales
         WHERE institution_id = $1
         ORDER BY is_default DESC, created_at DESC;`,
        [instId]
      ),
      query(
        `SELECT cs.id, cs.class_id, cs.subject_id, cs.max_marks, cs.passing_marks,
                s.name as subject_name, s.code as subject_code
         FROM institutional_class_subjects cs
         JOIN institutional_subjects s ON s.id = cs.subject_id
         WHERE cs.institution_id = $1
         ORDER BY s.name ASC;`,
        [instId]
      ),
      query(
        `SELECT id, name, code, category, default_max_marks, default_passing_marks
         FROM institutional_subjects
         WHERE institution_id = $1 AND is_active = true
         ORDER BY name ASC;`,
        [instId]
      ),
    ]);

    const classSet = new Set<string>();
    const secSet = new Set<string>();
    if ((classroomRows as any[]).length > 0) {
      (classroomRows as any[]).forEach((r) => {
        if (r.assigned_grade) classSet.add(String(r.assigned_grade).trim());
        if (r.assigned_section) secSet.add(String(r.assigned_section).trim().toUpperCase());
      });
    } else {
      (classRows as any[]).forEach((r) => r.class_grade && classSet.add(r.class_grade));
      (secRows as any[]).forEach((r) => r.section && secSet.add(r.section));
    }
    const dynamicClasses = Array.from(classSet).sort();
    const dynamicSections = Array.from(secSet).sort();

    const dynamicSubjects = (subRows as any[]).map((r: any) => r.subject).filter(Boolean);

    // Calculate aggregated dashboard metrics
    const stats = {
      totalExams: enrichedExams.length,
      upcomingCount: enrichedExams.filter((e: any) => ['Scheduled', 'Ongoing'].includes(e.status)).length,
      ongoingCount: enrichedExams.filter((e: any) => e.status === 'Ongoing').length,
      evaluatingCount: enrichedExams.filter((e: any) => ['Completed', 'Evaluating', 'Under Evaluation', 'Marks Entry'].includes(e.status)).length,
      completedCount: enrichedExams.filter((e: any) => ['Completed', 'Published', 'Results Published'].includes(e.status)).length,
      draftCount: enrichedExams.filter((e: any) => e.status === 'Draft').length,
      publishedCount: enrichedExams.filter((e: any) => ['Published', 'Results Published'].includes(e.status)).length,
      totalPapers: enrichedExams.reduce((acc: number, e: any) => acc + (e.total_papers_count || 0), 0),
      totalDuties: duties ? duties.length : enrichedExams.reduce((acc: number, e: any) => acc + (e.total_duties_count || 0), 0),
      totalSeated: enrichedExams.reduce((acc: number, e: any) => acc + (e.total_seated_students_count || 0), 0),
    };

    let examMarks: any[] = [];
    if (includeMarks && idParam && isValidUUID(idParam)) {
      examMarks = await query(
        `SELECT * FROM institutional_exam_marks
         WHERE exam_id = $1 AND institution_id = $2
         ORDER BY class_grade ASC, section ASC, student_name ASC, subject ASC;`,
        [idParam, instId]
      );
    }

    return {
      success: true,
      institution: tenant,
      examinations: enrichedExams,
      totalCount: enrichedExams.length,
      duties: duties || [],
      marks: examMarks,
      classConfigs: classroomRows || [],
      classSubjects: classSubjectRows || [],
      subjectsCatalog: subjectsCatalog || [],
      availableClasses: dynamicClasses.length > 0 ? dynamicClasses : null,
      availableSections: dynamicSections.length > 0 ? dynamicSections : null,
      availableSubjects: dynamicSubjects.length > 0 ? dynamicSubjects : null,
      faculty: facultyRows || [],
      gradingScales: gradingScales || [],
      stats,
    };
    });

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': hit ? 'HIT' : 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Error fetching examinations:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch examinations' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();

    let {
      title,
      academic_year,
      phase,
      target_class_ids = [],
      target_grades = [],
      sections,
      section_mapping = {},
      subjects = [],
      per_class_subjects = null,
      papers = [],
      weightage,
      grading_scale_name,
      start_date,
      end_date,
      instructions = '',
      status = 'Scheduled',
      use_class_curricula = true,
      auto_generate_papers = true,
      created_by,
    } = body;

    if (!title || !title.trim() || !academic_year || !phase || weightage == null || !grading_scale_name) {
      return NextResponse.json({ success: false, error: 'Examination title, academic year, phase, weightage and grading scale are required.' }, { status: 400 });
    }

    const resolvedActorName = String(
      created_by || auth.actor.name || auth.actor.email || 'Institution Admin'
    ).trim();

    // Load canonical classes & their mapped subjects upfront so per-class subjects drive exam papers accurately
    const instClasses = await query(
      `SELECT id, class_grade, section, subjects FROM institutional_classes WHERE institution_id = $1 AND is_active = true;`,
      [instId]
    );

    // If target_class_ids provided, derive exact target_grades, sections, and section_mapping from canonical classes
    if (Array.isArray(target_class_ids) && target_class_ids.length > 0) {
      const matched = instClasses.filter((c: any) => target_class_ids.includes(c.id));
      if (matched.length > 0) {
        const gradeSet = new Set<string>();
        const secSet = new Set<string>();
        const derivedMap: Record<string, string[]> = {};
        for (const c of matched) {
          const g = String(c.class_grade || '').trim();
          const s = String(c.section || '').trim().toUpperCase();
          gradeSet.add(g);
          secSet.add(s);
          if (!derivedMap[g]) derivedMap[g] = [];
          if (!derivedMap[g].includes(s)) derivedMap[g].push(s);
        }
        target_grades = Array.from(gradeSet);
        sections = Array.from(secSet);
        section_mapping = derivedMap;
      }
    }

    if (!Array.isArray(target_grades) || target_grades.length === 0) {
      return NextResponse.json({ success: false, error: 'At least one target class must be selected' }, { status: 400 });
    }

    if (!Array.isArray(sections) || sections.length === 0) {
      return NextResponse.json({ success: false, error: 'At least one section must be selected' }, { status: 400 });
    }
    const classSubjectRowsAll = await query(
      `SELECT cs.class_id, cs.subject_id, cs.max_marks, cs.passing_marks, s.name as subject_name, s.code as subject_code
       FROM institutional_class_subjects cs
       JOIN institutional_subjects s ON s.id = cs.subject_id
       WHERE cs.institution_id = $1
       ORDER BY s.name ASC;`,
      [instId]
    );

    const classSubjectsByClassId = new Map<string, any[]>();
    classSubjectRowsAll.forEach((cs: any) => {
      if (!classSubjectsByClassId.has(cs.class_id)) classSubjectsByClassId.set(cs.class_id, []);
      classSubjectsByClassId.get(cs.class_id)!.push(cs);
    });

    const resolveExamClassObj = (g: string, sec: string): any | null => {
      const ng = String(g || '').replace(/^Class\s*/i, '').trim().toLowerCase();
      const ns = String(sec || 'A').trim().toUpperCase();
      return (
        instClasses.find(
          (c: any) =>
            String(c.class_grade || '').replace(/^Class\s*/i, '').trim().toLowerCase() === ng &&
            String(c.section || 'A').trim().toUpperCase() === ns
        ) || null
      );
    };
    const resolveExamClassId = (g: string, sec: string): string | null => resolveExamClassObj(g, sec)?.id || null;

    let normalizedSubjects: any[] = Array.isArray(subjects)
      ? subjects
          .map((sub: any) => {
            if (typeof sub === 'string') {
              const nm = sub.trim();
              if (!nm) return null;
              return { name: nm, code: nm.slice(0, 4).toUpperCase(), max_marks: null, passing_marks: null };
            }
            const nm = String(sub?.name || '').trim();
            if (!nm) return null;
            return {
              subject_id: sub?.subject_id || null,
              name: nm,
              code: String(sub?.code || nm.slice(0, 4).toUpperCase()).trim(),
              max_marks: sub?.max_marks != null && sub.max_marks !== '' ? Number(sub.max_marks) : null,
              passing_marks: sub?.passing_marks != null && sub.passing_marks !== '' ? Number(sub.passing_marks) : null,
            };
          })
          .filter(Boolean)
      : [];

    // Resolve canonical subject_ids for manually supplied subjects
    for (const ns of normalizedSubjects) {
      const resolved = await ensureCanonicalSubject(instId, {
        subject_id: ns.subject_id,
        name: ns.name,
        code: ns.code,
        max_marks: ns.max_marks,
        passing_marks: ns.passing_marks,
      });
      if (resolved) {
        ns.subject_id = resolved.id;
        ns.name = resolved.name;
        ns.code = resolved.code;
      }
    }

    // Synthesize per-class subjects: explicit per_class_subjects[class_id] takes top priority,
    // then mapped institutional_class_subjects when use_class_curricula is enabled.
    const perClassCurriculumMap = new Map<string, any[]>();
    for (const grade of target_grades) {
      const gradeSections = (section_mapping && section_mapping[grade]) || sections || [];
      for (const sec of gradeSections) {
        const cObj = resolveExamClassObj(grade, sec);
        if (!cObj) continue;

        const explicitList =
          per_class_subjects && typeof per_class_subjects === 'object' && Array.isArray(per_class_subjects[cObj.id])
            ? per_class_subjects[cObj.id]
            : null;

        if (explicitList) {
          const cleanExplicit: any[] = [];
          for (const item of explicitList) {
            const nm = String(item?.name || '').trim();
            if (!nm) continue;
            const resolved = await ensureCanonicalSubject(instId, {
              subject_id: item?.subject_id || null,
              name: nm,
              code: item?.code || nm.slice(0, 4).toUpperCase(),
              max_marks: item?.max_marks != null && item.max_marks !== '' ? Number(item.max_marks) : null,
              passing_marks: item?.passing_marks != null && item.passing_marks !== '' ? Number(item.passing_marks) : null,
            });
            cleanExplicit.push({
              subject_id: resolved?.id || item?.subject_id || null,
              name: resolved?.name || nm,
              code: resolved?.code || String(item?.code || nm.slice(0, 4).toUpperCase()),
              max_marks: item?.max_marks != null && item.max_marks !== '' ? Number(item.max_marks) : null,
              passing_marks: item?.passing_marks != null && item.passing_marks !== '' ? Number(item.passing_marks) : null,
              exam_mode: item?.exam_mode || 'Written',
            });
          }
          perClassCurriculumMap.set(`${grade}::${sec}`, cleanExplicit);
          continue;
        }

        if (use_class_curricula) {
          const mapped = classSubjectsByClassId.get(cObj.id) || [];
          if (mapped.length > 0) {
            perClassCurriculumMap.set(`${grade}::${sec}`, mapped.map((m: any) => ({
              subject_id: m.subject_id,
              name: m.subject_name,
              code: m.subject_code,
              max_marks: m.max_marks ?? null,
              passing_marks: m.passing_marks ?? null,
            })));
          }
        }
      }
    }

    if (normalizedSubjects.length === 0 && perClassCurriculumMap.size > 0) {
      const unionBySubId = new Map<string, any>();
      perClassCurriculumMap.forEach((arr) => {
        arr.forEach((item) => {
          if (!unionBySubId.has(item.name.toLowerCase())) unionBySubId.set(item.name.toLowerCase(), item);
        });
      });
      normalizedSubjects = Array.from(unionBySubId.values());
    }

    if (status !== 'Draft') {
      if (!start_date || !end_date) {
        return NextResponse.json(
          { success: false, error: 'Start Date and End Date are required when scheduling an examination.' },
          { status: 400 }
        );
      }
      if (new Date(end_date) < new Date(start_date)) {
        return NextResponse.json(
          { success: false, error: 'End Date cannot be earlier than Start Date.' },
          { status: 400 }
        );
      }
      if (normalizedSubjects.length === 0 && (!Array.isArray(papers) || papers.length === 0)) {
        return NextResponse.json(
          { success: false, error: 'Map subjects in Class Academics or add at least one subject before scheduling.' },
          { status: 400 }
        );
      }
    }

    // Determine implied academic term from the chosen examination phase (no redundant selector box)
    let derivedTerm = 'Term 1';
    const lowerPhase = phase.toLowerCase();
    if (lowerPhase.includes('annual') || lowerPhase.includes('final') || lowerPhase.includes('pre-board')) {
      derivedTerm = 'Term 2 / Annual';
    } else if (lowerPhase.includes('half-yearly') || lowerPhase.includes('mid-term')) {
      derivedTerm = 'Term 1 Midterm';
    } else if (lowerPhase.includes('unit test') || lowerPhase.includes('periodic')) {
      derivedTerm = 'Continuous Assessment';
    }

    // Insert master examination record
    const insertResult = await query(
      `
      INSERT INTO institutional_examinations (
        institution_id, title, academic_year, term, phase,
        target_grades, sections, subjects, weightage,
        grading_scale_name, status, start_date, end_date,
        published_at, instructions, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *;
      `,
      [
        instId,
        title.trim(),
        academic_year,
        derivedTerm,
        phase,
        JSON.stringify(target_grades),
        JSON.stringify(sections),
        JSON.stringify(normalizedSubjects),
        weightage,
        grading_scale_name,
        status,
        start_date || null,
        end_date || null,
        status === 'Published' ? new Date().toISOString() : null,
        instructions || '',
        resolvedActorName,
      ]
    );

    const exam = insertResult[0];

    // Insert scheduled subject papers across selected classes and sections
    const createdPapers: any[] = [];
    if (Array.isArray(papers) && papers.length > 0) {
      for (const p of papers) {
        const pGrade = p.class_grade || target_grades[0];
        const pSec = p.section || 'A';
        const pClassId = p.class_id || resolveExamClassId(pGrade, pSec);
        const resolvedSub = await ensureCanonicalSubject(instId, { subject_id: p.subject_id, name: p.subject });
        const canonicalSubName = resolvedSub?.name || p.subject || 'General Assessment';
        const pStartTime = String(p.start_time || '').trim() || DEFAULT_EXAM_START_TIME;
        const pEndTime = String(p.end_time || '').trim() || DEFAULT_EXAM_END_TIME;
        const pDuration =
          p.duration_minutes != null && Number.isFinite(Number(p.duration_minutes))
            ? Number(p.duration_minutes)
            : DEFAULT_EXAM_DURATION_MINUTES;

        const paperRes = await query(
          `
          INSERT INTO institutional_exam_papers (
            institution_id, exam_id, class_id, class_grade, section, subject, subject_id,
            paper_code, exam_date, start_time, end_time, duration_minutes,
            max_marks, passing_marks, exam_mode, room_number,
            invigilator_id, invigilator_name, status
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
          RETURNING *;
          `,
          [
            instId,
            exam.id,
            pClassId,
            pGrade,
            pSec,
            canonicalSubName,
            resolvedSub?.id || null,
            p.paper_code || `${canonicalSubName.slice(0, 4).toUpperCase()}-${p.class_grade || ''}`,
            p.exam_date || start_date || new Date().toISOString().slice(0, 10),
            pStartTime,
            pEndTime,
            pDuration,
            p.max_marks != null ? Number(p.max_marks) : 100,
            p.passing_marks != null ? Number(p.passing_marks) : 33,
            p.exam_mode || 'Written',
            p.room_number || null,
            p.invigilator_id || null,
            p.invigilator_name || null,
            status === 'Published' ? 'Published' : 'Scheduled',
          ]
        );

        if (paperRes.length > 0) {
          createdPapers.push(paperRes[0]);

          // ONLY insert into institutional_exam_duties when a REAL staff_id UUID from institutional_staff is assigned (never 00000000-...)
          const validStaffId =
            p.invigilator_id &&
            isValidUUID(p.invigilator_id) &&
            p.invigilator_id !== '00000000-0000-0000-0000-000000000000';

          if (validStaffId) {
            await query(
              `
              INSERT INTO institutional_exam_duties (
                institution_id, exam_id, paper_id, staff_id, staff_name,
                role, room_number, exam_date, start_time, end_time, status
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Assigned');
              `,
              [
                instId,
                exam.id,
                paperRes[0].id,
                p.invigilator_id,
                p.invigilator_name || 'Faculty',
                'Room Invigilator',
                p.room_number || null,
                p.exam_date || start_date || new Date().toISOString().slice(0, 10),
                pStartTime,
                pEndTime,
              ]
            ).catch(() => {});
          }
        }
      }
    } else if (auto_generate_papers !== false && (normalizedSubjects.length > 0 || perClassCurriculumMap.size > 0)) {
      // Auto-schedule per-class papers using each class's mapped curriculum when present, or the exam subjects list
      for (const grade of target_grades) {
        const gradeSections = (section_mapping && section_mapping[grade]) || sections || ['A'];
        for (const sec of gradeSections) {
          const classSubs = perClassCurriculumMap.get(`${grade}::${sec}`) || normalizedSubjects;
          for (let i = 0; i < classSubs.length; i++) {
            const sub = classSubs[i];
            const subName = typeof sub === 'string' ? sub : (sub.name || 'Subject');
            const subCode = typeof sub === 'string'
              ? `${subName.slice(0, 3).toUpperCase()}-${grade.replace(/\D/g, '') || grade}`
              : (sub.code || `${subName.slice(0, 3).toUpperCase()}-${grade.replace(/\D/g, '') || grade}`);

            const baseDate = start_date ? new Date(start_date) : new Date();
            const examDate = new Date(baseDate);
            examDate.setDate(baseDate.getDate() + i * 2);
            const dateStr = examDate.toISOString().slice(0, 10);

            const pClassId = resolveExamClassId(grade, sec);
            const resolvedSub = await ensureCanonicalSubject(instId, { subject_id: sub.subject_id, name: subName, code: subCode });
            const paperRes = await query(
              `
              INSERT INTO institutional_exam_papers (
                institution_id, exam_id, class_id, class_grade, section, subject, subject_id,
                paper_code, exam_date, start_time, end_time, duration_minutes,
                max_marks, passing_marks, exam_mode, status
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
              RETURNING *;
              `,
              [
                instId,
                exam.id,
                pClassId,
                grade,
                sec,
                resolvedSub?.name || subName,
                resolvedSub?.id || sub.subject_id || null,
                subCode,
                dateStr,
                String(sub.start_time || '').trim() || DEFAULT_EXAM_START_TIME,
                String(sub.end_time || '').trim() || DEFAULT_EXAM_END_TIME,
                sub.duration_minutes != null ? Number(sub.duration_minutes) : DEFAULT_EXAM_DURATION_MINUTES,
                sub.max_marks != null ? Number(sub.max_marks) : 100,
                sub.passing_marks != null ? Number(sub.passing_marks) : 33,
                sub.exam_mode || 'Written',
                status === 'Published' ? 'Published' : 'Scheduled',
              ]
            );

            if (paperRes.length > 0) {
              createdPapers.push(paperRes[0]);
            }
          }
        }
      }
    }

    // Log audit trail
    await query(
      `
      INSERT INTO institutional_result_audits (
        institution_id, exam_id, action, actor_name, actor_role, details
      )
      VALUES ($1, $2, 'EXAM_CREATED', $3, $4, $5);
      `,
      [
        instId,
        exam.id,
        resolvedActorName,
        auth.actor.role,
        `Examination "${exam.title}" created with phase ${phase} for classes: ${target_grades.join(', ')} with ${createdPapers.length} scheduled papers.`,
      ]
    );

    invalidateCache('api_institution_exams_');
    invalidateCache('api_institution_results_');
    invalidateCache('api_teacher_');
    invalidateCache(`api_student_examinations_${instId}`);
    invalidateCache(`api_mobile_bundle_student_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);

    void dispatchInstitutionalPush({
      institutionId: instId,
      title: `Exam Scheduled: ${exam.title}`,
      body: `${phase} datesheet is live (${createdPapers.length} papers).`,
      category: 'exam',
      targetRoles: ['STUDENT'],
      route: '/(student)/(tabs)/examination',
      data: { examId: exam.id },
    });

    return NextResponse.json({
      success: true,
      examination: {
        ...exam,
        papers: createdPapers,
      },
      message: `Examination "${exam.title}" successfully scheduled with ${createdPapers.length} subject papers.`,
    });
  } catch (error: any) {
    console.error('Error creating examination:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create examination' },
      { status: getHttpErrorStatus(error) }
    );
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
      status,
      title,
      phase,
      academic_year,
      start_date,
      end_date,
      instructions,
      target_grades,
      sections,
      subjects,
      grading_scale_name,
      weightage,
      is_locked,
      publish_marks,
      papers,
      actor_name = null,
    } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Exam ID is required' }, { status: 400 });
    }

    const resolvedActorName = String(
      actor_name || auth.actor.name || auth.actor.email || 'Institution Admin'
    ).trim();

    // Admin mark moderation action (respects is_locked)
    if (body.action === 'moderate_mark') {
      const { mark_id, marks_obtained, remarks, mark_status } = body;
      if (!mark_id || !isValidUUID(mark_id)) {
        return NextResponse.json({ success: false, error: 'Valid mark_id is required.' }, { status: 400 });
      }
      const lockCheck = await query(
        `SELECT is_locked FROM institutional_examinations WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [id, instId]
      );
      if (lockCheck[0]?.is_locked) {
        return NextResponse.json(
          { success: false, error: 'Examination is locked. Unlock it before moderating marks.' },
          { status: 423 }
        );
      }
      const existingMark = await query(
        `SELECT id, max_marks, passing_marks FROM institutional_exam_marks WHERE id = $1 AND exam_id = $2 AND institution_id = $3 LIMIT 1;`,
        [mark_id, id, instId]
      );
      if (existingMark.length === 0) {
        return NextResponse.json({ success: false, error: 'Mark record not found.' }, { status: 404 });
      }
      const maxM = Number(existingMark[0].max_marks);
      const passM = Number(existingMark[0].passing_marks);
      if (!Number.isFinite(maxM) || maxM <= 0 || !Number.isFinite(passM) || passM < 0) {
        return NextResponse.json({ success: false, error: 'Maximum and passing marks are not configured for this record.' }, { status: 409 });
      }
      const nextObtained = marks_obtained !== undefined ? Math.max(0, Math.min(maxM, Number(marks_obtained))) : null;
      const pct = nextObtained !== null ? Math.round((nextObtained / maxM) * 1000) / 10 : null;
      const isPass = nextObtained !== null ? nextObtained >= passM : null;

      const updatedMark = await query(
        `UPDATE institutional_exam_marks
         SET marks_obtained = COALESCE($1, marks_obtained),
             percentage = COALESCE($2, percentage),
             is_pass = COALESCE($3, is_pass),
             remarks = COALESCE($4, remarks),
             status = COALESCE($5, status),
             updated_at = NOW()
         WHERE id = $6 AND institution_id = $7
         RETURNING *;`,
        [nextObtained, pct, isPass, remarks !== undefined ? remarks : null, mark_status || null, mark_id, instId]
      );

      invalidateCache('api_institution_exams_');
      invalidateCache('api_institution_results_');
      invalidateCache(`api_student_examinations_${instId}`);
      invalidateCache(`api_mobile_bundle_student_${instId}`);
      return NextResponse.json({ success: true, mark: updatedMark[0], message: 'Student mark updated.' });
    }

    if (status && status !== 'Draft') {
      const existingRows = await query(
        `SELECT start_date, end_date, target_grades, sections, subjects FROM institutional_examinations WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [id, instId]
      );
      if (existingRows.length === 0) {
        return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
      }
      const ex = existingRows[0];
      const effStart = start_date !== undefined ? start_date : ex.start_date;
      const effEnd = end_date !== undefined ? end_date : ex.end_date;
      const effGrades = target_grades !== undefined ? target_grades : ex.target_grades;
      const effSections = sections !== undefined ? sections : ex.sections;
      const effSubjects = subjects !== undefined ? subjects : ex.subjects;

      if (!effStart || !effEnd) {
        return NextResponse.json(
          { success: false, error: 'Set Start Date and End Date before advancing out of Draft.' },
          { status: 400 }
        );
      }
      if (!Array.isArray(effGrades) || effGrades.length === 0 || !Array.isArray(effSections) || effSections.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Target classes and sections are required before scheduling.' },
          { status: 400 }
        );
      }
      if (!Array.isArray(effSubjects) || effSubjects.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Configure at least one subject (name, max marks, passing marks) before scheduling.' },
          { status: 400 }
        );
      }
    }

    let updateFields: string[] = ['updated_at = NOW()'];
    let params: any[] = [id, instId];

    if (status) {
      params.push(status);
      updateFields.push(`status = $${params.length}`);
      if (status === 'Published' || status === 'Results Published') {
        updateFields.push(`published_at = NOW()`);
      }
    }

    if (title) {
      params.push(title.trim());
      updateFields.push(`title = $${params.length}`);
    }

    if (phase) {
      params.push(phase.trim());
      updateFields.push(`phase = $${params.length}`);
    }

    if (academic_year) {
      params.push(academic_year.trim());
      updateFields.push(`academic_year = $${params.length}`);
    }

    if (start_date !== undefined) {
      params.push(start_date || null);
      updateFields.push(`start_date = $${params.length}`);
    }

    if (end_date !== undefined) {
      params.push(end_date || null);
      updateFields.push(`end_date = $${params.length}`);
    }

    if (instructions !== undefined) {
      params.push(instructions);
      updateFields.push(`instructions = $${params.length}`);
    }

    if (target_grades) {
      params.push(JSON.stringify(target_grades));
      updateFields.push(`target_grades = $${params.length}::jsonb`);
    }

    if (sections) {
      params.push(JSON.stringify(sections));
      updateFields.push(`sections = $${params.length}::jsonb`);
    }

    if (subjects !== undefined) {
      const normalizedSubjects = Array.isArray(subjects)
        ? subjects
            .map((sub: any) =>
              typeof sub === 'string'
                ? { name: sub.trim(), code: sub.trim().slice(0, 4).toUpperCase(), max_marks: null, passing_marks: null }
                : {
                    name: String(sub?.name || '').trim(),
                    code: String(sub?.code || String(sub?.name || 'SUB').slice(0, 4).toUpperCase()).trim(),
                    max_marks: sub?.max_marks != null && sub.max_marks !== '' ? Number(sub.max_marks) : null,
                    passing_marks: sub?.passing_marks != null && sub.passing_marks !== '' ? Number(sub.passing_marks) : null,
                  }
            )
            .filter((s: any) => s.name)
        : [];
      params.push(JSON.stringify(normalizedSubjects));
      updateFields.push(`subjects = $${params.length}::jsonb`);
    }

    if (grading_scale_name !== undefined) {
      params.push(grading_scale_name);
      updateFields.push(`grading_scale_name = $${params.length}`);
    }

    if (weightage !== undefined) {
      params.push(Number(weightage));
      updateFields.push(`weightage = $${params.length}`);
    }

    if (typeof is_locked === 'boolean') {
      params.push(is_locked);
      updateFields.push(`is_locked = $${params.length}`);
    }

    const updateQuery = `
      UPDATE institutional_examinations
      SET ${updateFields.join(', ')}
      WHERE id = $1 AND institution_id = $2
      RETURNING *;
    `;

    const result = await query(updateQuery, params);

    if (result.length === 0) {
      return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
    }

    const updatedExam = result[0];

    // If status changed to Published or publish_marks is true, mark papers & marks published cleanly
    if (status === 'Published' || status === 'Results Published' || publish_marks) {
      await query(
        `UPDATE institutional_exam_papers
         SET status = 'Published', updated_at = NOW()
         WHERE exam_id = $1 AND institution_id = $2;`,
        [id, instId]
      ).catch(() => {});
      if (publish_marks || status === 'Published' || status === 'Results Published') {
        await query(
          `UPDATE institutional_exam_marks
           SET status = 'published', updated_at = NOW()
           WHERE exam_id = $1 AND institution_id = $2;`,
          [id, instId]
        ).catch(() => {});
      }
    }

    // Update or insert papers if supplied
    if (Array.isArray(papers) && papers.length > 0) {
      for (const p of papers) {
        if (p.id) {
          await query(
            `UPDATE institutional_exam_papers
             SET exam_date = COALESCE($1, exam_date),
                 start_time = COALESCE($2, start_time),
                 end_time = COALESCE($3, end_time),
                 room_number = COALESCE($4, room_number),
                 invigilator_name = COALESCE($5, invigilator_name),
                 invigilator_id = COALESCE($6, invigilator_id),
                 max_marks = COALESCE($7, max_marks),
                 passing_marks = COALESCE($8, passing_marks),
                 updated_at = NOW()
             WHERE id = $9 AND exam_id = $10 AND institution_id = $11;`,
            [
              p.exam_date || null,
              p.start_time || null,
              p.end_time || null,
              p.room_number || null,
              p.invigilator_name || null,
              p.invigilator_id || null,
              p.max_marks ? Number(p.max_marks) : null,
              p.passing_marks ? Number(p.passing_marks) : null,
              p.id,
              id,
              instId,
            ]
          ).catch(() => {});
        }
      }
    }

    // Log audit
    await query(
      `
      INSERT INTO institutional_result_audits (
        institution_id, exam_id, action, actor_name, actor_role, details
      )
      VALUES ($1, $2, $3, $4, $5, $6);
      `,
      [
        instId,
        id,
        status ? `EXAM_STATUS_${status.toUpperCase().replace(/\s+/g, '_')}` : 'EXAM_UPDATED',
        resolvedActorName,
        auth.actor.role,
        `Examination "${updatedExam.title}" updated: status=${updatedExam.status}`,
      ]
    );

    if (status === 'Published' || status === 'Results Published') {
      await logInstitutionAudit({
        institutionId: instId,
        actorName: resolvedActorName,
        action: 'EXAM_PUBLISHED',
        entity: 'institutional_examinations',
        entityId: id,
        details: `Published examination "${updatedExam.title}" (${updatedExam.status})`,
      });
    }
    if (typeof is_locked === 'boolean' && is_locked) {
      await logInstitutionAudit({
        institutionId: instId,
        actorName: resolvedActorName,
        action: 'EXAM_LOCKED',
        entity: 'institutional_examinations',
        entityId: id,
        details: `Locked results for examination "${updatedExam.title}"`,
        severity: 'warning',
      });
    }

    invalidateCache('api_institution_exams_');
    invalidateCache('api_institution_results_');
    invalidateCache('api_teacher_');
    invalidateCache(`api_student_examinations_${instId}`);
    invalidateCache(`api_mobile_bundle_student_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);

    return NextResponse.json({
      success: true,
      examination: updatedExam,
      message: `Examination updated to status: ${updatedExam.status}`,
    });
  } catch (error: any) {
    console.error('Error updating examination:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update examination' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const url = new URL(request.url);
    const id = url.searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Exam ID is required' }, { status: 400 });
    }

    const resolvedActorName = String(
      actor_name || auth.actor.name || auth.actor.email || 'Institution Admin'
    ).trim();

    // Permanently hard-delete examination and its child records
    await query(`DELETE FROM institutional_result_audits WHERE exam_id = $1 AND institution_id = $2;`, [id, instId]).catch(fallbackOnOptionalError(undefined));
    await query(`DELETE FROM institutional_exam_seating WHERE exam_id = $1 AND institution_id = $2;`, [id, instId]).catch(fallbackOnOptionalError(undefined));
    await query(`DELETE FROM institutional_exam_duties WHERE exam_id = $1 AND institution_id = $2;`, [id, instId]).catch(fallbackOnOptionalError(undefined));
    await query(`DELETE FROM institutional_exam_marks WHERE exam_id = $1 AND institution_id = $2;`, [id, instId]).catch(fallbackOnOptionalError(undefined));
    await query(`DELETE FROM institutional_exam_papers WHERE exam_id = $1 AND institution_id = $2;`, [id, instId]).catch(fallbackOnOptionalError(undefined));

    const deleted = await query(
      `DELETE FROM institutional_examinations
       WHERE id = $1 AND institution_id = $2
       RETURNING id, title;`,
      [id, instId]
    );

    if (!deleted.length) {
      return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
    }

    invalidateCache('api_institution_exams_');
    invalidateCache('api_institution_results_');
    invalidateCache('api_teacher_');
    invalidateCache(`api_student_examinations_${instId}`);
    invalidateCache(`api_mobile_bundle_student_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);

    return NextResponse.json({
      success: true,
      deleted: true,
      message: 'Examination permanently deleted.',
    });
  } catch (error: any) {
    console.error('Error deleting examination:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete examination' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
