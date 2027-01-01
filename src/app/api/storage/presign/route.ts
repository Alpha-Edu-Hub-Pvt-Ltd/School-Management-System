import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireAuthenticatedActor, hasPlatformPermission } from '@/lib/auth/guards';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { getSignedR2Url, isR2Configured } from '@/lib/storage/r2';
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

  const rl = await rateLimit({
    prefix: 'rl:storage-presign',
    key: `${actor.userId}:${extractClientIp(request)}`,
    maxRequests: 40,
    windowSeconds: 60,
    failClosed: false,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { success: false, error: `Too many upload requests. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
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

  const canCrossTenant = hasPlatformPermission(actor, 'institutions:manage');
  const targetTenantId = canCrossTenant && isValidUUID(requestedInstId)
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

  const key = `institutions/${targetTenantId}/${folder}/${Date.now()}-${randomUUID()}-${filename}`;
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
  const key = String(searchParams.get('key') || '').trim().replace(/^\/+/, '');
  if (!key) {
    return NextResponse.json({ success: false, error: 'Object key is required.' }, { status: 400 });
  }

  if (!hasPlatformPermission(actor, 'institutions:manage')) {
    if (!actor.tenantId || !key.startsWith(`institutions/${actor.tenantId}/`)) {
      return NextResponse.json({ success: false, error: 'Forbidden: Cross-tenant file access denied.' }, { status: 403 });
    }
  }

  const signed = getSignedR2Url({
    method: 'GET',
    key,
    expiresInSeconds: 900,
  });

  return NextResponse.json({
    success: true,
    downloadUrl: signed.url,
    key: signed.key,
    expiresInSeconds: 900,
  });
}
