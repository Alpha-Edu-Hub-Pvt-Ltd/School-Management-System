import * as Sentry from '@sentry/nextjs';
import type { Breadcrumb, ErrorEvent } from '@sentry/nextjs';

const SENSITIVE_KEY_EXACT = new Set([
  'cookie',
  'cookies',
  'set-cookie',
  'authorization',
  'proxy-authorization',
  'x-api-key',
  'x-auth-token',
  'x-csrf-token',
  'x-forwarded-for',
  'x-real-ip',
  'cf-connecting-ip',
  'email',
  'student_email',
  'parent_email',
  'phone',
  'parent_phone',
  'mobile',
  'aadhaar',
  'address',
  'dob',
  'date_of_birth',
  'ip',
  'ip_address',
  'user_agent',
]);

const SENSITIVE_KEY_PATTERN =
  /(?:password|passwd|secret|token|cookie|jwt|authorization|connection_?string|db_?url|database_?url|direct_?url|redis_?url|private_?key|api_?key)/i;

const DB_URL_PATTERN = /\b(?:postgres(?:ql)?|rediss?|mysql|mongodb(?:\+srv)?):\/\/[^\s'"`<>]+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g;
const BEARER_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi;
const KEY_VALUE_SECRET_PATTERN =
  /\b(session_token|refresh_token|access_token|id_token|token|password|passwd|secret|api_key|apikey|jwt|authorization|cookie|database_url|direct_url|supabase_database_url|redis_url)\s*([=:])\s*([^\s&;"',}]+)/gi;
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

export function getSentryDsn(): string | undefined {
  const dsn = process.env.SENTRY_DSN?.trim();
  return dsn ? dsn : undefined;
}

export function isSentryEnabled(): boolean {
  return Boolean(getSentryDsn());
}

export function isSensitiveKey(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  return SENSITIVE_KEY_EXACT.has(normalized) || SENSITIVE_KEY_PATTERN.test(normalized);
}

export function scrubSensitiveString(input: string): string {
  return input
    .replace(DB_URL_PATTERN, '[REDACTED_DB_URL]')
    .replace(JWT_PATTERN, '[REDACTED_JWT]')
    .replace(BEARER_PATTERN, '$1 [REDACTED]')
    .replace(KEY_VALUE_SECRET_PATTERN, '$1$2[REDACTED]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]');
}

export function scrubSentryValue(
  value: unknown,
  seen: WeakSet<object> = new WeakSet<object>(),
  depth = 0
): unknown {
  if (typeof value === 'string') {
    return scrubSensitiveString(value);
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (depth >= 6) {
    return '[TRUNCATED]';
  }
  if (seen.has(value)) {
    return '[CIRCULAR]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => scrubSentryValue(item, seen, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = isSensitiveKey(k) ? '[REDACTED]' : scrubSentryValue(v, seen, depth + 1);
  }
  return out;
}

export function scrubSentryBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  return {
    ...breadcrumb,
    message: typeof breadcrumb.message === 'string' ? scrubSensitiveString(breadcrumb.message) : breadcrumb.message,
    data:
      breadcrumb.data && typeof breadcrumb.data === 'object'
        ? (scrubSentryValue(breadcrumb.data) as Record<string, unknown>)
        : breadcrumb.data,
  };
}

function scrubMechanismData(
  data: Record<string, string | boolean>
): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const [k, v] of Object.entries(data)) {
    if (isSensitiveKey(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = typeof v === 'string' ? scrubSensitiveString(v) : v;
    }
  }
  return out;
}

export function scrubSentryEvent<T extends ErrorEvent>(event: T): T {
  const scrubbed: T = { ...event };

  if (scrubbed.user) {
    const {
      email: _email,
      username: _username,
      ip_address: _ip,
      name: _name,
      geo: _geo,
      ...restUser
    } = scrubbed.user;
    if (Object.keys(restUser).length === 0) {
      delete scrubbed.user;
    } else {
      scrubbed.user = scrubSentryValue(restUser) as T['user'];
    }
  }

  if (scrubbed.request) {
    const reqCopy = { ...scrubbed.request };
    delete reqCopy.cookies;
    if ('env' in reqCopy) {
      delete (reqCopy as Record<string, unknown>).env;
    }
    if (reqCopy.headers && typeof reqCopy.headers === 'object') {
      const cleanHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(reqCopy.headers)) {
        cleanHeaders[k] = isSensitiveKey(k) ? '[REDACTED]' : scrubSensitiveString(String(v));
      }
      reqCopy.headers = cleanHeaders;
    }
    if (typeof reqCopy.url === 'string') {
      reqCopy.url = scrubSensitiveString(reqCopy.url);
    }
    if (typeof reqCopy.query_string === 'string') {
      reqCopy.query_string = scrubSensitiveString(reqCopy.query_string);
    } else if (reqCopy.query_string && typeof reqCopy.query_string === 'object') {
      reqCopy.query_string = scrubSentryValue(reqCopy.query_string) as typeof reqCopy.query_string;
    }
    if (reqCopy.data !== undefined) {
      reqCopy.data = scrubSentryValue(reqCopy.data);
    }
    scrubbed.request = reqCopy;
  }

  if (typeof scrubbed.message === 'string') {
    scrubbed.message = scrubSensitiveString(scrubbed.message);
  }

  if (scrubbed.logentry) {
    scrubbed.logentry = {
      ...scrubbed.logentry,
      message:
        typeof scrubbed.logentry.message === 'string'
          ? scrubSensitiveString(scrubbed.logentry.message)
          : scrubbed.logentry.message,
      params: Array.isArray(scrubbed.logentry.params)
        ? (scrubSentryValue(scrubbed.logentry.params) as unknown[])
        : scrubbed.logentry.params,
    };
  }

  if (scrubbed.exception?.values) {
    scrubbed.exception = {
      ...scrubbed.exception,
      values: scrubbed.exception.values.map((ex) => ({
        ...ex,
        value: typeof ex.value === 'string' ? scrubSensitiveString(ex.value) : ex.value,
        mechanism: ex.mechanism?.data
            ? { ...ex.mechanism, data: scrubMechanismData(ex.mechanism.data) }
            : ex.mechanism,
      })),
    };
  }

  if (Array.isArray(scrubbed.breadcrumbs)) {
    scrubbed.breadcrumbs = scrubbed.breadcrumbs.map(scrubSentryBreadcrumb);
  }

  if (scrubbed.extra) {
    scrubbed.extra = scrubSentryValue(scrubbed.extra) as T['extra'];
  }

  if (scrubbed.contexts) {
    scrubbed.contexts = scrubSentryValue(scrubbed.contexts) as T['contexts'];
  }

  if (scrubbed.tags) {
    scrubbed.tags = scrubSentryValue(scrubbed.tags) as T['tags'];
  }

  return scrubbed;
}

export function captureServerException(
  error: unknown,
  context?: {
    requestId?: string;
    tenantId?: string;
    context?: string;
    metadata?: Record<string, unknown>;
  }
): void {
  if (typeof window !== 'undefined' || !isSentryEnabled()) {
    return;
  }

  Sentry.withScope((scope) => {
    if (context?.requestId) {
      scope.setTag('requestId', context.requestId);
    }
    if (context?.tenantId) {
      scope.setTag('tenantId', context.tenantId);
    }
    if (context?.context) {
      scope.setContext('app_context', { location: scrubSensitiveString(context.context) });
    }
    if (context?.metadata) {
      scope.setExtras(scrubSentryValue(context.metadata) as Record<string, unknown>);
    }
    Sentry.captureException(error);
  });
}
