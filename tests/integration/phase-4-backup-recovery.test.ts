import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { exportTenantSnapshot } from '@/lib/backup/tenant-snapshot';

const TENANT_A = '11111111-1111-4111-8111-111111111111';

test('Phase 4: exportTenantSnapshot uses operational institutional_* tables, scrubs secrets, computes SHA-256, and separates attachment refs', async (t) => {
  const prev = globalThis.__supabaseDbPool;
  const queriedTables: string[] = [];

  globalThis.__supabaseDbPool = {
    async query(sql: string) {
      const m = /FROM\s+([a-z0-9_]+)/i.exec(sql);
      const table = m?.[1] || '';
      queriedTables.push(table);

      if (table === 'institutions') {
        return { rows: [{ id: TENANT_A, name: 'Alpha Test School', slug: 'alpha-test', razorpay_key_secret: 'SECRET' }] };
      }
      if (table === 'institutional_students') {
        return {
          rows: [{
            id: 'stu-1',
            institution_id: TENANT_A,
            full_name: 'Student One',
            password_hash: 'HASH_SHOULD_BE_STRIPPED',
            temporary_password: 'TMP_SHOULD_BE_STRIPPED',
            account_access: { login_username: 'STU1', password_hash: 'NESTED_HASH', portal_enabled: true },
            avatar_url: `institutions/${TENANT_A}/avatars/stu-1/pic.png`,
          }],
        };
      }
      if (table === 'institutional_study_materials') {
        return {
          rows: [{
            id: 'mat-1',
            institution_id: TENANT_A,
            file_url: `study-materials/${TENANT_A}/notes.pdf`,
          }],
        };
      }
      if (table === 'institutional_leave_applications') {
        const err: any = new Error('relation "institutional_leave_applications" does not exist');
        err.code = '42P01';
        throw err;
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = prev; });

  const snapshot = await exportTenantSnapshot({
    institutionId: TENANT_A,
    exportedBy: 'owner@test.local',
    trigger: 'MANUAL_EXPORT',
  });

  // Never queries legacy broken table names
  for (const legacy of ['classes', 'students', 'teachers', 'notices', 'fee_structures', 'fee_records']) {
    assert.equal(queriedTables.includes(legacy), false, `Must not query legacy table ${legacy}`);
  }

  assert.equal(snapshot.schemaVersion, 2);
  assert.equal(snapshot.counts.institutional_students, 1);
  assert.equal(snapshot.institution.razorpay_key_secret, undefined);
  assert.equal(snapshot.tables.institutional_students[0].password_hash, undefined);
  assert.equal(snapshot.tables.institutional_students[0].temporary_password, undefined);
  assert.equal(snapshot.tables.institutional_students[0].account_access.password_hash, undefined);
  assert.equal(snapshot.tables.institutional_students[0].account_access.portal_enabled, true);

  assert.deepEqual(snapshot.missingOptionalTables, ['institutional_leave_applications']);
  assert.deepEqual(snapshot.attachmentManifest.r2Keys, [`institutions/${TENANT_A}/avatars/stu-1/pic.png`]);
  assert.deepEqual(snapshot.attachmentManifest.supabaseRefs, [`study-materials/${TENANT_A}/notes.pdf`]);

  // Verify SHA-256 checksum matches payload without checksum field
  const { checksumSha256, ...rest } = snapshot;
  const expected = crypto.createHash('sha256').update(JSON.stringify(rest), 'utf8').digest('hex');
  assert.equal(checksumSha256, expected);
});

test('Phase 4: exportTenantSnapshot fails closed when a required table query fails', async (t) => {
  const prev = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string) {
      if (/FROM\s+institutions\b/i.test(sql)) {
        return { rows: [{ id: TENANT_A, name: 'Alpha Test School', slug: 'alpha-test' }] };
      }
      if (/FROM\s+institutional_fee_receipts\b/i.test(sql)) {
        throw new Error('connection terminated unexpectedly');
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = prev; });

  await assert.rejects(
    () =>
      exportTenantSnapshot({
        institutionId: TENANT_A,
        exportedBy: 'owner@test.local',
        trigger: 'PRE_HARD_DELETE',
      }),
    /connection terminated unexpectedly/i
  );
});
