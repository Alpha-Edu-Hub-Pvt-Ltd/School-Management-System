import { createHash } from 'node:crypto';
import { jwtVerify } from 'jose';
import type { DispatchPushParams } from '@/lib/pushNotifications';

function getQStashConfig() {
  const token = process.env.QSTASH_TOKEN?.trim();
  const baseUrl = (process.env.QSTASH_URL?.trim() || 'https://qstash-eu-central-1.upstash.io').replace(/\/+$/, '');
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY?.trim();
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY?.trim();
  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '')
  ).replace(/\/+$/, '');

  return { token, baseUrl, currentSigningKey, nextSigningKey, appUrl };
}

export function isQStashConfigured(): boolean {
  const { token, appUrl } = getQStashConfig();
  return Boolean(token && appUrl && !appUrl.includes('localhost') && !appUrl.includes('127.0.0.1'));
}

export type BackgroundJobPayload = {
  type: 'push_notification';
  data: DispatchPushParams;
};

/**
 * Publishes a background job to Upstash QStash targeting `/api/jobs/dispatch`.
 * Returns `{ queued: true, messageId }` when accepted, or `{ queued: false }`
 * so callers can fall back to inline execution in local dev.
 */
export async function publishBackgroundJob(
  job: BackgroundJobPayload,
  options?: { delaySeconds?: number; retries?: number }
): Promise<{ queued: boolean; messageId?: string }> {
  const { token, baseUrl, appUrl } = getQStashConfig();
  if (!token || !appUrl || appUrl.includes('localhost') || appUrl.includes('127.0.0.1')) {
    return { queued: false };
  }

  const destination = `${appUrl}/api/jobs/dispatch`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'Upstash-Retries': String(options?.retries ?? 3),
  };
  if (options?.delaySeconds && options.delaySeconds > 0) {
    headers['Upstash-Delay'] = `${Math.floor(options.delaySeconds)}s`;
  }

  try {
    const res = await fetch(`${baseUrl}/v2/publish/${destination}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(job),
    });
    if (!res.ok) {
      return { queued: false };
    }
    const json = (await res.json().catch(() => ({}))) as { messageId?: string };
    return { queued: true, messageId: json.messageId };
  } catch {
    return { queued: false };
  }
}

async function verifyWithSigningKey(
  signature: string,
  signingKey: string,
  rawBody: string,
  expectedSub?: string
): Promise<boolean> {
  try {
    const keyBytes = new TextEncoder().encode(signingKey);
    const { payload } = await jwtVerify(signature, keyBytes, {
      issuer: 'Upstash',
      algorithms: ['HS256'],
    });
    if (expectedSub && typeof payload.sub === 'string' && payload.sub !== expectedSub) {
      return false;
    }
    if (typeof payload.body === 'string') {
      const expectedBodyHash = createHash('sha256').update(rawBody).digest('base64url');
      if (payload.body !== expectedBodyHash) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Verifies an incoming Upstash QStash webhook request using `Upstash-Signature`.
 */
export async function verifyQStashSignature(request: Request, rawBody: string): Promise<boolean> {
  const signature = request.headers.get('upstash-signature')?.trim();
  if (!signature) return false;

  const { currentSigningKey, nextSigningKey, appUrl } = getQStashConfig();
  const expectedSub = appUrl ? `${appUrl}/api/jobs/dispatch` : undefined;
  if (currentSigningKey && (await verifyWithSigningKey(signature, currentSigningKey, rawBody, expectedSub))) {
    return true;
  }
  if (nextSigningKey && (await verifyWithSigningKey(signature, nextSigningKey, rawBody, expectedSub))) {
    return true;
  }
  return false;
}
