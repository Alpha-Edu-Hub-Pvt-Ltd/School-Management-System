#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('pg');

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) result[key] = val;
  }
  return result;
}

function resolveSafeLocalTestUrl() {
  const cwd = process.cwd();
  const envLocal = parseEnvFile(path.resolve(cwd, '.env.test.local'));
  const envTest = parseEnvFile(path.resolve(cwd, '.env.test'));

  const rawUrl = (
    process.env.TEST_DATABASE_URL ||
    process.env.DATABASE_URL ||
    envLocal.DATABASE_URL ||
    envTest.DATABASE_URL ||
    ''
  ).trim();

  if (!rawUrl) {
    throw new Error(
      'Missing isolated test database URL. Set TEST_DATABASE_URL / DATABASE_URL or configure .env.test.local.'
    );
  }

  const parsed = new URL(rawUrl);
  const host = parsed.hostname.toLowerCase();
  const dbName = parsed.pathname.replace(/^\/+/, '');

  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error(`Refusing non-local database host "${host}" for test migrations.`);
  }
  if (!dbName || (!dbName.endsWith('_test') && dbName !== 'ci_db')) {
    throw new Error(
      `Refusing database "${dbName}". Test migrations only target databases ending in "_test" or "ci_db".`
    );
  }

  return { rawUrl, host, port: parsed.port || '5432', dbName };
}

async function main() {
  const cwd = process.cwd();
  const { rawUrl, host, port, dbName } = resolveSafeLocalTestUrl();

  const operationalDir = path.resolve(cwd, 'prisma/operational');
  const operationalFiles = fs
    .readdirSync(operationalDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => path.join(operationalDir, f));

  const extraSqlFiles = [
    path.resolve(cwd, 'prisma/migrations/20261213000100_auth_refresh_token_rotation/migration.sql'),
  ].filter((f) => fs.existsSync(f));

  const client = new Client({ connectionString: rawUrl });
  await client.connect();

  try {
    console.log(`Applying schema migrations to isolated test DB ${host}:${port}/${dbName}...`);

    for (const filePath of [...operationalFiles, ...extraSqlFiles]) {
      const label = path.relative(cwd, filePath).replace(/\\/g, '/');
      const sql = fs.readFileSync(filePath, 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('COMMIT');
        console.log(`  OK  ${label}`);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw new Error(`Migration failed in ${label}: ${err.message}`);
      }
    }

    const check = await client.query(`
      SELECT
        to_regclass('public.institutions') IS NOT NULL AS has_institutions,
        to_regclass('public.institutional_staff') IS NOT NULL AS has_staff,
        to_regclass('public.institutional_students') IS NOT NULL AS has_students,
        to_regclass('public.auth_refresh_tokens') IS NOT NULL AS has_refresh_tokens
    `);
    console.log('Verified required tables:', check.rows[0]);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('[setup-test-db] ERROR:', err.message);
  process.exit(1);
});
