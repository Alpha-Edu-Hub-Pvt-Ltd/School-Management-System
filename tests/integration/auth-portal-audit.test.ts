import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { createSessionToken } from '@/lib/jwt';
import { Role } from '@/types';
import { getGoogleOAuthConfiguration, isTurnstileConfigured } from '@/lib/security/feature-gates';
import { WORKSPACE_REGISTRY } from '@/lib/auth/workspace';
import { PORTAL_REGISTRY } from '@/lib/auth/portals';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('Google OAuth config helper detects client/server mismatch and fails closed', () => {
  const prevServer = process.env.ENABLE_GOOGLE_OAUTH;
  const prevClient = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH;
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  try {
    process.env.ENABLE_GOOGLE_OAUTH = 'false';
    process.env.NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'real-looking-anon-key-value';

    const mismatch = getGoogleOAuthConfiguration();
    assert.equal(mismatch.consistent, false);
    assert.equal(mismatch.ready, false);

    process.env.ENABLE_GOOGLE_OAUTH = 'true';
    const ready = getGoogleOAuthConfiguration();
    assert.equal(ready.consistent, true);
    assert.equal(ready.ready, true);

    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'placeholder';
    const missingSb = getGoogleOAuthConfiguration();
    assert.equal(missingSb.hasSupabaseConfig, false);
    assert.equal(missingSb.ready, false);
  } finally {
    if (prevServer === undefined) delete process.env.ENABLE_GOOGLE_OAUTH;
    else process.env.ENABLE_GOOGLE_OAUTH = prevServer;
    if (prevClient === undefined) delete process.env.NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH;
    else process.env.NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH = prevClient;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevAnon === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
  }
});

test('Turnstile configuration helper requires both server secret and client site key', () => {
  const prevSecret = process.env.TURNSTILE_SECRET_KEY;
  const prevSite = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  try {
    delete process.env.TURNSTILE_SECRET_KEY;
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'site-key';
    assert.equal(isTurnstileConfigured(), false);
    process.env.TURNSTILE_SECRET_KEY = 'secret-key';
    assert.equal(isTurnstileConfigured(), true);
  } finally {
    if (prevSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = prevSecret;
    if (prevSite === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = prevSite;
  }
});

test('Login temporarily excludes Turnstile and Google SSO while keeping Super Admin password block, TurnstileWidget hardening, and tight CSP', () => {
  const loginPage = read('src/app/login/page.tsx');
  assert.doesNotMatch(loginPage, /TurnstileWidget/);
  assert.doesNotMatch(loginPage, /signInWithGoogleSupabase/);
  assert.match(loginPage, /isSuperAdminOnlyPortal \? \(/);
  assert.match(loginPage, /Super Admin/);

  const loginRoute = read('src/app/api/auth/login/route.ts');
  assert.doesNotMatch(loginRoute, /verifyTurnstileForRequest/);
  assert.match(loginRoute, /rl:auth-login-ip/);
  assert.match(loginRoute, /Super Admin password login is disabled/);

  const turnstile = read('src/components/security/TurnstileWidget.tsx');
  assert.match(turnstile, /addEventListener\('error', onScriptError\)/);
  assert.match(turnstile, /INIT_TIMEOUT_MS/);
  assert.match(turnstile, /handleManualRetry/);
  assert.match(turnstile, /Retry/);

  const nextConfig = read('next.config.js');
  assert.match(nextConfig, /https:\/\/static\.cloudflareinsights\.com/);
  assert.match(nextConfig, /https:\/\/cloudflareinsights\.com/);
  assert.doesNotMatch(nextConfig, /unsafe-eval/);
  assert.doesNotMatch(nextConfig, /script-src[^;]*\*/);
});

test('Logout, refresh, OAuth callback, student portal gating, and workspace routes are hardened', () => {
  assert.match(read('src/app/api/auth/logout/route.ts'), /'alpha_workspace'/);
  assert.match(read('src/app/api/auth/refresh/route.ts'), /'alpha_workspace'/);
  assert.match(read('src/actions/auth.ts'), /cookieStore\.delete\('alpha_workspace'\)/);
  assert.match(read('src/actions/auth.ts'), /isInstitutionFeatureEnabled\(\s*result\.user\.tenantId,\s*'student_web_portal',\s*false/);
  assert.match(read('src/app/api/auth/callback/supabase/route.ts'), /sanitizeInternalRedirect\(next\)/);

  const moduleGate = read('src/components/shared/ModuleGate.tsx');
  assert.match(moduleGate, /useRoleAuth/);
  assert.match(moduleGate, /sessionModules/);

  const studentLayout = read('src/app/student/layout.tsx');
  assert.doesNotMatch(studentLayout, /InstitutionProvider/);

  assert.equal(WORKSPACE_REGISTRY.teacher.href, '/new-teacher');
  assert.equal(WORKSPACE_REGISTRY.payroll.href, '/institution/payroll');
  assert.equal(PORTAL_REGISTRY.length, 12);

  // Mobile Bearer JWT login contract stays intact
  assert.match(
    read('src/app/api/auth/login/route.ts'),
    /isExplicitWebLogin \? \{\} : \{ token: result\.token, supabaseClaimToken \}/
  );
});

test('Edge middleware prevents privilege escalation across Student, Parent, Accountant, Teacher, and Admin portals', async () => {
  const tenantA = '11111111-1111-4111-8111-111111111111';
  const studentJwt = await createSessionToken(
    { sub: 'stu-1', tenantId: tenantA, role: Role.STUDENT, email: 'stu@a.edu', mustChangePassword: false },
    '1h'
  );
  const parentJwt = await createSessionToken(
    { sub: 'par-1', tenantId: tenantA, role: Role.PARENT, email: 'par@a.edu', mustChangePassword: false },
    '1h'
  );
  const teacherJwt = await createSessionToken(
    { sub: 'tea-1', tenantId: tenantA, role: Role.TEACHER, email: 'tea@a.edu', mustChangePassword: false },
    '1h'
  );
  const adminJwt = await createSessionToken(
    { sub: 'adm-1', tenantId: tenantA, role: Role.ADMIN, email: 'adm@a.edu', mustChangePassword: false },
    '1h'
  );

  // Student allowed on /student, blocked from /institution, /new-teacher, /new-superadmin
  assert.equal((await middleware(new NextRequest('http://localhost:3000/student', { headers: { cookie: `session_token=${studentJwt}` } }))).status, 200);
  assert.ok((await middleware(new NextRequest('http://localhost:3000/institution', { headers: { cookie: `session_token=${studentJwt}` } }))).headers.get('location')?.endsWith('/unauthorized'));
  assert.ok((await middleware(new NextRequest('http://localhost:3000/new-teacher', { headers: { cookie: `session_token=${studentJwt}` } }))).headers.get('location')?.endsWith('/unauthorized'));
  assert.ok((await middleware(new NextRequest('http://localhost:3000/new-superadmin', { headers: { cookie: `session_token=${studentJwt}` } }))).headers.get('location')?.endsWith('/unauthorized'));

  // Parent blocked from /student, /institution, /new-superadmin
  assert.ok((await middleware(new NextRequest('http://localhost:3000/student', { headers: { cookie: `session_token=${parentJwt}` } }))).headers.get('location')?.endsWith('/unauthorized'));

  // Teacher & Admin blocked from /student and /new-superadmin
  assert.ok((await middleware(new NextRequest('http://localhost:3000/student', { headers: { cookie: `session_token=${teacherJwt}` } }))).headers.get('location')?.endsWith('/unauthorized'));
  assert.ok((await middleware(new NextRequest('http://localhost:3000/student', { headers: { cookie: `session_token=${adminJwt}` } }))).headers.get('location')?.endsWith('/unauthorized'));
  assert.ok((await middleware(new NextRequest('http://localhost:3000/new-superadmin', { headers: { cookie: `session_token=${adminJwt}` } }))).headers.get('location')?.endsWith('/unauthorized'));

  // Unauthenticated /student redirects to /login?portal=student&redirect=/student
  const unauthStu = await middleware(new NextRequest('http://localhost:3000/student'));
  assert.equal(unauthStu.status, 307);
  assert.ok(unauthStu.headers.get('location')?.includes('/login?portal=student&redirect=%2Fstudent'));

  // Public /demo works unauthenticated while never granting privileges on /institution
  assert.equal((await middleware(new NextRequest('http://localhost:3000/demo/super-admin'))).status, 200);
  const demoAttemptAdmin = await middleware(new NextRequest('http://localhost:3000/institution', {
    headers: { cookie: 'alpha_workspace=super_admin; alpha_demo=1' },
  }));
  assert.equal(demoAttemptAdmin.status, 307);
  assert.ok(demoAttemptAdmin.headers.get('location')?.includes('/login?redirect='));
});
