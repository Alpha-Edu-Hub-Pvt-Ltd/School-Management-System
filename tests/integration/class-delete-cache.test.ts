import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const CLASS_A1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const CLASS_A2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const CLASS_B1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const STAFF_FINANCE = '33333333-3333-4333-8333-333333333333';
const STAFF_ADMISSIONS = '44444444-4444-4444-8444-444444444444';
const STAFF_EXAM = '55555555-5555-4555-8555-555555555555';
const TEACHER_A = '66666666-6666-4666-8666-666666666666';
const STUDENT_A = '77777777-7777-4777-8777-777777777777';

interface FakeRedisStore {
  data: Map<string, string>;
  epochs: Map<string, number>;
  failAll: boolean;
  onDel?: (keys: string[]) => Promise<void> | void;
  deletedKeys: string[];
  client: {
    status: string;
    on: () => void;
    connect: () => Promise<void>;
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string, ...args: unknown[]) => Promise<'OK'>;
    incr: (key: string) => Promise<number>;
    expire: (key: string, ttl: number) => Promise<number>;
    scan: (cursor: string, ...args: unknown[]) => Promise<[string, string[]]>;
    del: (...keys: string[]) => Promise<number>;
    ping: () => Promise<string>;
  };
}

function globToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function createFakeRedis(): FakeRedisStore {
  const store: FakeRedisStore = {
    data: new Map<string, string>(),
    epochs: new Map<string, number>(),
    failAll: false,
    deletedKeys: [],
    client: {
      status: 'ready',
      on: () => {},
      connect: async () => {},
      async get(key: string) {
        if (store.failAll) throw new Error('REDIS_DOWN');
        if (key.startsWith('alpha_cache:__epoch__:')) {
          const val = store.epochs.get(key);
          return val === undefined ? null : String(val);
        }
        return store.data.get(key) ?? null;
      },
      async set(key: string, value: string) {
        if (store.failAll) throw new Error('REDIS_DOWN');
        store.data.set(key, value);
        return 'OK';
      },
      async incr(key: string) {
        if (store.failAll) throw new Error('REDIS_DOWN');
        const next = (store.epochs.get(key) ?? 0) + 1;
        store.epochs.set(key, next);
        return next;
      },
      async expire() {
        if (store.failAll) throw new Error('REDIS_DOWN');
        return 1;
      },
      async scan(_cursor: string, ...args: unknown[]) {
        if (store.failAll) throw new Error('REDIS_DOWN');
        const matchIdx = args.indexOf('MATCH');
        const pattern = matchIdx >= 0 ? String(args[matchIdx + 1]) : '*';
        const rx = globToRegex(pattern);
        const matches = Array.from(store.data.keys()).filter((k) => rx.test(k));
        return ['0', matches];
      },
      async del(...keys: string[]) {
        if (store.failAll) throw new Error('REDIS_DOWN');
        if (store.onDel) {
          await store.onDel(keys);
        }
        let count = 0;
        for (const k of keys) {
          store.deletedKeys.push(k);
          if (store.data.delete(k)) count += 1;
        }
        return count;
      },
      async ping() {
        if (store.failAll) throw new Error('REDIS_DOWN');
        return 'PONG';
      },
    },
  };
  return store;
}

interface InstanceState {
  memoryCache: Map<string, any>;
  inFlightCache: Map<string, Promise<any>>;
  invalidationState: { epoch: number; evictedBaseline: number; byPrefix: Map<string, number> };
}

function createInstanceState(): InstanceState {
  return {
    memoryCache: new Map(),
    inFlightCache: new Map(),
    invalidationState: { epoch: 0, evictedBaseline: 0, byPrefix: new Map() },
  };
}

function activateInstance(state: InstanceState): void {
  globalThis.__appMemoryCache = state.memoryCache;
  globalThis.__appInFlightCache = state.inFlightCache;
  globalThis.__appCacheInvalidationState = state.invalidationState;
}

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

interface ClassRecord {
  id: string;
  institution_id: string;
  class_grade: string;
  section: string;
  class_label: string;
  homeroom_teacher_id: string | null;
  is_active: boolean;
}

// Install synthetic Redis before importing modules that bind globalThis.redis
const fakeRedis = createFakeRedis();
process.env.REDIS_URL = 'redis://127.0.0.1:6379';
(globalThis as any).redis = fakeRedis.client;

const classesRoutePromise = import('@/app/api/institution/classes/route');
const dataRoutePromise = import('@/app/api/institution/data/route');
const cacheModPromise = import('@/lib/cache');
const jwtModPromise = import('@/lib/jwt');

async function makeAuthedRequest(
  url: string,
  opts: { method?: string; role: string; sub: string; tenantId: string }
) {
  const { createSessionToken } = await jwtModPromise;
  const token = await createSessionToken(
    {
      sub: opts.sub,
      tenantId: opts.tenantId,
      role: opts.role as any,
      email: `${opts.role.toLowerCase()}@test.local`,
      mustChangePassword: false,
    },
    '1h'
  );
  return new Request(url, {
    method: opts.method || 'GET',
    headers: { cookie: `session_token=${token}` },
  });
}

function installDbPool(
  t: TestContext,
  classes: ClassRecord[],
  opts?: {
    onClassesSelect?: (instId: string) => Promise<void> | void;
    activeStaff?: Array<{ id: string; tenantId: string }>;
    activeStudents?: Array<{ id: string; tenantId: string }>;
  }
) {
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: unknown[] = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      const statusRelation =
        /^SELECT (?:s\.)?status(?:,\s*i\.status AS inst_status)? FROM (institutions|institutional_students|institutional_staff)\b/i.exec(
          normalized
        )?.[1]?.toLowerCase();
      if (statusRelation) {
        const userId = String(params[0] ?? '');
        const tenantId = String(params[1] ?? '');
        let ok = false;
        if (statusRelation === 'institutions') ok = [TENANT_A, TENANT_B].includes(userId);
        if (statusRelation === 'institutional_staff') {
          ok = Boolean(opts?.activeStaff?.some((s) => s.id === userId && s.tenantId === tenantId));
        }
        if (statusRelation === 'institutional_students') {
          ok = Boolean(opts?.activeStudents?.some((s) => s.id === userId && s.tenantId === tenantId));
        }
        return { rows: ok ? [{ status: 'active', inst_status: 'active' }] : [] };
      }

      if (/SELECT id, name, slug, nickname, domain, status FROM institutions WHERE id = \$1/i.test(normalized)) {
        const id = String(params[0] ?? '');
        if (![TENANT_A, TENANT_B].includes(id)) return { rows: [] };
        return { rows: [{ id, name: id === TENANT_A ? 'Campus A' : 'Campus B', slug: id === TENANT_A ? 'a' : 'b', nickname: null, domain: null, status: 'active' }] };
      }

      if (/FROM institutions i WHERE i\.id = \$1/i.test(normalized)) {
        const id = String(params[0] ?? '');
        return { rows: [{ id, name: 'Campus', slug: 'c', domain: null, location: null, city: null, state: null, contact_email: null, contact_phone: null, status: 'active', plan_id: 'pro', app_display_name: null, primary_color: null, teacher_primary_color: null, logo_url: null, tagline: null, features: {}, current_academic_year: '2026-27', notes: null, student_count: 0, staff_count: 0, max_student_capacity: 100, max_staff_capacity: 20, monthly_fee: 0, per_student_fee: 0, base_fee: 0, payment_status: 'paid', next_due_date: null, last_paid_at: null, last_paid_amount: 0, billing_cycle: 'monthly' }] };
      }

      if (/SELECT current_academic_year FROM institutions WHERE id = \$1/i.test(normalized)) {
        return { rows: [{ current_academic_year: '2026-27' }] };
      }

      if (/SELECT c\.\*, s\.full_name as homeroom_teacher_name/i.test(normalized)) {
        const instId = String(params[0] ?? '');
        const snapshot = classes
          .filter((c) => c.institution_id === instId && c.is_active)
          .map((c) => ({ ...c, homeroom_teacher_name: null, homeroom_teacher_code: null, homeroom_teacher_email: null }));
        if (opts?.onClassesSelect) {
          await opts.onClassesSelect(instId);
        }
        return { rows: snapshot };
      }

      if (/SELECT COUNT\(\*\)::int as classes_count/i.test(normalized)) {
        const instId = String(params[0] ?? '');
        const active = classes.filter((c) => c.institution_id === instId && c.is_active);
        return {
          rows: [{
            classes_count: active.length,
            class_names: active.length ? active.map((c) => c.class_label).join(', ') : null,
          }],
        };
      }

      if (/SELECT id, class_grade, section, homeroom_teacher_id FROM institutional_classes WHERE id = \$1 AND institution_id = \$2/i.test(normalized)) {
        const [id, instId] = params.map(String);
        const found = classes.find((c) => c.id === id && c.institution_id === instId);
        return { rows: found ? [found] : [] };
      }

      if (/DELETE FROM institutional_classes WHERE id = \$1 AND institution_id = \$2/i.test(normalized)) {
        const [id, instId] = params.map(String);
        const idx = classes.findIndex((c) => c.id === id && c.institution_id === instId);
        if (idx >= 0) classes.splice(idx, 1);
        return { rows: [] };
      }

      if (/INSERT INTO (?:public\.)?institutional_audit_logs|INSERT INTO audit_logs/i.test(normalized)) {
        return { rows: [] };
      }

      return { rows: [] };
    },
  };

  t.after(() => {
    globalThis.__supabaseDbPool = previous;
    fakeRedis.data.clear();
    fakeRedis.epochs.clear();
    fakeRedis.deletedKeys = [];
    fakeRedis.failAll = false;
    fakeRedis.onDel = undefined;
  });
}

test('DELETE /api/institution/classes awaits Redis L2 invalidation before returning 200 and strictly preserves other tenants (mocked Redis + DB)', async (t) => {
  const { GET, DELETE } = await classesRoutePromise;
  const { GET: getData } = await dataRoutePromise;
  const { setCachedAsync, getCached } = await cacheModPromise;

  const instance = createInstanceState();
  activateInstance(instance);

  const classes: ClassRecord[] = [
    { id: CLASS_A1, institution_id: TENANT_A, class_grade: 'Class 10', section: 'A', class_label: 'Class 10-A', homeroom_teacher_id: null, is_active: true },
    { id: CLASS_A2, institution_id: TENANT_A, class_grade: 'Class 10', section: 'B', class_label: 'Class 10-B', homeroom_teacher_id: null, is_active: true },
    { id: CLASS_B1, institution_id: TENANT_B, class_grade: 'Class 9', section: 'A', class_label: 'Campus B 9-A', homeroom_teacher_id: null, is_active: true },
  ];
  installDbPool(t, classes);

  // Warm TENANT_A and TENANT_B caches across institution, teacher, mobile, and student namespaces
  await setCachedAsync(`api_teacher_dashboard_${TENANT_A}_t1_self_mon`, { ok: true }, 30);
  await setCachedAsync(`api_teacher_dashboard_${TENANT_B}_t2_self_mon`, { ok: true }, 30);
  await setCachedAsync(`api_mobile_bundle_student_${TENANT_A}_s1`, { ok: true }, 30);
  await setCachedAsync(`api_mobile_bundle_student_${TENANT_B}_s2`, { ok: true }, 30);
  await setCachedAsync(`api_mobile_calendar_faculty_${TENANT_A}_f1_upcoming`, { ok: true }, 30);
  await setCachedAsync(`api_mobile_calendar_faculty_${TENANT_B}_f2_upcoming`, { ok: true }, 30);
  await setCachedAsync(`api_student_timetable_${TENANT_A}_s1`, { ok: true }, 30);
  await setCachedAsync(`api_student_timetable_${TENANT_B}_s2`, { ok: true }, 30);
  await setCachedAsync(`api_institution_classes_${TENANT_B}`, { classes: ['b1'] }, 30);
  await setCachedAsync(`api_institution_data_${TENANT_B}`, { stats: { classesCount: 1 } }, 30);

  // Warm TENANT_A classes and dashboard endpoints
  const warmClasses = await GET(await makeAuthedRequest('http://localhost:3000/api/institution/classes', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  assert.equal(warmClasses.status, 200);
  assert.equal(warmClasses.headers.get('X-Cache'), 'MISS');
  assert.equal(warmClasses.headers.get('Cache-Control'), 'no-store');
  assert.equal((await warmClasses.json()).classes.length, 2);

  const hitClasses = await GET(await makeAuthedRequest('http://localhost:3000/api/institution/classes', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  assert.equal(hitClasses.headers.get('X-Cache'), 'HIT');
  assert.equal(hitClasses.headers.get('Cache-Control'), 'no-store');

  const warmData = await getData(await makeAuthedRequest('http://localhost:3000/api/institution/data', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  assert.equal((await warmData.json()).stats.classesCount, 2);

  // Hold Redis del() until we verify DELETE has not returned 200 prematurely
  const delStarted = deferred();
  const allowDelFinish = deferred();
  let deleteResolved = false;
  fakeRedis.onDel = async (keys) => {
    if (keys.some((k) => k.includes(`api_institution_classes_${TENANT_A}`))) {
      delStarted.resolve();
      await allowDelFinish.promise;
    }
  };

  const deletePromise = DELETE(
    await makeAuthedRequest(`http://localhost:3000/api/institution/classes?id=${CLASS_A1}`, {
      method: 'DELETE',
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
    })
  ).then((res) => {
    deleteResolved = true;
    return res;
  });

  await delStarted.promise;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(deleteResolved, false, 'DELETE must await Redis invalidation before resolving HTTP 200');

  allowDelFinish.resolve();
  const delRes = await deletePromise;
  assert.equal(delRes.status, 200);
  assert.equal((await delRes.json()).deleted, true);

  // Immediately after 200, TENANT_A classes and dashboard must be MISS and reflect deletion
  const afterClasses = await GET(await makeAuthedRequest('http://localhost:3000/api/institution/classes', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  assert.equal(afterClasses.headers.get('X-Cache'), 'MISS');
  assert.deepEqual((await afterClasses.json()).classes.map((c: any) => c.id), [CLASS_A2]);

  const afterData = await getData(await makeAuthedRequest('http://localhost:3000/api/institution/data', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  assert.equal(afterData.headers.get('X-Cache'), 'MISS');
  assert.equal((await afterData.json()).stats.classesCount, 1);

  // Verify TENANT_A teacher/mobile/student keys cleared while ALL TENANT_B keys survived intact
  assert.equal(getCached(`api_teacher_dashboard_${TENANT_A}_t1_self_mon`), null);
  assert.equal(getCached(`api_mobile_bundle_student_${TENANT_A}_s1`), null);
  assert.equal(getCached(`api_mobile_calendar_faculty_${TENANT_A}_f1_upcoming`), null);
  assert.equal(getCached(`api_student_timetable_${TENANT_A}_s1`), null);

  for (const key of [
    `api_institution_classes_${TENANT_B}`,
    `api_institution_data_${TENANT_B}`,
    `api_teacher_dashboard_${TENANT_B}_t2_self_mon`,
    `api_mobile_bundle_student_${TENANT_B}_s2`,
    `api_mobile_calendar_faculty_${TENANT_B}_f2_upcoming`,
    `api_student_timetable_${TENANT_B}_s2`,
  ]) {
    assert.ok(getCached(key) !== null, `Expected TENANT_B L1 key ${key} to remain intact`);
    assert.ok(fakeRedis.data.has(`alpha_cache:${key}`), `Expected TENANT_B Redis key ${key} to remain intact`);
  }
});

test('Same-instance older in-flight GET does not repopulate L1/L2 cache after DELETE (mocked Redis + DB)', async (t) => {
  const { GET, DELETE } = await classesRoutePromise;
  const { getCached } = await cacheModPromise;

  const instance = createInstanceState();
  activateInstance(instance);

  const classes: ClassRecord[] = [
    { id: CLASS_A1, institution_id: TENANT_A, class_grade: 'Class 10', section: 'A', class_label: 'Class 10-A', homeroom_teacher_id: null, is_active: true },
  ];

  const getInDb = deferred();
  const releaseStaleGet = deferred();
  let holdFirstGet = true;

  installDbPool(t, classes, {
    onClassesSelect: async () => {
      if (holdFirstGet) {
        holdFirstGet = false;
        getInDb.resolve();
        await releaseStaleGet.promise;
      }
    },
  });

  // Start older GET that captures pre-delete snapshot
  const staleGetPromise = GET(await makeAuthedRequest('http://localhost:3000/api/institution/classes', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  await getInDb.promise;

  // Execute DELETE while older GET is still in flight
  const delRes = await DELETE(
    await makeAuthedRequest(`http://localhost:3000/api/institution/classes?id=${CLASS_A1}`, {
      method: 'DELETE',
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
    })
  );
  assert.equal(delRes.status, 200);

  // Release older GET and verify it did NOT restore stale snapshot into L1 or Redis L2
  releaseStaleGet.resolve();
  await staleGetPromise;

  assert.equal(getCached(`api_institution_classes_${TENANT_A}`), null);
  assert.equal(fakeRedis.data.has(`alpha_cache:api_institution_classes_${TENANT_A}`), false);

  const freshRes = await GET(await makeAuthedRequest('http://localhost:3000/api/institution/classes', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  assert.equal(freshRes.headers.get('X-Cache'), 'MISS');
  assert.deepEqual((await freshRes.json()).classes, []);
});

test('Multi-instance simulation: Instance 2 DELETE invalidates Redis L2, blocks Instance 1 stale in-flight write-back, and ?refresh=1 bypasses Instance 1 L1 (mocked Redis + DB)', async (t) => {
  const { GET, DELETE } = await classesRoutePromise;
  const { getCached } = await cacheModPromise;

  const instance1 = createInstanceState();
  const instance2 = createInstanceState();
  const classes: ClassRecord[] = [
    { id: CLASS_A1, institution_id: TENANT_A, class_grade: 'Class 10', section: 'A', class_label: 'Class 10-A', homeroom_teacher_id: null, is_active: true },
    { id: CLASS_A2, institution_id: TENANT_A, class_grade: 'Class 10', section: 'B', class_label: 'Class 10-B', homeroom_teacher_id: null, is_active: true },
  ];

  const inst1InDb = deferred();
  const releaseInst1 = deferred();
  let holdNextSelect = false;

  installDbPool(t, classes, {
    onClassesSelect: async () => {
      if (holdNextSelect) {
        holdNextSelect = false;
        inst1InDb.resolve();
        await releaseInst1.promise;
      }
    },
  });

  // Scenario A: Instance 1 warms L1 + Redis L2; Instance 2 deletes CLASS_A1; Instance 1 ?refresh=1 bypasses stale L1
  activateInstance(instance1);
  const warm = await GET(await makeAuthedRequest('http://localhost:3000/api/institution/classes', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  assert.equal((await warm.json()).classes.length, 2);
  assert.ok(fakeRedis.data.has(`alpha_cache:api_institution_classes_${TENANT_A}`));

  activateInstance(instance2);
  const del1 = await DELETE(
    await makeAuthedRequest(`http://localhost:3000/api/institution/classes?id=${CLASS_A1}`, {
      method: 'DELETE',
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
    })
  );
  assert.equal(del1.status, 200);
  assert.equal(fakeRedis.data.has(`alpha_cache:api_institution_classes_${TENANT_A}`), false);

  activateInstance(instance1);
  // ?refresh=1 bypasses Instance 1's warm L1 and updates both L1 and Redis L2
  const refreshed = await GET(
    await makeAuthedRequest('http://localhost:3000/api/institution/classes?refresh=1', {
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
    })
  );
  assert.equal(refreshed.headers.get('X-Cache'), 'MISS');
  assert.deepEqual((await refreshed.json()).classes.map((c: any) => c.id), [CLASS_A2]);

  // Scenario B: Cross-instance in-flight race — Instance 1 reads stale CLASS_A2, Instance 2 deletes CLASS_A2, Instance 1 resumes
  instance1.memoryCache.clear();
  fakeRedis.data.delete(`alpha_cache:api_institution_classes_${TENANT_A}`);
  holdNextSelect = true;

  activateInstance(instance1);
  const staleInst1Promise = GET(await makeAuthedRequest('http://localhost:3000/api/institution/classes', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  await inst1InDb.promise;

  activateInstance(instance2);
  const del2 = await DELETE(
    await makeAuthedRequest(`http://localhost:3000/api/institution/classes?id=${CLASS_A2}`, {
      method: 'DELETE',
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
    })
  );
  assert.equal(del2.status, 200);

  // Release Instance 1 stale GET -> Redis epoch mismatch must block write-back to both L1 and Redis L2
  activateInstance(instance1);
  releaseInst1.resolve();
  await staleInst1Promise;

  assert.equal(getCached(`api_institution_classes_${TENANT_A}`), null);
  assert.equal(fakeRedis.data.has(`alpha_cache:api_institution_classes_${TENANT_A}`), false);

  const finalRes = await GET(await makeAuthedRequest('http://localhost:3000/api/institution/classes', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }));
  assert.equal(finalRes.headers.get('X-Cache'), 'MISS');
  assert.deepEqual((await finalRes.json()).classes, []);
});

test('DELETE /api/institution/classes still returns 200 when Redis throws during invalidation (mocked Redis failure)', async (t) => {
  const { DELETE } = await classesRoutePromise;

  const instance = createInstanceState();
  activateInstance(instance);

  const classes: ClassRecord[] = [
    { id: CLASS_A1, institution_id: TENANT_A, class_grade: 'Class 10', section: 'A', class_label: 'Class 10-A', homeroom_teacher_id: null, is_active: true },
  ];
  installDbPool(t, classes);
  fakeRedis.failAll = true;

  const res = await DELETE(
    await makeAuthedRequest(`http://localhost:3000/api/institution/classes?id=${CLASS_A1}`, {
      method: 'DELETE',
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
    })
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.deleted, true);
  assert.equal(classes.length, 0);
});

test('DELETE /api/institution/classes enforces auth, RBAC, validation, and cross-tenant isolation without invalidating caches (mocked Redis + DB)', async (t) => {
  const { DELETE } = await classesRoutePromise;
  const { setCachedAsync, getCached } = await cacheModPromise;

  const instance = createInstanceState();
  activateInstance(instance);

  const classes: ClassRecord[] = [
    { id: CLASS_A1, institution_id: TENANT_A, class_grade: 'Class 10', section: 'A', class_label: 'Class 10-A', homeroom_teacher_id: null, is_active: true },
    { id: CLASS_B1, institution_id: TENANT_B, class_grade: 'Class 9', section: 'A', class_label: 'Campus B 9-A', homeroom_teacher_id: null, is_active: true },
  ];
  installDbPool(t, classes, {
    activeStaff: [
      { id: STAFF_FINANCE, tenantId: TENANT_A },
      { id: STAFF_ADMISSIONS, tenantId: TENANT_A },
      { id: STAFF_EXAM, tenantId: TENANT_A },
      { id: TEACHER_A, tenantId: TENANT_A },
    ],
    activeStudents: [{ id: STUDENT_A, tenantId: TENANT_A }],
  });

  await setCachedAsync(`api_institution_classes_${TENANT_A}`, { classes: ['a1'] }, 30);
  await setCachedAsync(`api_institution_classes_${TENANT_B}`, { classes: ['b1'] }, 30);

  // Unauthenticated -> 401
  assert.equal(
    (await DELETE(new Request(`http://localhost:3000/api/institution/classes?id=${CLASS_A1}`, { method: 'DELETE' }))).status,
    401
  );

  // Non-admin roles -> 403
  for (const [role, sub] of [
    ['TEACHER', TEACHER_A],
    ['STUDENT', STUDENT_A],
    ['FINANCE', STAFF_FINANCE],
    ['ADMISSIONS', STAFF_ADMISSIONS],
    ['EXAM_CONTROLLER', STAFF_EXAM],
  ] as const) {
    const res = await DELETE(
      await makeAuthedRequest(`http://localhost:3000/api/institution/classes?id=${CLASS_A1}`, {
        method: 'DELETE',
        role,
        sub,
        tenantId: TENANT_A,
      })
    );
    assert.equal(res.status, 403, `${role} must not delete classes`);
  }

  // Invalid UUID -> 400
  assert.equal(
    (
      await DELETE(
        await makeAuthedRequest('http://localhost:3000/api/institution/classes?id=not-a-uuid', {
          method: 'DELETE',
          role: 'ADMIN',
          sub: TENANT_A,
          tenantId: TENANT_A,
        })
      )
    ).status,
    400
  );

  // Cross-tenant delete attempt -> 404
  assert.equal(
    (
      await DELETE(
        await makeAuthedRequest(`http://localhost:3000/api/institution/classes?id=${CLASS_B1}`, {
          method: 'DELETE',
          role: 'ADMIN',
          sub: TENANT_A,
          tenantId: TENANT_A,
        })
      )
    ).status,
    404
  );

  assert.equal(classes.length, 2);
  assert.ok(getCached(`api_institution_classes_${TENANT_A}`) !== null);
  assert.ok(getCached(`api_institution_classes_${TENANT_B}`) !== null);
  assert.equal(fakeRedis.deletedKeys.length, 0);
});
