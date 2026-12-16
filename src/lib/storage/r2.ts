import { createHash, createHmac } from 'node:crypto';

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint: string;
  publicUrl?: string;
}

function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || 'alpha-eduhub-storage';
  if (!accountId || !accessKeyId || !secretAccessKey) {
    return null;
  }
  const endpoint =
    process.env.R2_ENDPOINT?.trim().replace(/\/+$/, '') ||
    `https://${accountId}.r2.cloudflarestorage.com`;
  const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '');
  return { accountId, accessKeyId, secretAccessKey, bucketName, endpoint, publicUrl };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

function getSigningKey(secretKey: string, dateStamp: string): Buffer {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, 'auto');
  const kService = hmacSha256(kRegion, 's3');
  return hmacSha256(kService, 'aws4_request');
}

function encodeS3Key(key: string): string {
  return key
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

/**
 * Generates an AWS SigV4 presigned URL for Cloudflare R2 (`GET` or `PUT`).
 */
export function getSignedR2Url(params: {
  method: 'GET' | 'PUT';
  key: string;
  contentType?: string;
  expiresInSeconds?: number;
}): { url: string; key: string; publicUrl: string | null } {
  const cfg = getR2Config();
  if (!cfg) {
    throw new Error('Cloudflare R2 is not configured.');
  }

  const cleanKey = params.key.replace(/^\/+/, '');
  const encodedKey = encodeS3Key(cleanKey);
  const endpointUrl = new URL(cfg.endpoint);
  const host = endpointUrl.host;
  const canonicalUri = `/${encodeURIComponent(cfg.bucketName)}/${encodedKey}`;

  const expires = Math.max(60, Math.min(params.expiresInSeconds ?? 900, 604800));
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const signedHeaders = params.method === 'PUT' && params.contentType ? 'content-type;host' : 'host';
  const canonicalHeaders =
    params.method === 'PUT' && params.contentType
      ? `content-type:${params.contentType}\nhost:${host}\n`
      : `host:${host}\n`;

  const queryEntries: [string, string][] = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expires)],
    ['X-Amz-SignedHeaders', signedHeaders],
  ];
  queryEntries.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalQueryString = queryEntries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const canonicalRequest = [
    params.method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const signedUrl = `${cfg.endpoint}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
  const publicUrl = cfg.publicUrl ? `${cfg.publicUrl}/${encodedKey}` : null;

  return { url: signedUrl, key: cleanKey, publicUrl };
}

/**
 * Directly uploads a Buffer or string to Cloudflare R2 from the server.
 */
export async function uploadObjectToR2(params: {
  key: string;
  body: Buffer | Uint8Array | string;
  contentType: string;
}): Promise<{ key: string; publicUrl: string | null }> {
  const cfg = getR2Config();
  if (!cfg) {
    throw new Error('Cloudflare R2 is not configured.');
  }

  const cleanKey = params.key.replace(/^\/+/, '');
  const encodedKey = encodeS3Key(cleanKey);
  const host = new URL(cfg.endpoint).host;
  const canonicalUri = `/${encodeURIComponent(cfg.bucketName)}/${encodedKey}`;

  const payloadBuf = typeof params.body === 'string' ? Buffer.from(params.body, 'utf8') : Buffer.from(params.body);
  const payloadHash = sha256Hex(payloadBuf);
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const canonicalHeaders = `content-type:${params.contentType}\nhost:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`${cfg.endpoint}${canonicalUri}`, {
    method: 'PUT',
    headers: {
      'Content-Type': params.contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: payloadBuf,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`R2 upload failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  return {
    key: cleanKey,
    publicUrl: cfg.publicUrl ? `${cfg.publicUrl}/${encodedKey}` : null,
  };
}

/**
 * Deletes an object from Cloudflare R2 from the server.
 */
export async function deleteObjectFromR2(key: string): Promise<void> {
  const cfg = getR2Config();
  if (!cfg) {
    throw new Error('Cloudflare R2 is not configured.');
  }

  const cleanKey = key.replace(/^\/+/, '');
  const encodedKey = encodeS3Key(cleanKey);
  const host = new URL(cfg.endpoint).host;
  const canonicalUri = `/${encodeURIComponent(cfg.bucketName)}/${encodedKey}`;

  const payloadHash = sha256Hex('');
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'DELETE',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`${cfg.endpoint}${canonicalUri}`, {
    method: 'DELETE',
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
  });

  if (!res.ok && res.status !== 204 && res.status !== 404) {
    const errText = await res.text().catch(() => '');
    throw new Error(`R2 delete failed (${res.status}): ${errText.slice(0, 200)}`);
  }
}

export interface R2ListedObject {
  key: string;
  lastModified: string;
  sizeBytes: number;
  etag: string;
}

function extractXmlTag(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? match[1].trim() : '';
}

/**
 * Lists objects under a given prefix in Cloudflare R2 using S3 ListObjectsV2.
 */
export async function listObjectsInR2(prefix = 'backups/', maxKeys = 200): Promise<R2ListedObject[]> {
  const cfg = getR2Config();
  if (!cfg) {
    throw new Error('Cloudflare R2 is not configured.');
  }

  const cleanPrefix = prefix.replace(/^\/+/, '');
  const host = new URL(cfg.endpoint).host;
  const canonicalUri = `/${encodeURIComponent(cfg.bucketName)}`;

  const queryEntries: [string, string][] = [
    ['list-type', '2'],
    ['max-keys', String(Math.max(1, Math.min(maxKeys, 1000)))],
    ['prefix', cleanPrefix],
  ];
  queryEntries.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalQueryString = queryEntries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const payloadHash = sha256Hex('');
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`${cfg.endpoint}${canonicalUri}?${canonicalQueryString}`, {
    method: 'GET',
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`R2 list failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const xml = await res.text();
  const blocks = xml.match(/<Contents>[\s\S]*?<\/Contents>/g) ?? [];
  const items: R2ListedObject[] = [];

  for (const block of blocks) {
    const key = extractXmlTag(block, 'Key');
    if (!key || key.endsWith('/')) continue;
    const lastModified = extractXmlTag(block, 'LastModified');
    const sizeRaw = extractXmlTag(block, 'Size');
    const etag = extractXmlTag(block, 'ETag').replace(/&quot;|"/g, '');
    items.push({
      key,
      lastModified,
      sizeBytes: Number.parseInt(sizeRaw, 10) || 0,
      etag,
    });
  }

  return items.sort(
    (a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime()
  );
}
