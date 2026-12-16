import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { ErrorEvent } from '@sentry/nextjs';

import {
  captureServerException,
  getSentryDsn,
  isSentryEnabled,
  scrubSensitiveString,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from '@/lib/sentry';
import { onRequestError, register } from '@/instrumentation';

test('Sentry cleanly no-ops when SENTRY_DSN is unset or empty', async () => {
  const prevDsn = process.env.SENTRY_DSN;
  try {
    delete process.env.SENTRY_DSN;
    assert.equal(getSentryDsn(), undefined);
    assert.equal(isSentryEnabled(), false);

    await assert.doesNotReject(() => register());
    assert.doesNotThrow(() => {
      onRequestError(
        new Error('test error'),
        { path: '/api/health', method: 'GET', headers: {} },
        {
          routerKind: 'App Router',
          routePath: '/api/health',
          routeType: 'route',
          renderSource: 'server-rendering',
          revalidateReason: undefined,
        }
      );
      captureServerException(new Error('captured error'), { requestId: 'req-1' });
    });

    process.env.SENTRY_DSN = '   ';
    assert.equal(getSentryDsn(), undefined);
    assert.equal(isSentryEnabled(), false);

    process.env.SENTRY_DSN = 'https://public@example.ingest.sentry.io/1';
    assert.equal(getSentryDsn(), 'https://public@example.ingest.sentry.io/1');
    assert.equal(isSentryEnabled(), true);
  } finally {
    if (prevDsn === undefined) {
      delete process.env.SENTRY_DSN;
    } else {
      process.env.SENTRY_DSN = prevDsn;
    }
  }
});

test('scrubSentryEvent removes PII, JWTs, cookies, headers, and database URLs', () => {
  const fakeJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEifQ.sig1234567890';
  const fakePgUrl = 'postgresql://postgres:supersecret@db.example.supabase.co:5432/postgres';
  const fakeRedisUrl = 'rediss://default:redispass@cache.upstash.io:6379';

  const event: ErrorEvent = {
    type: undefined,
    message: `Query failed on ${fakePgUrl} for admin@school.edu with Bearer ${fakeJwt}`,
    user: {
      id: 'user-uuid',
      email: 'student@school.edu',
      username: 'rahul',
      ip_address: '203.0.113.10',
    },
    request: {
      url: `https://alphaeduhub.in/api/auth/login?token=${fakeJwt}&email=student@school.edu`,
      query_string: `session_token=abc12345&page=2`,
      cookies: { session_token: fakeJwt },
      headers: {
        authorization: `Bearer ${fakeJwt}`,
        cookie: `session_token=${fakeJwt}; refresh_token=xyz`,
        'x-forwarded-for': '203.0.113.10',
        'x-request-id': 'req-42',
      },
      data: {
        password: 'MySecretPassword123',
        aadhaar: '1234-5678-9012',
        redis_url: fakeRedisUrl,
        grade: 'Class 10',
      },
    },
    exception: {
      values: [
        {
          type: 'Error',
          value: `Connection error ${fakePgUrl} jwt=${fakeJwt}`,
        },
      ],
    },
    breadcrumbs: [
      scrubSentryBreadcrumb({
        message: `User parent@school.edu hit ${fakeRedisUrl}`,
        data: { token: fakeJwt, safeCount: 12 },
      }),
    ],
    extra: {
      database_url: fakePgUrl,
      tenantId: '11111111-1111-4111-8111-111111111111',
    },
  };

  const scrubbed = scrubSentryEvent(event);

  // User PII stripped
  assert.equal(scrubbed.user?.email, undefined);
  assert.equal(scrubbed.user?.username, undefined);
  assert.equal(scrubbed.user?.ip_address, undefined);

  // Request cookies, headers, query, body scrubbed
  assert.equal(scrubbed.request?.cookies, undefined);
  assert.equal(scrubbed.request?.headers?.authorization, '[REDACTED]');
  assert.equal(scrubbed.request?.headers?.cookie, '[REDACTED]');
  assert.equal(scrubbed.request?.headers?.['x-forwarded-for'], '[REDACTED]');
  assert.equal(scrubbed.request?.headers?.['x-request-id'], 'req-42');
  assert.equal((scrubbed.request?.data as Record<string, unknown>)?.password, '[REDACTED]');
  assert.equal((scrubbed.request?.data as Record<string, unknown>)?.aadhaar, '[REDACTED]');
  assert.equal((scrubbed.request?.data as Record<string, unknown>)?.redis_url, '[REDACTED]');
  assert.equal((scrubbed.request?.data as Record<string, unknown>)?.grade, 'Class 10');

  // Serialized payload must not leak any secret, JWT, email, or DB URL
  const serialized = JSON.stringify(scrubbed);
  assert.equal(serialized.includes(fakeJwt), false);
  assert.equal(serialized.includes(fakePgUrl), false);
  assert.equal(serialized.includes(fakeRedisUrl), false);
  assert.equal(serialized.includes('student@school.edu'), false);
  assert.equal(serialized.includes('admin@school.edu'), false);
  assert.equal(serialized.includes('parent@school.edu'), false);
  assert.equal(serialized.includes('MySecretPassword123'), false);
  assert.equal(serialized.includes('1234-5678-9012'), false);
  assert.equal(serialized.includes('11111111-1111-4111-8111-111111111111'), true);
});

test('scrubSensitiveString handles nested credentials cleanly', () => {
  const input = 'DB=postgresql://u:p@host:5432/db token=secret123 email=a@b.co';
  const out = scrubSensitiveString(input);
  assert.equal(out.includes('postgresql://'), false);
  assert.equal(out.includes('secret123'), false);
  assert.equal(out.includes('a@b.co'), false);
});

test('Composite index migration and .env.example contain required definitions', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'prisma/operational/013_composite_performance_indexes.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');

  assert.match(
    sql,
    /CREATE INDEX IF NOT EXISTS\s+\S+\s+ON\s+(?:public\.)?institutional_students\s*\(\s*institution_id,\s*class_grade,\s*section\s*\)\s*WHERE\s+deleted_at\s+IS\s+NULL/i
  );
  assert.match(
    sql,
    /CREATE INDEX IF NOT EXISTS\s+\S+\s+ON\s+(?:public\.)?institutional_attendance_records\s*\(\s*institution_id,\s*student_id,\s*date\s*\)/i
  );
  assert.match(
    sql,
    /CREATE INDEX IF NOT EXISTS\s+\S+\s+ON\s+(?:public\.)?institutional_exam_marks\s*\(\s*institution_id,\s*exam_id,\s*student_id\s*\)/i
  );
  assert.match(
    sql,
    /CREATE INDEX IF NOT EXISTS\s+\S+\s+ON\s+(?:public\.)?homeroom_messages\s*\(\s*institution_id,\s*student_id,\s*homeroom_teacher_id,\s*created_at\s+DESC\s*\)/i
  );

  const envExample = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');
  assert.match(envExample, /^SENTRY_DSN=""$/m);
});
