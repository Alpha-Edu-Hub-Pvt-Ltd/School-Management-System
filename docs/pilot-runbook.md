# Alpha Edu Hub ERP — Pilot Operations Runbook

## 1. Safe Rollout Sequence (Staging First, Never Direct to Prod)
1. Take a full PostgreSQL backup (`.dump`) and verify restore row counts.
2. Apply operational migrations sequentially (`014` → `018`):
   - `prisma/operational/014_schema_reconciliation_and_hardening.sql`
   - `prisma/operational/015_dynamic_rbac_and_approvals.sql`
   - `prisma/operational/016_admissions_and_finance_erp.sql`
   - `prisma/operational/017_library_and_smart_id.sql`
   - `prisma/operational/018_attendance_corrections.sql`
3. Seed canonical permissions and system role templates:
   ```bash
   DATABASE_URL="postgres://..." npx tsx scripts/seed-erp-rbac.ts --seed-departments
   ```
4. Audit legacy leave records (read-only dry run):
   ```bash
   psql "$DATABASE_URL" -f scripts/migrate-legacy-leaves.sql
   ```
5. Enable ERP modules per pilot institution explicitly from **Super Admin → Institution Profile → ERP Modules** (or adapt `scripts/backfill-pilot-module-flags.sql`). All new ERP modules default to **OFF** (fail-closed) until enabled.

## 2. Disabling a Module (Zero Data Loss)
Toggle the module switch OFF in Super Admin:
- Navigation links disappear immediately.
- Direct URLs render `<ModuleDisabledState />`.
- Protected API routes return `403 MODULE_DISABLED`.
- `institutions.perm_version` increments, invalidating cached permission sets immediately.
- All historical database rows remain intact; re-enabling restores access immediately.

## 3. Rollback Procedure
Rollback SQL scripts live in `prisma/operational/rollback/{014..018}_rollback.sql`. Apply in reverse order (`018` → `014`) **only** after verifying no active live data depends on the target tables.

## 4. Incident Contacts & Checks
- **Cross-tenant Smart ID alert**: inspect `/institution/smart-id` → Scan History (`denied_wrong_tenant` / `denied_revoked`).
- **Compromised staff account**: open `/institution/access` → Staff Assignments → Manage Roles → **Suspend & Revoke**.
- **Lost student ID card**: deactivate immediately in `/institution/smart-id`; replacement generates a fresh CSPRNG opaque token.
