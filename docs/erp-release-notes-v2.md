# Alpha Edu Hub ERP v2.0 — 15-Day Consolidated Release Notes

Branch: `feat/erp-15-day-consolidated` → `main`

## Highlights
- **Canonical Module Registry & Super Admin Controls** — 16 fail-closed ERP module flags (`institutions.features` JSONB atomic merge), per-school toggles UI (`InstitutionModulesPanel`), module usage analytics, strict root-owner checks on platform-mutating AI actions and `provision-fresh`, suspension reason persistence, and refresh token revocation.
- **Dynamic RBAC & Maker-Checker Governance** — 7-step authorization engine (`src/lib/auth/permissions.ts`), multi-role staff assignments, custom school roles, `explicit deny > explicit allow > role > default deny` precedence, `perm_version` instant cache invalidation, `approval_requests` maker-checker inbox (self-approval blocked), and strict `institution_id` audit logging with recursive secret redaction.
- **Database Schema Reconciliation & Hardening (`014`–`018`)** — Additive idempotent migrations + rollbacks reconciling `institutions`, `institutional_designations`, `auth_refresh_tokens`, `audit_logs`, RBAC/approvals/counters, admissions/finance ERP, library/Smart ID, and attendance corrections. Fixed `institution-deletion.ts` (`SAVEPOINT`s + real table names) and `backups` / `root-controls` snapshots.
- **Department Workspaces** — Admissions (atomic counters, capacity lock, Finance handoff), Finance (discounts, refunds, handoff queue), Attendance (maker-checker corrections), Examinations (hall tickets, removed student `ILIKE` leak, blocked `accountant`), Principal Executive Desk (60s cached overview + grounded insights), Teacher Portal hardening (removed `teacher_name ILIKE`, published-only timetables), Library catalog/loans, zero-PII Smart ID QR system (SHA-256 hash only, role-scoped DTOs), and opt-in Student Web Portal (`/student/*` gated by `student_web_portal`).
- **Backward Compatibility** — Zero modifications to `stu-Teach` mobile app repository. All Bearer JWT mobile contracts preserved. Unauthenticated `/api/auth/session` shape strictly preserved.

## Known Items & Deferred Scope
- Live PostgreSQL 16 + Redis 7 execution of migrations `014`–`018` and integration tests runs in GitHub Actions CI upon PR creation (no local `psql`/`redis-server` binary in VM; tracked in `BLOCKERS.md` B-001).
- `storage/presign` 10 MB vs `stu-Teach` 25 MB upload limit mismatch documented for founding team sign-off (`BLOCKERS.md` B-002).
- P2 modules (`transport`, `hostel`, `reception`, `inventory`) registered in `module-registry.ts` (default OFF) for follow-up sprint.
