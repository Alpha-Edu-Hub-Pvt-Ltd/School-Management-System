import { NextResponse } from 'next/server';
import { requireAuthenticatedActor, type VerifiedActor } from '@/lib/auth/guards';
import { fallbackOnOptionalError, query } from '@/lib/db';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabase';
import {
  buildCanonicalStudyMaterialRefs,
  extractSupabaseStudyMaterialPath,
} from '@/lib/storage/keys';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

const SIGNED_URL_TTL_SECONDS = 900; // 15 minutes
const UUID_SEGMENT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function extractEmbeddedTenantId(objectPath: string): string | null {
  const segments = objectPath.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  if (segments[0] === 'institutions' || segments[0] === 'submissions') {
    return segments[1] && UUID_SEGMENT_RE.test(segments[1]) ? segments[1] : null;
  }
  return UUID_SEGMENT_RE.test(segments[0]) ? segments[0] : null;
}

/**
 * Exact SQL predicate matching canonical `study-materials` object references without `LIKE` wildcards.
 */
function canonicalColumnMatchSql(columnSql: string, refsParamIdx: number, pathParamIdx: number): string {
  return `(${columnSql} = ANY($${refsParamIdx}::text[]) OR LTRIM(REGEXP_REPLACE(SPLIT_PART(COALESCE(${columnSql}, ''), '?', 1), '^https?://[^/]+/storage/v1/object/(?:public|authenticated|sign)/study-materials/', '', 'i'), '/') = $${pathParamIdx})`;
}

async function isAuthorizedForStudyMaterialObject(
  actor: VerifiedActor,
  objectPath: string
): Promise<boolean> {
  if (actor.isSuperAdmin) return true;
  if (!actor.tenantId || !isValidUUID(actor.tenantId)) return false;

  const embeddedTenant = extractEmbeddedTenantId(objectPath);
  if (embeddedTenant && embeddedTenant.toLowerCase() !== actor.tenantId.toLowerCase()) {
    return false;
  }

  const supabaseBase =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const canonicalRefs = buildCanonicalStudyMaterialRefs(objectPath, supabaseBase);
  const isSubmissionPath = objectPath.startsWith('submissions/');

  // 1. Institution Admin: full tenant-scoped access (non-foreign tenant verified above)
  if (actor.isInstitutionAdmin) {
    if (embeddedTenant && embeddedTenant.toLowerCase() === actor.tenantId.toLowerCase()) {
      return true;
    }
    const adminRows = await query(
      `SELECT 1 FROM institutional_study_materials
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('file_url', 2, 3)}
       UNION ALL
       SELECT 1 FROM institutional_assignment_submissions
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('attached_file_url', 2, 3)}
       UNION ALL
       SELECT 1 FROM institutional_notices
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('attachment_url', 2, 3)}
       UNION ALL
       SELECT 1 FROM institutional_fee_receipts
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('receipt_url', 2, 3)}
       LIMIT 1;`,
      [actor.tenantId, canonicalRefs, objectPath]
    ).catch(fallbackOnOptionalError([]));
    return adminRows.length > 0;
  }

  // 2. Accountant: restricted strictly to financial receipts and staff-visible notices
  if (actor.role === 'accountant') {
    if (isSubmissionPath) return false;
    const receiptRows = await query(
      `SELECT id FROM institutional_fee_receipts
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('receipt_url', 2, 3)}
       LIMIT 1;`,
      [actor.tenantId, canonicalRefs, objectPath]
    ).catch(fallbackOnOptionalError([]));
    if (receiptRows.length > 0) return true;

    const noticeRows = await query(
      `SELECT id FROM institutional_notices
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('attachment_url', 2, 3)}
         AND COALESCE(status, 'active') <> 'archived'
         AND (target_audience IS NULL OR LOWER(TRIM(target_audience)) = ANY($4::text[]))
       LIMIT 1;`,
      [actor.tenantId, canonicalRefs, objectPath, ['all', 'both', 'staff']]
    ).catch(fallbackOnOptionalError([]));
    return noticeRows.length > 0;
  }

  // 3. Student & Parent: individual student ownership + verified parent-child relationship
  if (actor.role === 'student' || actor.role === 'parent') {
    if (isSubmissionPath) {
      if (actor.role === 'student') {
        const subRows = await query(
          `SELECT id FROM institutional_assignment_submissions
           WHERE institution_id = $1 AND student_id::text = $2
             AND ${canonicalColumnMatchSql('attached_file_url', 3, 4)}
           LIMIT 1;`,
          [actor.tenantId, actor.userId, canonicalRefs, objectPath]
        ).catch(fallbackOnOptionalError([]));
        return subRows.length > 0;
      }

      // Parent: verify linked child via institutional_students (id = userId OR parent_email = actor.email)
      const parentSubRows = await query(
        `SELECT sub.id
         FROM institutional_assignment_submissions sub
         JOIN institutional_students stu
           ON stu.id = sub.student_id AND stu.institution_id = sub.institution_id
         WHERE sub.institution_id = $1
           AND stu.deleted_at IS NULL
           AND (
             stu.id::text = $2
             OR (COALESCE($3, '') <> '' AND LOWER(TRIM(COALESCE(stu.parent_email, ''))) = LOWER(TRIM($3)))
           )
           AND ${canonicalColumnMatchSql('sub.attached_file_url', 4, 5)}
         LIMIT 1;`,
        [actor.tenantId, actor.userId, actor.email || '', canonicalRefs, objectPath]
      ).catch(fallbackOnOptionalError([]));
      return parentSubRows.length > 0;
    }

    const matRows = await query(
      `SELECT id FROM institutional_study_materials
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('file_url', 2, 3)}
       LIMIT 1;`,
      [actor.tenantId, canonicalRefs, objectPath]
    ).catch(fallbackOnOptionalError([]));
    if (matRows.length > 0) return true;

    const assignRows = await query(
      `SELECT id FROM institutional_assignments
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('attachment_url', 2, 3)}
       LIMIT 1;`,
      [actor.tenantId, canonicalRefs, objectPath]
    ).catch(fallbackOnOptionalError([]));
    if (assignRows.length > 0) return true;

    const noticeRows = await query(
      `SELECT id FROM institutional_notices
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('attachment_url', 2, 3)}
         AND COALESCE(status, 'active') <> 'archived'
         AND (target_audience IS NULL OR LOWER(TRIM(target_audience)) = ANY($4::text[]))
       LIMIT 1;`,
      [actor.tenantId, canonicalRefs, objectPath, ['all', 'both', 'students', 'student']]
    ).catch(fallbackOnOptionalError([]));
    return noticeRows.length > 0;
  }

  // 4. Faculty (Teacher): restricted to authorized submissions (assignment owner or homeroom teacher),
  //    institution study materials, and teacher-visible notices
  if (actor.role === 'faculty') {
    if (isSubmissionPath) {
      const teacherSubRows = await query(
        `SELECT sub.id
         FROM institutional_assignment_submissions sub
         JOIN institutional_assignments asg
           ON asg.id = sub.assignment_id AND asg.institution_id = sub.institution_id
         WHERE sub.institution_id = $1
           AND ${canonicalColumnMatchSql('sub.attached_file_url', 3, 4)}
           AND (
             asg.teacher_id::text = $2
             OR EXISTS (
               SELECT 1 FROM institutional_classes cls
               WHERE cls.institution_id = $1
                 AND cls.homeroom_teacher_id::text = $2
                 AND cls.class_grade = sub.class_grade
                 AND cls.section = sub.section
             )
           )
         LIMIT 1;`,
        [actor.tenantId, actor.userId, canonicalRefs, objectPath]
      ).catch(fallbackOnOptionalError([]));
      return teacherSubRows.length > 0;
    }

    const matRows = await query(
      `SELECT id FROM institutional_study_materials
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('file_url', 2, 3)}
       LIMIT 1;`,
      [actor.tenantId, canonicalRefs, objectPath]
    ).catch(fallbackOnOptionalError([]));
    if (matRows.length > 0) return true;

    const assignRows = await query(
      `SELECT id FROM institutional_assignments
       WHERE institution_id = $1 AND teacher_id::text = $2
         AND ${canonicalColumnMatchSql('attachment_url', 3, 4)}
       LIMIT 1;`,
      [actor.tenantId, actor.userId, canonicalRefs, objectPath]
    ).catch(fallbackOnOptionalError([]));
    if (assignRows.length > 0) return true;

    const noticeRows = await query(
      `SELECT id FROM institutional_notices
       WHERE institution_id = $1 AND ${canonicalColumnMatchSql('attachment_url', 2, 3)}
         AND COALESCE(status, 'active') <> 'archived'
         AND (target_audience IS NULL OR LOWER(TRIM(target_audience)) = ANY($4::text[]))
       LIMIT 1;`,
      [actor.tenantId, canonicalRefs, objectPath, ['all', 'both', 'teachers', 'teacher', 'staff', 'faculty']]
    ).catch(fallbackOnOptionalError([]));
    return noticeRows.length > 0;
  }

  return false;
}

/**
 * GET /api/storage/supabase-sign?ref=...
 * Issues a short-lived (15 min) signed URL for private `study-materials` objects,
 * enforcing exact canonical matching, tenant isolation, and role-based ownership.
 */
export async function GET(request: Request) {
  const auth = await requireAuthenticatedActor(request);
  if (!auth.ok) return auth.response;
  const { actor } = auth;

  const { searchParams } = new URL(request.url);
  const rawRef = searchParams.get('ref') || searchParams.get('key') || '';
  const objectPath = extractSupabaseStudyMaterialPath(rawRef);

  if (!objectPath) {
    return NextResponse.json(
      { success: false, error: 'A valid study-materials reference is required.' },
      { status: 400 }
    );
  }

  const authorized = await isAuthorizedForStudyMaterialObject(actor, objectPath);
  if (!authorized) {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Cross-tenant or unauthorized file access denied.' },
      { status: 403 }
    );
  }

  if (!isSupabaseAdminConfigured || !supabaseAdmin) {
    return NextResponse.json(
      { success: false, error: 'Supabase storage signing is not configured on the server.' },
      { status: 503 }
    );
  }

  const { data, error } = await supabaseAdmin.storage
    .from('study-materials')
    .createSignedUrl(objectPath, SIGNED_URL_TTL_SECONDS);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { success: false, error: 'Unable to generate signed download link.' },
      { status: 502 }
    );
  }

  return NextResponse.json(
    {
      success: true,
      signedUrl: data.signedUrl,
      path: objectPath,
      expiresInSeconds: SIGNED_URL_TTL_SECONDS,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
