import fs from 'node:fs';
import path from 'node:path';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const out: Record<string, string> = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) {
      out[key] = value;
    }
  }

  return out;
}

function isLoopbackDatabaseUrl(urlString: string | undefined): boolean {
  if (!urlString) return false;
  try {
    const parsed = new URL(urlString);
    return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function applyTestEnvironment(): void {
  const cwd = process.cwd();
  const testLocalVars = parseEnvFile(path.resolve(cwd, '.env.test.local'));
  const testVars = parseEnvFile(path.resolve(cwd, '.env.test'));

  // Precedence: explicit shell/CI env > .env.test.local > .env.test > defaults
  for (const source of [testLocalVars, testVars]) {
    for (const [key, value] of Object.entries(source)) {
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }

  if (process.env.TEST_DATABASE_URL && process.env.DATABASE_URL === undefined) {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  }

  // Prevent @prisma/client from implicitly loading a non-local DATABASE_URL from .env during tests.
  if (process.env.DATABASE_URL === undefined) {
    const dotEnvVars = parseEnvFile(path.resolve(cwd, '.env'));
    if (
      (dotEnvVars.DATABASE_URL && !isLoopbackDatabaseUrl(dotEnvVars.DATABASE_URL)) ||
      (dotEnvVars.SUPABASE_DATABASE_URL && !isLoopbackDatabaseUrl(dotEnvVars.SUPABASE_DATABASE_URL))
    ) {
      process.env.DATABASE_URL = '';
      if (process.env.DIRECT_URL === undefined) process.env.DIRECT_URL = '';
    }
  }

  if (process.env.NODE_ENV === undefined) {
    process.env.NODE_ENV = 'test';
  }
  if (process.env.SKIP_ENV_VALIDATION === undefined) {
    process.env.SKIP_ENV_VALIDATION = 'true';
  }

  // Non-production signing defaults for local unit/integration tests when unset by CI.
  if (process.env.JWT_SECRET === undefined) {
    process.env.JWT_SECRET = 'local-test-only-jwt-secret-key-minimum-32-chars';
  }
  if (process.env.JWT_REFRESH_SECRET === undefined) {
    process.env.JWT_REFRESH_SECRET = 'local-test-only-refresh-secret-key-min-32-chars';
  }
  if (process.env.SESSION_SECRET === undefined) {
    process.env.SESSION_SECRET = 'local-test-only-session-secret-min-32-characters';
  }
}

applyTestEnvironment();
