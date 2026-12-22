import { authenticateRequest as authenticateCanonicalRequest } from '@/lib/auth/guards';
import { query } from '@/lib/db';

export interface AuthenticatedContext {
  userId: string;
  email: string;
  role: string;
  tenantId: string | null;
  firstName?: string;
  lastName?: string;
}

function normalizeMobileRole(rawRole: unknown): string {
  const lower = String(rawRole || '').trim().toLowerCase();
  if (lower === 'faculty' || lower === 'teacher') return 'TEACHER';
  if (lower === 'institution_admin' || lower === 'admin') return 'ADMIN';
  if (lower === 'super_admin' || lower === 'superadmin') return 'SUPER_ADMIN';
  return lower.toUpperCase();
}

/**
 * Verifies a mobile Bearer JWT or web session cookie by delegating directly
 * to the canonical auth guard (`src/lib/auth/guards.ts`).
 */
export async function authenticateRequest(
  request: Request
): Promise<AuthenticatedContext | null> {
  const actor = await authenticateCanonicalRequest(request);
  if (!actor) return null;

  return {
    userId: actor.userId,
    email: actor.email || '',
    role: normalizeMobileRole(actor.role),
    tenantId: actor.tenantId ?? null,
    firstName: '',
    lastName: '',
  };
}

export async function getServerRazorpayCredentials(): Promise<{
  keyId: string;
  keySecret: string;
}> {
  const envId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const envSecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  if (envId && envSecret) {
    return { keyId: envId, keySecret: envSecret };
  }

  const rows = await query(
    `SELECT value FROM public.platform_server_secrets WHERE key = 'razorpay' LIMIT 1;`
  ).catch(() => []);

  const secretVal = rows?.[0]?.value as { key_id?: string; key_secret?: string } | undefined;
  return {
    keyId: secretVal?.key_id?.trim() || '',
    keySecret: secretVal?.key_secret?.trim() || '',
  };
}

export async function getServerGroqCredentials(): Promise<{
  apiKey: string;
  model: string;
}> {
  const envKey = process.env.GROQ_API_KEY?.trim() || '';
  if (envKey) {
    return { apiKey: envKey, model: 'openai/gpt-oss-20b' };
  }

  const rows = await query(
    `SELECT api_key, model_name FROM public.platform_ai_config WHERE provider = 'groq' AND is_active = true LIMIT 1;`
  ).catch(() => []);

  return {
    apiKey: String(rows?.[0]?.api_key || '').trim(),
    model: String(rows?.[0]?.model_name || 'openai/gpt-oss-20b').trim(),
  };
}
