import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireAuthenticatedActor, type VerifiedActor } from '@/lib/auth/guards';
import { fallbackOnOptionalError, query } from '@/lib/db';
import { getSignedR2Url, isR2Configured } from '@/lib/storage/r2';
import { isTenantKey } from '@/lib/storage/keys';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_FOLDERS = new Set(['documents', 'assignments', 'logos', 'reports', 'receipts', 'avatars']);
const ALLOWED_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/csv',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
]);

function sanitizeFilename(name: string): string {
  return name
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'file';
}

/**
 * POST /api/storage/presign
 * Generates a tenant-isolated presigned PUT URL for direct browser/mobile uploads to Cloudflare R2.
 */
export async function POST(request: Request) {
  const auth = await requireAuthenticatedActor(request);
  if (!auth.ok) return auth.response;
  const { actor } = auth;

  const isStaffUploader = ['super_admin', 'institution_admin', 'faculty', 'accountant'].includes(actor.role);
  const isStudentOrParent = ['student', 'parent'].includes(actor.role);
  if (!isStaffUploader && !isStudentOrParent) {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Upload privileges required.' },
      { status: 403 }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { success: false, error: 'Object storage is not configured.' },
      { status: 503 }
    );
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON request payload.' }, { status: 400 });
  }

  const folder = String(body?.folder || 'documents').trim().toLowerCase();
  const filename = sanitizeFilename(String(body?.filename || 'upload.bin'));
  const contentType = String(body?.contentType || '').trim().toLowerCase();
  const requestedInstId = typeof body?.institutionId === 'string' ? body.institutionId.trim() : '';

  const targetTenantId = actor.isSuperAdmin && isValidUUID(requestedInstId)
    ? requestedInstId
    : actor.tenantId;

  if (!targetTenantId || !isValidUUID(targetTenantId)) {
    return NextResponse.json({ success: false, error: 'A valid institution tenant is required.' }, { status: 400 });
  }

  if (!ALLOWED_FOLDERS.has(folder)) {
    return NextResponse.json({ success: false, error: 'Invalid storage folder.' }, { status: 400 });
  }

  if (isStudentOrParent && folder !== 'assignments') {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Students may only upload assignment submissions.' },
      { status: 403 }
    );
  }

  if (actor.role === 'accountant' && folder === 'assignments') {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Accountants cannot upload assignment files.' },
      { status: 403 }
    );
  }

  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    return NextResponse.json({ success: false, error: 'Unsupported file content type.' }, { status: 400 });
  }

  const sizeNum = Number(body?.fileSize);
  if (!Number.isInteger(sizeNum) || sizeNum <= 0 || sizeNum > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { success: false, error: 'A valid file size is required and must be between 1 byte and 10 MB.' },
      { status: 400 }
    );
  }

  const key = isStudentOrParent
    ? `institutions/${targetTenantId}/${folder}/${actor.userId}/${Date.now()}-${randomUUID()}-${filename}`
    : `institutions/${targetTenantId}/${folder}/${Date.now()}-${randomUUID()}-${filename}`;
  const signed = getSignedR2Url({
    method: 'PUT',
    key,
    contentType,
    expiresInSeconds: 600,
  });

  return NextResponse.json({
    success: true,
    uploadUrl: signed.url,
    key: signed.key,
    publicUrl: signed.publicUrl,
    expiresInSeconds: 600,
  });
}

async function isStudentOrParentAuthorizedForObject(
  actor: VerifiedActor,
  folder: string,
  key: string,
  segments: string[]
): Promise<boolean> {
  const tenantId = actor.tenantId!;
  const userId = actor.userId;
  const isParent = actor.role === 'parent';
  const email = actor.email || '';

  if (folder === 'logos') return true;

  if (folder === 'receipts' || folder === 'avatars') {
    if (segments.length >= 5 && segments[3] === userId) return true;
    if (folder === 'receipts') {
      if (isParent) {
        const rows = await query(
          `SELECT r.id
           FROM institutional_fee_receipts r
           JOIN institutional_students stu
             ON stu.id = r.student_id AND stu.institution_id = r.institution_id
           WHERE r.institution_id = $1
             AND stu.deleted_at IS NULL
             AND (
               stu.id::text = $2
               OR (COALESCE($3, '') <> '' AND LOWER(TRIM(COALESCE(stu.parent_email, ''))) = LOWER(TRIM($3)))
             )
             AND (r.receipt_url = $4 OR LTRIM(SPLIT_PART(COALESCE(r.receipt_url, ''), '?', 1), '/') = $4)
           LIMIT 1;`,
          [tenantId, userId, email, key]
        ).catch(fallbackOnOptionalError([]));
        return rows.length > 0;
      }

      const rows = await query(
        `SELECT id FROM institutional_fee_receipts
         WHERE institution_id = $1 AND student_id::text = $2
           AND (receipt_url = $3 OR LTRIM(SPLIT_PART(COALESCE(receipt_url, ''), '?', 1), '/') = $3)
         LIMIT 1;`,
        [tenantId, userId, key]
      ).catch(fallbackOnOptionalError([]));
      return rows.length > 0;
    }

    if (isParent) {
      const stuRows = await query(
        `SELECT id FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL
           AND (
             id::text = $2
             OR (COALESCE($3, '') <> '' AND LOWER(TRIM(COALESCE(parent_email, ''))) = LOWER(TRIM($3)))
           )
           AND (avatar_url = $4 OR LTRIM(SPLIT_PART(COALESCE(avatar_url, ''), '?', 1), '/') = $4)
         LIMIT 1;`,
        [tenantId, userId, email, key]
      ).catch(fallbackOnOptionalError([]));
      return stuRows.length > 0;
    }

    const stuRows = await query(
      `SELECT id FROM institutional_students
       WHERE institution_id = $1 AND id::text = $2 AND deleted_at IS NULL
         AND (avatar_url = $3 OR LTRIM(SPLIT_PART(COALESCE(avatar_url, ''), '?', 1), '/') = $3)
       LIMIT 1;`,
      [tenantId, userId, key]
    ).catch(fallbackOnOptionalError([]));
    return stuRows.length > 0;
  }

  if (folder === 'assignments') {
    if (segments.length >= 5 && segments[3] === userId) return true;
    if (isParent) {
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
           AND (sub.attachment_url = $4 OR sub.file_url = $4 OR sub.attached_file_url = $4)
         LIMIT 1;`,
        [tenantId, userId, email, key]
      ).catch(fallbackOnOptionalError([]));
      if (parentSubRows.length > 0) return true;
    } else {
      const subRows = await query(
        `SELECT id FROM institutional_assignment_submissions
         WHERE institution_id = $1 AND student_id::text = $2
           AND (attachment_url = $3 OR file_url = $3)
         LIMIT 1;`,
        [tenantId, userId, key]
      ).catch(fallbackOnOptionalError([]));
      if (subRows.length > 0) return true;
    }

    const assignRows = await query(
      `SELECT id FROM institutional_assignments
       WHERE institution_id = $1 AND attachment_url = $2
       LIMIT 1;`,
      [tenantId, key]
    ).catch(fallbackOnOptionalError([]));
    return assignRows.length > 0;
  }

  if (folder === 'documents') {
    const matRows = await query(
      `SELECT id FROM institutional_study_materials
       WHERE institution_id = $1 AND file_url = $2
       LIMIT 1;`,
      [tenantId, key]
    ).catch(fallbackOnOptionalError([]));
    if (matRows.length > 0) return true;

    const noticeRows = await query(
      `SELECT id FROM institutional_notices
       WHERE institution_id = $1 AND attachment_url = $2
         AND COALESCE(status, 'active') <> 'archived'
         AND (target_audience IS NULL OR LOWER(TRIM(target_audience)) = ANY($3::text[]))
       LIMIT 1;`,
      [tenantId, key, ['all', 'both', 'students', 'student']]
    ).catch(fallbackOnOptionalError([]));
    return noticeRows.length > 0;
  }

  return false;
}

async function isAccountantAuthorizedForDocument(
  tenantId: string,
  key: string
): Promise<boolean> {
  const receiptRows = await query(
    `SELECT id FROM institutional_fee_receipts
     WHERE institution_id = $1
       AND (receipt_url = $2 OR LTRIM(SPLIT_PART(COALESCE(receipt_url, ''), '?', 1), '/') = $2)
     LIMIT 1;`,
    [tenantId, key]
  ).catch(fallbackOnOptionalError([]));
  if (receiptRows.length > 0) return true;

  const noticeRows = await query(
    `SELECT id FROM institutional_notices
     WHERE institution_id = $1 AND attachment_url = $2
       AND COALESCE(status, 'active') <> 'archived'
       AND (target_audience IS NULL OR LOWER(TRIM(target_audience)) = ANY($3::text[]))
     LIMIT 1;`,
    [tenantId, key, ['all', 'both', 'staff']]
  ).catch(fallbackOnOptionalError([]));
  return noticeRows.length > 0;
}

async function isTeacherAuthorizedForAssignmentObject(
  tenantId: string,
  teacherId: string,
  key: string
): Promise<boolean> {
  const assignRows = await query(
    `SELECT id FROM institutional_assignments
     WHERE institution_id = $1 AND teacher_id::text = $2
       AND attachment_url = $3
     LIMIT 1;`,
    [tenantId, teacherId, key]
  ).catch(fallbackOnOptionalError([]));
  if (assignRows.length > 0) return true;

  const subRows = await query(
    `SELECT sub.id
     FROM institutional_assignment_submissions sub
     JOIN institutional_assignments asg
       ON asg.id = sub.assignment_id AND asg.institution_id = sub.institution_id
     WHERE sub.institution_id = $1
       AND (sub.attachment_url = $3 OR sub.file_url = $3 OR sub.attached_file_url = $3)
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
    [tenantId, teacherId, key]
  ).catch(fallbackOnOptionalError([]));
  return subRows.length > 0;
}

/**
 * GET /api/storage/presign?key=...
 * Generates a short-lived presigned GET URL for a tenant-scoped object in Cloudflare R2.
 */
export async function GET(request: Request) {
  const auth = await requireAuthenticatedActor(request);
  if (!auth.ok) return auth.response;
  const { actor } = auth;

  if (!isR2Configured()) {
    return NextResponse.json(
      { success: false, error: 'Object storage is not configured.' },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawKey = String(searchParams.get('key') || '').trim().replace(/^\/+/, '');
  if (!rawKey) {
    return NextResponse.json({ success: false, error: 'Object key is required.' }, { status: 400 });
  }

  let decodedKey = rawKey;
  try {
    decodedKey = decodeURIComponent(rawKey);
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid object key encoding.' }, { status: 400 });
  }

  if (
    rawKey.includes('..') ||
    rawKey.includes('//') ||
    rawKey.includes('\\') ||
    decodedKey.includes('..') ||
    decodedKey.includes('//') ||
    decodedKey.includes('\\')
  ) {
    return NextResponse.json({ success: false, error: 'Invalid object key.' }, { status: 400 });
  }

  if (!actor.isSuperAdmin) {
    if (!actor.tenantId || !isValidUUID(actor.tenantId) || !isTenantKey(rawKey, actor.tenantId)) {
      return NextResponse.json({ success: false, error: 'Forbidden: Cross-tenant file access denied.' }, { status: 403 });
    }
  } else if (!rawKey.startsWith('institutions/')) {
    return NextResponse.json({ success: false, error: 'Invalid object key.' }, { status: 400 });
  }

  const segments = rawKey.split('/');
  const folder = segments[2] || '';
  if (!ALLOWED_FOLDERS.has(folder)) {
    return NextResponse.json({ success: false, error: 'Invalid storage folder.' }, { status: 400 });
  }

  if (actor.role === 'accountant') {
    if (folder === 'assignments') {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Accountants cannot access student assignment files.' },
        { status: 403 }
      );
    }
    if (folder === 'documents') {
      const authorized = await isAccountantAuthorizedForDocument(actor.tenantId!, rawKey);
      if (!authorized) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Accountants may only access financial documents and staff notices.' },
          { status: 403 }
        );
      }
    }
    if (folder === 'avatars' && segments.length >= 5 && segments[3] !== actor.userId) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Cannot access another user avatar.' },
        { status: 403 }
      );
    }
  }

  if (actor.role === 'faculty' && folder === 'assignments') {
    const authorized = await isTeacherAuthorizedForAssignmentObject(
      actor.tenantId!,
      actor.userId,
      rawKey
    );
    if (!authorized) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Teachers may only access assignments and submissions they own.' },
        { status: 403 }
      );
    }
  }

  if (['student', 'parent'].includes(actor.role)) {
    const authorized = await isStudentOrParentAuthorizedForObject(
      actor,
      folder,
      rawKey,
      segments
    );
    if (!authorized) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Insufficient permissions to access this file.' },
        { status: 403 }
      );
    }
  }

  const signed = getSignedR2Url({
    method: 'GET',
    key: rawKey,
    expiresInSeconds: 900,
  });

  return NextResponse.json({
    success: true,
    downloadUrl: signed.url,
    key: signed.key,
    expiresInSeconds: 900,
  });
}
