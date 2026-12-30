#!/usr/bin/env node
/**
 * Alpha Edu Hub — Safe Multi-Role Load & Non-Functional Benchmark Script
 *
 * Strictly read-only (GET) across public, Admin, Teacher, Operations, Student,
 * and Super Admin routes. Uses real JWT session tokens minted from `.env` + DB
 * for local/staging runs so auth, Redis revocation, L1/L2 cache, and Postgres
 * pooling are exercised end-to-end without mutating business data.
 *
 * Usage:
 *   node scripts/load-test.mjs --base-url http://127.0.0.1:3099
 *   node scripts/load-test.mjs --base-url http://127.0.0.1:3099 --stages 1,5,10,20,35 --duration 8
 *   node scripts/load-test.mjs --base-url https://staging.example.com --suite public --stages 1,5,10
 *   node scripts/load-test.mjs --base-url http://127.0.0.1:3099 --out docs/load-test-results.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// ---------------------------------------------------------------------------
// CLI Args & Env Loading
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const opts = {
    baseUrl: 'http://127.0.0.1:3099',
    stages: [1, 5, 10, 20, 35],
    durationSec: 8,
    timeoutMs: 15000,
    suite: 'all',
    out: '',
    noDbAuth: false,
    skipCold: false,
    skipBreakdown: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--base-url' && argv[i + 1]) opts.baseUrl = argv[++i].replace(/\/+$/, '');
    else if (a === '--stages' && argv[i + 1]) {
      opts.stages = argv[++i]
        .split(',')
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0 && n <= 200);
    } else if (a === '--duration' && argv[i + 1]) opts.durationSec = Math.max(2, parseInt(argv[++i], 10) || 8);
    else if (a === '--timeout' && argv[i + 1]) opts.timeoutMs = Math.max(1000, parseInt(argv[++i], 10) || 15000);
    else if (a === '--suite' && argv[i + 1]) opts.suite = argv[++i];
    else if (a === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (a === '--no-db-auth') opts.noDbAuth = true;
    else if (a === '--skip-cold') opts.skipCold = true;
    else if (a === '--skip-breakdown') opts.skipBreakdown = true;
    else if (a === '--help' || a === '-h') {
      console.log(`Usage: node scripts/load-test.mjs [options]
  --base-url <url>     Target server URL (default: http://127.0.0.1:3099)
  --stages <csv>       Concurrency stages (default: 1,5,10,20,35)
  --duration <sec>     Seconds per mixed-load stage (default: 8)
  --timeout <ms>       Per-request timeout ms (default: 15000)
  --suite <name>       all|public|admin|teacher|ops|student|superadmin (default: all)
  --out <path>         Write full JSON metrics report to file
  --no-db-auth         Only run unauthenticated/public endpoints
  --skip-cold          Skip single-request cold baseline pass
  --skip-breakdown     Skip per-endpoint warm sequential breakdown`);
      process.exit(0);
    }
  }
  return opts;
}

function loadDotEnv(filePath = path.resolve(process.cwd(), '.env')) {
  if (!fs.existsSync(filePath)) return;
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (process.env[key]) continue;
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}

// ---------------------------------------------------------------------------
// Auth Token Minting (matches src/lib/jwt.ts exactly)
// ---------------------------------------------------------------------------
async function mintRoleCookies() {
  const dbUrl = (process.env.SUPABASE_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  const jwtSecret = (process.env.JWT_SECRET || '').trim();
  if (!dbUrl || !jwtSecret) {
    throw new Error('DATABASE_URL and JWT_SECRET are required in .env to mint authenticated load-test cookies.');
  }

  const { Pool } = require('pg');
  const { SignJWT } = require('jose');
  const key = new TextEncoder().encode(jwtSecret);

  const pool = new Pool({
    connectionString: dbUrl,
    ssl: { rejectUnauthorized: false },
    max: 2,
    connectionTimeoutMillis: 8000,
  });

  const sign = async ({ sub, role, tenantId, email, firstName, lastName = '' }) =>
    new SignJWT({
      sub,
      role,
      tenantId,
      email,
      firstName,
      lastName,
      issuedAtMs: Date.now(),
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer('https://alphaeduhub.in')
      .setAudience('alphaeduhub-web')
      .setIssuedAt()
      .setExpirationTime('2h')
      .sign(key);

  try {
    const [instRes, teacherRes, opsRes, studentRes, superRes] = await Promise.all([
      pool.query(`SELECT id, name, contact_email FROM institutions WHERE LOWER(status) = 'active' ORDER BY created_at ASC LIMIT 1`),
      pool.query(`SELECT id, institution_id, full_name, email FROM institutional_staff WHERE portal_role = 'TEACHER' AND LOWER(status) = 'active' ORDER BY created_at ASC LIMIT 1`),
      pool.query(`SELECT id, institution_id, full_name, email FROM institutional_staff WHERE portal_role = 'OPERATIONS' AND LOWER(status) = 'active' ORDER BY created_at ASC LIMIT 1`),
      pool.query(`SELECT id, institution_id, full_name, student_email FROM institutional_students WHERE deleted_at IS NULL AND LOWER(COALESCE(status, 'active')) = 'active' ORDER BY created_at ASC LIMIT 1`),
      pool.query(`SELECT id, full_name, email FROM platform_users WHERE LOWER(role) = 'super_admin' AND LOWER(COALESCE(status, 'active')) = 'active' ORDER BY created_at ASC LIMIT 1`),
    ]);

    const cookies = {};
    const actors = {};

    const inst = instRes.rows[0];
    if (inst) {
      cookies.admin = `session_token=${await sign({
        sub: inst.id,
        role: 'ADMIN',
        tenantId: inst.id,
        email: inst.contact_email || 'admin@example.com',
        firstName: inst.name || 'Admin',
      })}`;
      actors.admin = { id: inst.id, tenantId: inst.id, name: inst.name };
    }

    const teacher = teacherRes.rows[0];
    if (teacher) {
      cookies.teacher = `session_token=${await sign({
        sub: teacher.id,
        role: 'TEACHER',
        tenantId: teacher.institution_id,
        email: teacher.email || 'teacher@example.com',
        firstName: teacher.full_name || 'Teacher',
      })}`;
      actors.teacher = { id: teacher.id, tenantId: teacher.institution_id, name: teacher.full_name };
    }

    const ops = opsRes.rows[0];
    if (ops) {
      cookies.ops = `session_token=${await sign({
        sub: ops.id,
        role: 'OPERATIONS',
        tenantId: ops.institution_id,
        email: ops.email || 'ops@example.com',
        firstName: ops.full_name || 'Operations',
      })}`;
      actors.ops = { id: ops.id, tenantId: ops.institution_id, name: ops.full_name };
    }

    const student = studentRes.rows[0];
    if (student) {
      cookies.student = `session_token=${await sign({
        sub: student.id,
        role: 'STUDENT',
        tenantId: student.institution_id,
        email: student.student_email || 'student@example.com',
        firstName: student.full_name || 'Student',
      })}`;
      actors.student = { id: student.id, tenantId: student.institution_id, name: student.full_name };
    }

    const sa = superRes.rows[0];
    if (sa) {
      cookies.superadmin = `session_token=${await sign({
        sub: sa.id,
        role: 'SUPER_ADMIN',
        tenantId: null,
        email: sa.email,
        firstName: sa.full_name || 'Super Admin',
      })}`;
      actors.superadmin = { id: sa.id, name: sa.full_name };
    }

    return { cookies, actors };
  } finally {
    await pool.end();
  }
}

// ---------------------------------------------------------------------------
// Endpoint Catalog & Weighted Mix
// ---------------------------------------------------------------------------
function buildEndpoints(suite, cookies) {
  const today = new Date().toISOString().slice(0, 10);
  const all = [
    // Public
    { name: 'public:health', group: 'public', path: '/api/health', role: null, weight: 4 },
    { name: 'public:login-page', group: 'public', path: '/login', role: null, weight: 2 },
    // Auth session probe
    { name: 'auth:session', group: 'admin', path: '/api/auth/session', role: 'admin', weight: 6 },
    // Institution Admin
    { name: 'admin:data', group: 'admin', path: '/api/institution/data', role: 'admin', weight: 8 },
    { name: 'admin:students', group: 'admin', path: '/api/institution/students', role: 'admin', weight: 6 },
    { name: 'admin:classes', group: 'admin', path: '/api/institution/classes', role: 'admin', weight: 5 },
    { name: 'admin:attendance', group: 'admin', path: `/api/institution/attendance?date=${today}`, role: 'admin', weight: 5 },
    { name: 'admin:fees', group: 'admin', path: '/api/institution/fees', role: 'admin', weight: 5 },
    { name: 'admin:analysis', group: 'admin', path: '/api/institution/analysis', role: 'admin', weight: 4 },
    { name: 'admin:timetable', group: 'admin', path: '/api/institution/timetable?view=auto', role: 'admin', weight: 3 },
    { name: 'admin:activity-logs', group: 'admin', path: '/api/institution/activity-logs', role: 'admin', weight: 2 },
    // Teacher
    { name: 'teacher:dashboard', group: 'teacher', path: '/api/teacher/dashboard', role: 'teacher', weight: 10 },
    { name: 'teacher:assignments', group: 'teacher', path: '/api/teacher/assignments', role: 'teacher', weight: 5 },
    { name: 'teacher:timetable', group: 'teacher', path: '/api/teacher/timetable', role: 'teacher', weight: 4 },
    { name: 'teacher:leave', group: 'teacher', path: '/api/teacher/leave', role: 'teacher', weight: 2 },
    { name: 'teacher:payroll', group: 'teacher', path: '/api/teacher/payroll', role: 'teacher', weight: 2 },
    // Operations
    { name: 'ops:transport', group: 'ops', path: '/api/institution/transport', role: 'ops', weight: 4 },
    { name: 'ops:library', group: 'ops', path: '/api/institution/library', role: 'ops', weight: 4 },
    { name: 'ops:inventory', group: 'ops', path: '/api/institution/inventory', role: 'ops', weight: 3 },
    // Student
    { name: 'student:attendance', group: 'student', path: '/api/student/attendance', role: 'student', weight: 10 },
    { name: 'student:timetable', group: 'student', path: '/api/student/timetable', role: 'student', weight: 8 },
    { name: 'student:examinations', group: 'student', path: '/api/student/examinations', role: 'student', weight: 6 },
    // Super Admin
    { name: 'superadmin:analysis', group: 'superadmin', path: '/api/superadmin/analysis', role: 'superadmin', weight: 2 },
  ];

  return all.filter((e) => {
    if (suite !== 'all' && e.group !== suite) return false;
    if (e.role && !cookies[e.role]) return false;
    return true;
  });
}

function makeWeightedPicker(endpoints) {
  const cumulative = [];
  let total = 0;
  for (const e of endpoints) {
    total += e.weight;
    cumulative.push({ endpoint: e, threshold: total });
  }
  return () => {
    const r = Math.random() * total;
    for (const item of cumulative) {
      if (r <= item.threshold) return item.endpoint;
    }
    return endpoints[endpoints.length - 1];
  };
}

// ---------------------------------------------------------------------------
// Stats Helpers
// ---------------------------------------------------------------------------
function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarizeSamples(samples, elapsedSec) {
  const latencies = samples.map((s) => s.ms).sort((a, b) => a - b);
  const statusCounts = {};
  let ok = 0;
  let serverErrors = 0;
  let bytes = 0;
  let cacheHits = 0;
  let cacheMisses = 0;
  let timeouts = 0;
  let netErrors = 0;

  for (const s of samples) {
    const key = String(s.status);
    statusCounts[key] = (statusCounts[key] || 0) + 1;
    if (s.status >= 200 && s.status < 400) ok++;
    if (s.status >= 500) serverErrors++;
    if (s.status === 'TIMEOUT') timeouts++;
    if (s.status === 'ERROR') netErrors++;
    bytes += s.bytes;
    if (s.cache === 'HIT') cacheHits++;
    else if (s.cache === 'MISS') cacheMisses++;
  }

  const total = samples.length;
  const avg = total ? latencies.reduce((a, b) => a + b, 0) / total : 0;
  const cacheTotal = cacheHits + cacheMisses;

  return {
    requests: total,
    ok,
    errors: total - ok,
    serverErrors,
    timeouts,
    netErrors,
    errorRatePct: total ? Number((((total - ok) / total) * 100).toFixed(2)) : 0,
    rps: elapsedSec > 0 ? Number((total / elapsedSec).toFixed(2)) : 0,
    avgPayloadKB: total ? Number((bytes / total / 1024).toFixed(1)) : 0,
    throughputKBps: elapsedSec > 0 ? Number((bytes / elapsedSec / 1024).toFixed(1)) : 0,
    cacheHitRatePct: cacheTotal > 0 ? Number(((cacheHits / cacheTotal) * 100).toFixed(1)) : null,
    cacheHits,
    cacheMisses,
    statusCounts,
    latencyMs: {
      min: Number((latencies[0] || 0).toFixed(1)),
      avg: Number(avg.toFixed(1)),
      p50: Number(percentile(latencies, 50).toFixed(1)),
      p90: Number(percentile(latencies, 90).toFixed(1)),
      p95: Number(percentile(latencies, 95).toFixed(1)),
      p99: Number(percentile(latencies, 99).toFixed(1)),
      max: Number((latencies[latencies.length - 1] || 0).toFixed(1)),
    },
  };
}

// ---------------------------------------------------------------------------
// HTTP Runner
// ---------------------------------------------------------------------------
async function hitOnce(baseUrl, endpoint, cookies, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = {
    Accept: 'application/json,text/html;q=0.9,*/*;q=0.8',
    'User-Agent': 'alpha-load-test/1.0',
  };
  if (endpoint.role && cookies[endpoint.role]) {
    headers.Cookie = cookies[endpoint.role];
  }

  const t0 = performance.now();
  try {
    const res = await fetch(`${baseUrl}${endpoint.path}`, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: controller.signal,
    });
    const buf = await res.arrayBuffer();
    const ms = performance.now() - t0;
    const xCache = (res.headers.get('x-cache') || '').toUpperCase();
    return {
      endpoint: endpoint.name,
      status: res.status,
      ms,
      bytes: buf.byteLength,
      cache: xCache === 'HIT' ? 'HIT' : xCache === 'MISS' ? 'MISS' : 'NONE',
    };
  } catch (err) {
    const ms = performance.now() - t0;
    return {
      endpoint: endpoint.name,
      status: err?.name === 'AbortError' ? 'TIMEOUT' : 'ERROR',
      ms,
      bytes: 0,
      cache: 'NONE',
      error: err?.message || String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runStage(baseUrl, endpoints, cookies, concurrency, durationSec, timeoutMs) {
  const pick = makeWeightedPicker(endpoints);
  const samples = [];
  const deadline = performance.now() + durationSec * 1000;
  const start = performance.now();

  const worker = async () => {
    while (performance.now() < deadline) {
      const ep = pick();
      const sample = await hitOnce(baseUrl, ep, cookies, timeoutMs);
      samples.push(sample);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const elapsedSec = (performance.now() - start) / 1000;
  return {
    concurrency,
    elapsedSec: Number(elapsedSec.toFixed(2)),
    summary: summarizeSamples(samples, elapsedSec),
    samples,
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  loadDotEnv();

  console.log(`\n=== Alpha Edu Hub Load Test ===`);
  console.log(`Target:   ${opts.baseUrl}`);
  console.log(`Suite:    ${opts.suite}`);
  console.log(`Stages:   ${opts.stages.join(', ')} VUs x ${opts.durationSec}s each`);
  console.log(`Timeout:  ${opts.timeoutMs}ms\n`);

  // Verify target responds
  const probe = await hitOnce(opts.baseUrl, { name: 'probe', path: '/api/health', role: null }, {}, 5000);
  if (probe.status !== 200) {
    throw new Error(`Target /api/health probe failed (status=${probe.status}, error=${probe.error || 'n/a'}). Ensure server is running.`);
  }
  console.log(`Health probe OK (${probe.ms.toFixed(1)}ms)`);

  let cookies = {};
  let actors = {};
  if (!opts.noDbAuth && opts.suite !== 'public') {
    const auth = await mintRoleCookies();
    cookies = auth.cookies;
    actors = auth.actors;
    console.log(`Minted session cookies for roles: ${Object.keys(cookies).join(', ')}`);
  }

  const endpoints = buildEndpoints(opts.suite, cookies);
  if (endpoints.length === 0) {
    throw new Error(`No endpoints matched suite="${opts.suite}" with available auth roles.`);
  }
  console.log(`Active endpoints (${endpoints.length}): ${endpoints.map((e) => e.name).join(', ')}\n`);

  const report = {
    meta: {
      baseUrl: opts.baseUrl,
      suite: opts.suite,
      stages: opts.stages,
      durationSec: opts.durationSec,
      timeoutMs: opts.timeoutMs,
      timestamp: new Date().toISOString(),
      rolesTested: Object.keys(cookies),
      actors,
    },
    coldBaseline: [],
    warmEndpointBreakdown: [],
    stages: [],
  };

  // Phase 1: Cold single-request baseline
  if (!opts.skipCold) {
    console.log('--- Phase 1: Cold Single-Request Baseline (1st hit per endpoint) ---');
    for (const ep of endpoints) {
      const s = await hitOnce(opts.baseUrl, ep, cookies, opts.timeoutMs);
      report.coldBaseline.push({
        endpoint: ep.name,
        path: ep.path,
        status: s.status,
        ms: Number(s.ms.toFixed(1)),
        sizeKB: Number((s.bytes / 1024).toFixed(1)),
        cache: s.cache,
      });
      console.log(
        `  ${ep.name.padEnd(22)} ${String(s.status).padEnd(4)} ${s.ms.toFixed(1).padStart(7)}ms  ${(s.bytes / 1024).toFixed(1).padStart(6)}KB  cache=${s.cache}`
      );
    }
    console.log();
  }

  // Phase 2: Warm per-endpoint pass (5 sequential requests after cold hit)
  if (!opts.skipBreakdown) {
    console.log('--- Phase 2: Warm Per-Endpoint Latency (5 requests each) ---');
    for (const ep of endpoints) {
      const samples = [];
      const t0 = performance.now();
      for (let i = 0; i < 5; i++) {
        samples.push(await hitOnce(opts.baseUrl, ep, cookies, opts.timeoutMs));
      }
      const elapsed = (performance.now() - t0) / 1000;
      const sum = summarizeSamples(samples, elapsed);
      report.warmEndpointBreakdown.push({ endpoint: ep.name, path: ep.path, ...sum });
      console.log(
        `  ${ep.name.padEnd(22)} p50=${String(sum.latencyMs.p50).padStart(6)}ms  p95=${String(sum.latencyMs.p95).padStart(6)}ms  avg=${String(sum.latencyMs.avg).padStart(6)}ms  err=${sum.errorRatePct}%  hit=${sum.cacheHitRatePct ?? 'n/a'}%`
      );
    }
    console.log();
  }

  // Phase 3: Stepped concurrency mixed-workload stages
  console.log('--- Phase 3: Stepped Concurrency Load Stages (Mixed Role Traffic) ---');
  console.log(
    `  ${'VUs'.padEnd(5)} ${'Reqs'.padEnd(6)} ${'RPS'.padEnd(7)} ${'p50(ms)'.padEnd(9)} ${'p95(ms)'.padEnd(9)} ${'p99(ms)'.padEnd(9)} ${'max(ms)'.padEnd(9)} ${'Err%'.padEnd(7)} ${'CacheHit%'.padEnd(10)} ${'KB/s'.padEnd(8)} Statuses`
  );

  for (const vu of opts.stages) {
    const stage = await runStage(opts.baseUrl, endpoints, cookies, vu, opts.durationSec, opts.timeoutMs);
    const s = stage.summary;
    const perEp = {};
    for (const sample of stage.samples) {
      if (!perEp[sample.endpoint]) perEp[sample.endpoint] = [];
      perEp[sample.endpoint].push(sample);
    }
    const perEndpointSummary = {};
    for (const [k, list] of Object.entries(perEp)) {
      perEndpointSummary[k] = summarizeSamples(list, stage.elapsedSec);
    }

    report.stages.push({
      concurrency: vu,
      elapsedSec: stage.elapsedSec,
      summary: s,
      perEndpoint: perEndpointSummary,
    });

    const statuses = Object.entries(s.statusCounts)
      .map(([k, v]) => `${k}:${v}`)
      .join(',');
    console.log(
      `  ${String(vu).padEnd(5)} ${String(s.requests).padEnd(6)} ${String(s.rps).padEnd(7)} ${String(s.latencyMs.p50).padEnd(9)} ${String(s.latencyMs.p95).padEnd(9)} ${String(s.latencyMs.p99).padEnd(9)} ${String(s.latencyMs.max).padEnd(9)} ${String(s.errorRatePct + '%').padEnd(7)} ${String(s.cacheHitRatePct !== null ? s.cacheHitRatePct + '%' : 'n/a').padEnd(10)} ${String(s.throughputKBps).padEnd(8)} ${statuses}`
    );
  }

  // Approximate CCU estimate (based on realistic ERP think-time: 10s–15s per active user)
  const healthyStages = report.stages.filter((st) => st.summary.errorRatePct < 1 && st.summary.latencyMs.p95 < 2000);
  const peakHealthy = healthyStages[healthyStages.length - 1] || null;
  if (peakHealthy) {
    const rps = peakHealthy.summary.rps;
    // Little's Law: CCU = RPS * (thinkTime + responseTime)
    const rtSec = peakHealthy.summary.latencyMs.avg / 1000;
    const ccuActive10s = Math.round(rps * (10 + rtSec));
    const ccuActive15s = Math.round(rps * (15 + rtSec));
    const ccuBursty5s = Math.round(rps * (5 + rtSec));
    report.ccuEstimate = {
      basisStageVUs: peakHealthy.concurrency,
      measuredHealthyRPS: rps,
      avgResponseSec: Number(rtSec.toFixed(3)),
      bursty5sThinkTimeCCU: ccuBursty5s,
      normal10sThinkTimeCCU: ccuActive10s,
      relaxed15sThinkTimeCCU: ccuActive15s,
      note: 'Single-instance local run; scale estimate across serverless instances is bounded by DB pool/Nano CPU (60 max_connections) and Redis command quota.',
    };
    console.log('\n--- Approx CCU (Little\'s Law, Single Instance, Healthy p95 < 2s & err < 1%) ---');
    console.log(`  Peak healthy stage: ${peakHealthy.concurrency} VUs @ ${rps} RPS (p95=${peakHealthy.summary.latencyMs.p95}ms, err=${peakHealthy.summary.errorRatePct}%)`);
    console.log(`  Bursty (5s think-time):   ~${ccuBursty5s} CCU`);
    console.log(`  Typical (10s think-time): ~${ccuActive10s} CCU`);
    console.log(`  Relaxed (15s think-time): ~${ccuActive15s} CCU`);
  } else {
    console.log('\n--- No stage met healthy SLO (err < 1% AND p95 < 2000ms) ---');
  }

  // Flag slow endpoints at peak stage
  const lastStage = report.stages[report.stages.length - 1];
  if (lastStage) {
    const slowest = Object.entries(lastStage.perEndpoint)
      .sort((a, b) => b[1].latencyMs.p95 - a[1].latencyMs.p95)
      .slice(0, 8);
    console.log(`\n--- Top 8 Slowest Endpoints at Peak (${lastStage.concurrency} VUs) ---`);
    for (const [name, st] of slowest) {
      console.log(
        `  ${name.padEnd(22)} p50=${String(st.latencyMs.p50).padStart(6)}ms  p95=${String(st.latencyMs.p95).padStart(6)}ms  max=${String(st.latencyMs.max).padStart(6)}ms  err=${st.errorRatePct}%  hit=${st.cacheHitRatePct ?? 'n/a'}%`
      );
    }
  }

  if (opts.out) {
    const outPath = path.resolve(process.cwd(), opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(`\nSaved JSON report -> ${outPath}`);
  }
  console.log();
}

main().catch((err) => {
  console.error('Load test failed:', err.message || err);
  process.exit(1);
});
