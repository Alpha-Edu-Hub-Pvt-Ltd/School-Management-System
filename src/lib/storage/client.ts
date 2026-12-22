import { extractSupabaseStudyMaterialPath } from '@/lib/storage/keys';

export type UploadFolder =
  | 'documents'
  | 'assignments'
  | 'logos'
  | 'reports'
  | 'receipts'
  | 'avatars';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ALLOWED_UPLOAD_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
];

export type StorageErrorCode =
  | 'NOT_CONFIGURED'
  | 'TOO_LARGE'
  | 'BAD_TYPE'
  | 'FORBIDDEN'
  | 'FAILED';

export class StorageError extends Error {
  constructor(message: string, public code: StorageErrorCode) {
    super(message);
    this.name = 'StorageError';
  }
}

export interface UploadResult {
  key: string;
  filename: string;
  contentType: string;
  size: number;
}

/**
 * Requests a presigned PUT URL, then uploads the file straight from the
 * browser to R2. Returns the object key, which is what you store in the DB.
 */
export async function uploadToR2(
  file: File,
  folder: UploadFolder,
  onProgress?: (pct: number) => void
): Promise<UploadResult> {
  const contentType = (file.type || '').toLowerCase();

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new StorageError('File must be between 1 byte and 10 MB.', 'TOO_LARGE');
  }
  if (!ALLOWED_UPLOAD_TYPES.includes(contentType)) {
    throw new StorageError('This file type is not supported.', 'BAD_TYPE');
  }

  const res = await fetch('/api/storage/presign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      folder,
      filename: file.name,
      contentType,
      fileSize: file.size,
    }),
  });

  if (res.status === 503) {
    throw new StorageError(
      'File storage is not configured in this environment.',
      'NOT_CONFIGURED'
    );
  }
  if (res.status === 401 || res.status === 403) {
    throw new StorageError('You do not have permission to upload files.', 'FORBIDDEN');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new StorageError(body?.error || 'Could not start upload.', 'FAILED');
  }

  const { uploadUrl, key } = await res.json();

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new StorageError('Upload to storage failed.', 'FAILED'));
    xhr.onerror = () =>
      reject(new StorageError('Network error during upload.', 'FAILED'));
    xhr.send(file);
  });

  return { key, filename: file.name, contentType, size: file.size };
}

/** Fetches a short-lived (15 min) download URL for a stored R2 key or Supabase study-materials reference. */
export async function getDownloadUrl(key: string): Promise<string> {
  const isSupabaseRef = Boolean(extractSupabaseStudyMaterialPath(key));
  const endpoint = isSupabaseRef
    ? `/api/storage/supabase-sign?ref=${encodeURIComponent(key)}`
    : `/api/storage/presign?key=${encodeURIComponent(key)}`;
  const res = await fetch(endpoint);

  if (res.status === 503) {
    throw new StorageError('File storage is not configured.', 'NOT_CONFIGURED');
  }
  if (res.status === 403) {
    throw new StorageError('You do not have access to this file.', 'FORBIDDEN');
  }
  if (!res.ok) throw new StorageError('Could not get file link.', 'FAILED');

  const data = await res.json();
  return isSupabaseRef ? data.signedUrl : data.downloadUrl;
}