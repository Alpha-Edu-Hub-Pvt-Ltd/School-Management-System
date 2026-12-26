/**
 * Idempotent Super Admin Bootstrap Script (Google SSO — zero hardcoded passwords)
 *
 * Provisions the authorized Super Admin account in `platform_users` for
 * `alphaeduhub360@gmail.com` (or `SUPERADMIN_EMAIL` env override).
 *
 * Usage (development / staging ONLY — run manually with explicit approval for prod):
 *   DATABASE_URL="postgres://..." npx tsx scripts/bootstrap-superadmin.ts
 *
 * Required runtime env vars for Google SSO authentication:
 *   ENABLE_GOOGLE_OAUTH=true
 *   NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH=true
 *   SUPERADMIN_GOOGLE_EMAILS=alphaeduhub360@gmail.com
 *   MODULE_OWNER_EMAIL=alphaeduhub360@gmail.com
 */

import crypto from 'crypto';
import { getDbPool } from '../src/lib/db';
import { MODULE_OWNER_EMAIL } from '../src/lib/auth/superadmin';

async function main() {
  const email = (process.env.SUPERADMIN_EMAIL?.trim() || MODULE_OWNER_EMAIL).toLowerCase();
  const fullName = process.env.SUPERADMIN_NAME?.trim() || 'Alpha Edu Hub Super Admin';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`Invalid SUPERADMIN_EMAIL: "${email}"`);
  }

  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      `SELECT id, email, role, status FROM platform_users WHERE LOWER(email) = $1 LIMIT 1;`,
      [email]
    );

    let id: string;
    if (existing.rows.length > 0) {
      id = existing.rows[0].id;
      await client.query(
        `UPDATE platform_users
            SET full_name = $2, role = 'super_admin', status = 'active', last_active = NOW()
          WHERE id = $1;`,
        [id, fullName]
      );
      console.log(`Updated existing Super Admin platform_users row for ${email} (id=${id}).`);
    } else {
      id = `usr-sa-${crypto.randomUUID()}`;
      await client.query(
        `INSERT INTO platform_users (id, full_name, email, role, avatar_initials, status, last_active)
         VALUES ($1, $2, $3, 'super_admin', $4, 'active', NOW());`,
        [id, fullName, email, 'SA']
      );
      console.log(`Created Super Admin platform_users row for ${email} (id=${id}).`);
    }

    await client.query(
      `INSERT INTO audit_logs (actor_name, actor_email, action, entity, entity_id, details, severity)
       VALUES ($1, $2, 'SUPERADMIN_BOOTSTRAPPED', 'platform_users', $3, $4, 'warning');`,
      [
        'CLI Bootstrap',
        email,
        id,
        `Provisioned authorized Google SSO Super Admin account for ${email} (no password stored).`,
      ]
    );

    await client.query('COMMIT');
    console.log('\nNext steps (set in deployment environment — never commit secrets):');
    console.log(`  ENABLE_GOOGLE_OAUTH=true`);
    console.log(`  NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH=true`);
    console.log(`  SUPERADMIN_GOOGLE_EMAILS=${email}`);
    console.log(`  MODULE_OWNER_EMAIL=${email}`);
    console.log('\nSign in via /login?portal=super-admin using Google SSO (no password required or allowed).');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Bootstrap failed:', err);
  process.exit(1);
});
