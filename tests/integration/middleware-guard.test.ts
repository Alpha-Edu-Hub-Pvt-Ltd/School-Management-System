import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

import { middleware } from '@/middleware';
import { createSessionToken } from '@/lib/jwt';
import { Role } from '@/types';

test('Edge middleware redirects unauthenticated protected portal requests to /login', async () => {
  const protectedPaths = [
    '/institution',
    '/institution/classes',
    '/institution/students',
    '/operations',
    '/operations/library',
    '/teacher',
    '/new-superadmin',
    '/super-admin/institutions/11111111-1111-4111-8111-111111111111',
    '/new-teacher',
  ];

  for (const p of protectedPaths) {
    const req = new NextRequest(`http://localhost:3000${p}`, {
      headers: {
        // Attempted client-side header spoofing must be stripped and rejected
        'x-user-role': 'SUPER_ADMIN',
        'x-user-id': 'spoofed-id',
      },
    });
    const res = await middleware(req);
    assert.equal(res.status, 307, `Expected 307 redirect for unauthenticated ${p}`);
    const location = res.headers.get('location') || '';
    assert.ok(location.includes('/login?redirect='), `Expected /login redirect for ${p}, got ${location}`);
  }
});

test('Edge middleware allows /institution/payment redirector without blocking onboarding links', async () => {
  const req = new NextRequest('http://localhost:3000/institution/payment?institutionId=11111111-1111-4111-8111-111111111111');
  const res = await middleware(req);
  assert.equal(res.status, 200);
});

test('Edge middleware blocks cross-role access and passes valid authenticated roles', async () => {
  const teacherToken = await createSessionToken(
    {
      sub: 'teacher-1',
      tenantId: '11111111-1111-4111-8111-111111111111',
      role: Role.TEACHER,
      email: 'teacher@school.edu',
      mustChangePassword: false,
    },
    '1h'
  );

  // Teacher visiting /institution/classes -> /unauthorized
  const teacherToInst = new NextRequest('http://localhost:3000/institution/classes', {
    headers: { cookie: `session_token=${teacherToken}` },
  });
  const blockedRes = await middleware(teacherToInst);
  assert.equal(blockedRes.status, 307);
  assert.ok((blockedRes.headers.get('location') || '').endsWith('/unauthorized'));

  // Teacher visiting /teacher -> allowed (200)
  const teacherHome = new NextRequest('http://localhost:3000/teacher', {
    headers: { cookie: `session_token=${teacherToken}` },
  });
  const allowedTeacherRes = await middleware(teacherHome);
  assert.equal(allowedTeacherRes.status, 200);

  // Admin visiting /new-superadmin -> /unauthorized
  const adminToken = await createSessionToken(
    {
      sub: 'admin-1',
      tenantId: '11111111-1111-4111-8111-111111111111',
      role: Role.ADMIN,
      email: 'admin@school.edu',
      mustChangePassword: false,
    },
    '1h'
  );
  const adminToSuper = new NextRequest('http://localhost:3000/new-superadmin', {
    headers: { cookie: `session_token=${adminToken}` },
  });
  const adminBlocked = await middleware(adminToSuper);
  assert.equal(adminBlocked.status, 307);
  assert.ok((adminBlocked.headers.get('location') || '').endsWith('/unauthorized'));

  // Super Admin visiting /new-superadmin -> allowed (200)
  const superToken = await createSessionToken(
    {
      sub: 'super-1',
      tenantId: null,
      role: Role.SUPER_ADMIN,
      email: 'roshanjameer458@gmail.com',
      mustChangePassword: false,
    },
    '1h'
  );
  const superReq = new NextRequest('http://localhost:3000/new-superadmin', {
    headers: { cookie: `session_token=${superToken}` },
  });
  const superRes = await middleware(superReq);
  assert.equal(superRes.status, 200);
});

test('Retired /new-student dashboard routes redirect to /login?studentApp=1 even with a valid student session', async () => {
  const unauthStudentReq = new NextRequest('http://localhost:3000/new-student');
  const unauthRes = await middleware(unauthStudentReq);
  assert.equal(unauthRes.status, 307);
  assert.ok((unauthRes.headers.get('location') || '').endsWith('/login?studentApp=1'));

  const studentToken = await createSessionToken(
    {
      sub: 'student-1',
      tenantId: '11111111-1111-4111-8111-111111111111',
      role: Role.STUDENT,
      email: 'student@school.edu',
      mustChangePassword: false,
    },
    '1h'
  );

  const authedStudentReq = new NextRequest('http://localhost:3000/new-student/exams', {
    headers: { cookie: `session_token=${studentToken}` },
  });
  const authedRes = await middleware(authedStudentReq);
  assert.equal(authedRes.status, 307);
  assert.ok((authedRes.headers.get('location') || '').endsWith('/login?studentApp=1'));
});

test('Edge middleware blocks cross-origin and cross-site mutating API requests (CSRF)', async () => {
  const adminToken = await createSessionToken(
    {
      sub: 'admin-csrf-test',
      tenantId: '11111111-1111-4111-8111-111111111111',
      role: Role.ADMIN,
      email: 'admin@school.edu',
      mustChangePassword: false,
    },
    '1h'
  );

  const crossOriginReq = new NextRequest('http://localhost:3000/api/institution/notices', {
    method: 'POST',
    headers: {
      cookie: `session_token=${adminToken}`,
      origin: 'https://evil-attacker.example.com',
      host: 'localhost:3000',
    },
  });
  const crossOriginRes = await middleware(crossOriginReq);
  assert.equal(crossOriginRes.status, 403);

  // An Authorization header must not disable CSRF checks when the request
  // also carries the browser's cookie session.
  const cookieAndBearerCrossOrigin = new NextRequest('http://localhost:3000/api/institution/notices', {
    method: 'POST',
    headers: {
      cookie: `session_token=${adminToken}`,
      authorization: `Bearer ${adminToken}`,
      origin: 'https://evil-attacker.example.com',
      host: 'localhost:3000',
    },
  });
  const cookieAndBearerRes = await middleware(cookieAndBearerCrossOrigin);
  assert.equal(cookieAndBearerRes.status, 403);

  const crossSiteFetchReq = new NextRequest('http://localhost:3000/api/institution/notices', {
    method: 'DELETE',
    headers: {
      cookie: `session_token=${adminToken}`,
      'sec-fetch-site': 'cross-site',
      host: 'localhost:3000',
    },
  });
  const crossSiteRes = await middleware(crossSiteFetchReq);
  assert.equal(crossSiteRes.status, 403);

  const sameOriginReq = new NextRequest('http://localhost:3000/api/institution/notices', {
    method: 'POST',
    headers: {
      cookie: `session_token=${adminToken}`,
      origin: 'http://localhost:3000',
      'sec-fetch-site': 'same-origin',
      host: 'localhost:3000',
    },
  });
  const sameOriginRes = await middleware(sameOriginReq);
  assert.equal(sameOriginRes.status, 200);

  const refreshCookieCrossOrigin = new NextRequest('http://localhost:3000/api/auth/refresh', {
    method: 'POST',
    headers: {
      cookie: 'refresh_token=opaque-refresh-credential',
      origin: 'https://evil-attacker.example.com',
      host: 'localhost:3000',
      'sec-fetch-site': 'cross-site',
    },
  });
  const refreshCsrfRes = await middleware(refreshCookieCrossOrigin);
  assert.equal(refreshCsrfRes.status, 403);

  const refreshCookieCrossSiteWithoutOrigin = new NextRequest('http://localhost:3000/api/auth/refresh', {
    method: 'POST',
    headers: {
      cookie: 'refresh_token=opaque-refresh-credential',
      host: 'localhost:3000',
      'sec-fetch-site': 'cross-site',
    },
  });
  const refreshNoOriginRes = await middleware(refreshCookieCrossSiteWithoutOrigin);
  assert.equal(refreshNoOriginRes.status, 403);
});
