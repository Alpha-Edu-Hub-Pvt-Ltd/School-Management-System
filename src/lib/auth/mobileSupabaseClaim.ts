import crypto from 'crypto';
import { query } from '@/lib/db';

declare global {
  var __alphaMobileClaimSecretCache:
    | { secret: string; fetchedAt: number }
    | undefined;
}

const SECRET_CACHE_TTL_MS = 10 * 60 * 1000;

async function getMobileClaimSigningSecret(): Promise<string> {
  const cached = globalThis.__alphaMobileClaimSecretCache;
  if (cached && Date.now() - cached.fetchedAt < SECRET_CACHE_TTL_MS) {
    return cached.secret;
  }

  const rows = await query<{ signing_secret: string }>(
    `SELECT signing_secret FROM private.mobile_rls_secrets WHERE id = 1 LIMIT 1;`
  );
  const secret = rows[0]?.signing_secret;
  if (!secret) {
    throw new Error('Mobile RLS signing secret is not initialized.');
  }

  globalThis.__alphaMobileClaimSecretCache = {
    secret,
    fetchedAt: Date.now(),
  };
  return secret;
}

export interface MobileSupabaseClaimInput {
  userId: string;
  institutionId: string | null | undefined;
  role: string;
  ttlSeconds?: number;
}

function normalizeClaimRole(rawRole: string | null | undefined): string {
  const upper = String(rawRole || 'STUDENT').trim().toUpperCase();
  if (upper === 'FACULTY') return 'TEACHER';
  if (upper === 'INSTITUTION_ADMIN') return 'ADMIN';
  return upper || 'STUDENT';
}

/**
 * Mints a compact HMAC-SHA256 claim token verified directly inside Supabase
 * PostgreSQL RLS functions (`private.decode_alpha_claim`).
 */
export async function signSupabaseMobileClaim(
  input: MobileSupabaseClaimInput
): Promise<string | null> {
  if (!input.userId || !input.institutionId) {
    return null;
  }

  const secret = await getMobileClaimSigningSecret();
  const configuredTtl = Number(process.env.MOBILE_SUPABASE_CLAIM_TTL_SECONDS || 15 * 60);
  const baseTtl = Number.isFinite(configuredTtl) ? configuredTtl : 15 * 60;
  const ttl = Math.min(3600, Math.max(300, input.ttlSeconds ?? baseTtl));
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    sub: input.userId,
    institution_id: input.institutionId,
    role: normalizeClaimRole(input.role),
    iat: nowSec,
    jti: crypto.randomUUID(),
    exp: nowSec + ttl,
  };

  const payloadB64Url = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigHex = crypto
    .createHmac('sha256', secret)
    .update(payloadB64Url, 'utf8')
    .digest('hex');

  return `${payloadB64Url}.${sigHex}`;
}
