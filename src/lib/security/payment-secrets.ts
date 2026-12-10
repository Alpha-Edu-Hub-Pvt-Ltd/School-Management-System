import crypto from 'crypto';
import { query, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';

const CIPHER_ALGO = 'aes-256-gcm';
const IV_BYTES = 12;
const KEY_DERIVATION_SALT = 'alphaeduhub:institutional-payment-secrets:v1';

export interface InstitutionRazorpaySummary {
  configured: boolean;
  provider: 'razorpay';
  isEnabled: boolean;
  mode: 'live' | 'test';
  keyId: string | null;
  keyIdMasked: string | null;
  hasKeySecret: boolean;
  hasWebhookSecret: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface InstitutionRazorpayCredentials {
  institutionId: string;
  keyId: string;
  keySecret: string;
  mode: 'live' | 'test';
  isEnabled: boolean;
}

function getMasterKeyBytes(): Buffer {
  const explicit = process.env.PAYMENT_ENCRYPTION_KEY?.trim();
  if (explicit && explicit.length >= 32 && !explicit.startsWith('replace-with-')) {
    return crypto.createHash('sha256').update(explicit, 'utf8').digest();
  }

  const sessionSecret = process.env.SESSION_SECRET?.trim() || process.env.JWT_SECRET?.trim();
  if (!sessionSecret || sessionSecret.length < 32 || sessionSecret.startsWith('replace-with-')) {
    throw new Error('PAYMENT_ENCRYPTION_KEY or SESSION_SECRET (32+ chars) must be configured to protect payment keys.');
  }

  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(sessionSecret, 'utf8'),
      Buffer.from(KEY_DERIVATION_SALT, 'utf8'),
      Buffer.from('aes-256-gcm-key', 'utf8'),
      32
    )
  );
}

/**
 * Encrypts a sensitive gateway secret with authenticated AES-256-GCM before DB persistence.
 */
export function encryptPaymentSecret(plaintext: string): string {
  const clean = String(plaintext || '').trim();
  if (!clean) {
    throw new Error('Cannot encrypt an empty payment secret.');
  }
  const key = getMasterKeyBytes();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(CIPHER_ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a server-stored AES-256-GCM gateway secret. Never pass the return value to client UI.
 */
export function decryptPaymentSecret(payload: string): string {
  const parts = String(payload || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Unsupported encrypted payment secret envelope.');
  }
  const [, ivB64, tagB64, cipherB64] = parts;
  const key = getMasterKeyBytes();
  const decipher = crypto.createDecipheriv(CIPHER_ALGO, key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskRazorpayKeyId(keyId: string | null | undefined): string | null {
  const clean = String(keyId || '').trim();
  if (!clean) return null;
  if (clean.length <= 12) {
    return `${clean.slice(0, 4)}••••${clean.slice(-2)}`;
  }
  return `${clean.slice(0, 9)}••••${clean.slice(-4)}`;
}

async function ensurePrivatePaymentSecretsTable(): Promise<void> {
  await query(`CREATE SCHEMA IF NOT EXISTS private;`);
  await query(`
    CREATE TABLE IF NOT EXISTS private.institutional_payment_secrets (
      institution_id UUID PRIMARY KEY REFERENCES public.institutions(id) ON DELETE CASCADE,
      provider VARCHAR(32) NOT NULL DEFAULT 'razorpay',
      key_id TEXT NOT NULL,
      key_secret_enc TEXT NOT NULL,
      webhook_secret_enc TEXT,
      is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      mode VARCHAR(16) NOT NULL DEFAULT 'live',
      updated_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await query(`REVOKE ALL ON TABLE private.institutional_payment_secrets FROM PUBLIC;`);
}

/**
 * Safe metadata-only summary for Super Admin 360 profile UI (never exposes key_secret or webhook_secret).
 */
export async function getInstitutionRazorpayConfigSummary(
  institutionId: string
): Promise<InstitutionRazorpaySummary> {
  const empty: InstitutionRazorpaySummary = {
    configured: false,
    provider: 'razorpay',
    isEnabled: false,
    mode: 'live',
    keyId: null,
    keyIdMasked: null,
    hasKeySecret: false,
    hasWebhookSecret: false,
    updatedAt: null,
    updatedBy: null,
  };

  if (!isValidUUID(institutionId)) return empty;

  const rows = await query<{
    key_id: string;
    key_secret_enc: string;
    webhook_secret_enc: string | null;
    is_enabled: boolean;
    mode: string;
    updated_at: string;
    updated_by: string | null;
  }>(
    `SELECT key_id, key_secret_enc, webhook_secret_enc, is_enabled, mode, updated_at, updated_by
     FROM private.institutional_payment_secrets
     WHERE institution_id = $1::uuid AND provider = 'razorpay'
     LIMIT 1;`,
    [institutionId]
  ).catch(fallbackOnOptionalError([]));

  const row = rows[0];
  if (!row) return empty;

  return {
    configured: true,
    provider: 'razorpay',
    isEnabled: Boolean(row.is_enabled),
    mode: row.mode === 'test' ? 'test' : 'live',
    keyId: row.key_id,
    keyIdMasked: maskRazorpayKeyId(row.key_id),
    hasKeySecret: Boolean(row.key_secret_enc),
    hasWebhookSecret: Boolean(row.webhook_secret_enc),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    updatedBy: row.updated_by || null,
  };
}

/**
 * Server-only lookup returning decrypted credentials strictly scoped to one institution_id.
 * Never falls back to global platform keys.
 */
export async function getInstitutionRazorpayCredentials(
  institutionId: string
): Promise<InstitutionRazorpayCredentials | null> {
  if (!isValidUUID(institutionId)) return null;

  const rows = await query<{
    institution_id: string;
    key_id: string;
    key_secret_enc: string;
    is_enabled: boolean;
    mode: string;
  }>(
    `SELECT institution_id::text, key_id, key_secret_enc, is_enabled, mode
     FROM private.institutional_payment_secrets
     WHERE institution_id = $1::uuid AND provider = 'razorpay'
     LIMIT 1;`,
    [institutionId]
  ).catch(fallbackOnOptionalError([]));

  const row = rows[0];
  if (!row || !row.is_enabled || !row.key_id || !row.key_secret_enc) {
    return null;
  }

  return {
    institutionId: row.institution_id,
    keyId: row.key_id.trim(),
    keySecret: decryptPaymentSecret(row.key_secret_enc),
    mode: row.mode === 'test' ? 'test' : 'live',
    isEnabled: Boolean(row.is_enabled),
  };
}

/**
 * Server-only lookup returning decrypted per-institution Razorpay webhook secret.
 */
export async function getInstitutionRazorpayWebhookSecret(
  institutionId: string
): Promise<string | null> {
  if (!isValidUUID(institutionId)) return null;

  const rows = await query<{
    webhook_secret_enc: string | null;
    is_enabled: boolean;
  }>(
    `SELECT webhook_secret_enc, is_enabled
     FROM private.institutional_payment_secrets
     WHERE institution_id = $1::uuid AND provider = 'razorpay'
     LIMIT 1;`,
    [institutionId]
  ).catch(fallbackOnOptionalError([]));

  const row = rows[0];
  if (!row || !row.is_enabled || !row.webhook_secret_enc) {
    return null;
  }

  return decryptPaymentSecret(row.webhook_secret_enc);
}

export async function upsertInstitutionRazorpaySecrets(input: {
  institutionId: string;
  keyId: string;
  keySecret?: string | null;
  webhookSecret?: string | null;
  isEnabled: boolean;
  updatedBy: string;
}): Promise<InstitutionRazorpaySummary> {
  if (!isValidUUID(input.institutionId)) {
    throw new Error('Valid institution UUID is required.');
  }

  const cleanKeyId = input.keyId.trim();
  const mode: 'live' | 'test' = cleanKeyId.startsWith('rzp_test_') ? 'test' : 'live';

  await ensurePrivatePaymentSecretsTable();

  const existing = await query<{
    key_secret_enc: string;
    webhook_secret_enc: string | null;
  }>(
    `SELECT key_secret_enc, webhook_secret_enc
     FROM private.institutional_payment_secrets
     WHERE institution_id = $1::uuid
     LIMIT 1;`,
    [input.institutionId]
  );

  const nextKeySecretEnc =
    input.keySecret && input.keySecret.trim()
      ? encryptPaymentSecret(input.keySecret.trim())
      : existing[0]?.key_secret_enc;

  if (!nextKeySecretEnc) {
    throw new Error('Razorpay Key Secret is required for initial setup.');
  }

  const nextWebhookSecretEnc =
    input.webhookSecret !== undefined && input.webhookSecret !== null && input.webhookSecret.trim() !== ''
      ? encryptPaymentSecret(input.webhookSecret.trim())
      : existing[0]?.webhook_secret_enc || null;

  await query(
    `INSERT INTO private.institutional_payment_secrets (
       institution_id, provider, key_id, key_secret_enc, webhook_secret_enc, is_enabled, mode, updated_by, created_at, updated_at
     )
     VALUES ($1::uuid, 'razorpay', $2, $3, $4, $5, $6, $7, NOW(), NOW())
     ON CONFLICT (institution_id) DO UPDATE SET
       key_id = EXCLUDED.key_id,
       key_secret_enc = EXCLUDED.key_secret_enc,
       webhook_secret_enc = EXCLUDED.webhook_secret_enc,
       is_enabled = EXCLUDED.is_enabled,
       mode = EXCLUDED.mode,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW();`,
    [
      input.institutionId,
      cleanKeyId,
      nextKeySecretEnc,
      nextWebhookSecretEnc,
      input.isEnabled,
      mode,
      input.updatedBy,
    ]
  );

  return getInstitutionRazorpayConfigSummary(input.institutionId);
}

export async function removeInstitutionRazorpaySecrets(institutionId: string): Promise<void> {
  if (!isValidUUID(institutionId)) return;
  await query(
    `DELETE FROM private.institutional_payment_secrets WHERE institution_id = $1::uuid;`,
    [institutionId]
  ).catch(fallbackOnOptionalError([]));
}
