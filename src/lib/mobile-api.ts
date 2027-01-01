import { canUseAccount } from '@/lib/auth/account-status';
import { isSessionRevoked } from '@/lib/session-revocation';
import { verifySessionToken } from '@/lib/jwt';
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
  const upper = String(rawRole || '').trim().toUpperCase();
  if (upper === 'FACULTY') return 'TEACHER';
  if (upper === 'INSTITUTION_ADMIN') return 'ADMIN';
  return upper;
}

/**
 * Verifies a mobile Bearer JWT (issued by /api/auth/login) or web session cookie.
 */
export async function authenticateRequest(
  request: Request
): Promise<AuthenticatedContext | null> {
  const authHeader = request.headers.get('authorization') || '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const bearerToken = bearerMatch?.[1]?.trim();

  if (bearerToken) {
    const payload = await verifySessionToken(bearerToken);
    if (payload && !(await isSessionRevoked(payload.sub, payload.issuedAtMs ? payload.issuedAtMs / 1000 : payload.iat))) {
      if (!(await canUseAccount(payload.sub, payload.role, payload.tenantId, payload.email))) return null;
      return {
        userId: payload.sub,
        email: payload.email || '',
        role: normalizeMobileRole(payload.role),
        tenantId: payload.tenantId ?? null,
        firstName: payload.firstName || '',
        lastName: payload.lastName || '',
      };
    }

    // A malformed/expired JWT must not be reinterpreted as a legacy HMAC
    // credential. Two-part HMAC tokens remain accepted only for older clients.
    if (bearerToken.split('.').length === 3) return null;

    try {
      const { verifySessionToken: verifyInstToken } = await import('@/lib/auth/session');
      const instSession = await verifyInstToken(bearerToken);
      if (instSession && !(await isSessionRevoked(instSession.userId, instSession.issuedAt / 1000))) {
        if (!(await canUseAccount(instSession.userId, instSession.role, instSession.institutionId ?? null, (instSession as any).email))) return null;
        const rawName = String((instSession as any).name || '').trim();
        const nameParts = rawName ? rawName.split(/\s+/) : [];
        return {
          userId: String((instSession as any).userId || (instSession as any).sub || ''),
          email: String((instSession as any).email || ''),
          role: normalizeMobileRole((instSession as any).role),
          tenantId: String((instSession as any).institutionId || '') || null,
          firstName: nameParts[0] || '',
          lastName: nameParts.slice(1).join(' '),
        };
      }
    } catch {
      // Ignore fallback error
    }
  }

  return null;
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
