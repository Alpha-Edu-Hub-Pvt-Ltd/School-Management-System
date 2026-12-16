import * as Sentry from '@sentry/nextjs';
import { getSentryDsn, scrubSentryBreadcrumb, scrubSentryEvent } from './src/lib/sentry';

const dsn = getSentryDsn();

if (dsn) {
  Sentry.init({
    dsn,
    enabled: true,
    includeServerName: false,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    tracesSampleRate: 0,
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
    beforeBreadcrumb(breadcrumb) {
      return scrubSentryBreadcrumb(breadcrumb);
    },
  });
}
