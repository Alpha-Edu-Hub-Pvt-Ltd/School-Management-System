export interface TurnstileVerificationResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

/**
 * Verifies a Cloudflare Turnstile token against siteverify.
 * Native mobile clients and automated tests without an Origin header are allowed
 * when no token is supplied; browser POST requests with an Origin header must
 * provide a valid Turnstile token whenever both keys are configured.
 */
export async function verifyTurnstileForRequest(
  request: Request,
  token: string | null | undefined,
  options?: { requireOnBrowser?: boolean; alwaysRequireInProd?: boolean }
): Promise<TurnstileVerificationResult> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();

  if (!secretKey || !siteKey) {
    return { ok: true, skipped: true };
  }

  const trimmedToken = typeof token === 'string' ? token.trim() : '';
  const isBrowserSignal = Boolean(
    request.headers.get('origin') ||
      request.headers.get('referer') ||
      request.headers.get('x-client-platform') === 'web'
  );
  const mustVerify =
    options?.alwaysRequireInProd && process.env.NODE_ENV === 'production'
      ? true
      : options?.requireOnBrowser !== false && isBrowserSignal;

  if (!trimmedToken) {
    if (mustVerify) {
      return { ok: false, error: 'Please complete the security verification check.' };
    }
    return { ok: true, skipped: true };
  }

  try {
    const formData = new URLSearchParams();
    formData.set('secret', secretKey);
    formData.set('response', trimmedToken);

    const ip =
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    if (ip) {
      formData.set('remoteip', ip);
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });

    if (!res.ok) {
      return { ok: false, error: 'Security verification service unavailable. Please try again.' };
    }

    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!data.success) {
      return { ok: false, error: 'Security check failed or expired. Please try again.' };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not verify security check. Please try again.' };
  }
}
