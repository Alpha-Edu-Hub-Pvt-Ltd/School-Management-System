import * as Sentry from '@sentry/nextjs';
import { isSentryEnabled } from '@/lib/sentry';

export async function register() {
  if (!isSentryEnabled()) {
    return;
  }

  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('../sentry.server.config');
  }
}

export const onRequestError: typeof Sentry.captureRequestError = (...args) => {
  if (!isSentryEnabled()) {
    return;
  }
  return Sentry.captureRequestError(...args);
};
