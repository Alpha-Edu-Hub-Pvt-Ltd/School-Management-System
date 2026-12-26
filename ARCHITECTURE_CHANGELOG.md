# Architecture Changelog — Alpha Edu Hub 15-Day ERP Transformation

Integration branch: `feat/erp-15-day-consolidated` (branched from `main` @ `c1542379e1beec73a7144a11114166595bce0b09`)
Strategy: Single consolidated PR to `main` at Day 15 (separate commit per developer-day assignment).

## Baseline (Day 0 — `main` @ `fe5307f` / `c154237`)
- Next.js `16.5.1` (Turbopack), React `19.3.1`, TypeScript, ESLint `10.16.0`.
- Raw `pg.Pool` (`src/lib/db.ts`, `DB_POOL_MAX || 4` in prod) targeting `prisma/operational/001–013*.sql` (51 snake_case tables). Unused `prisma/schema.prisma` kept untouched for pilot compatibility.
- Auth: dual cookie (`session_token` / `alpha_session`) + Bearer JWT for `stu-Teach` mobile app. Redis revocation & fail-closed toggle.
- Hardcoded roles in `src/lib/auth/rbac.ts` (`super_admin`, `institution_admin`, `faculty`); staff login mapped all `institutional_staff` to `TEACHER`.
- Feature toggles stored in `institutions.features` JSONB; previously lacked canonical registry and defaulted open on absent keys / DB errors.

## Day 1 — Security Foundations & Navigation Spec
- **Bilal (PR #57, merged `783efb6`):**
  - Added canonical module registry [`src/lib/auth/module-registry.ts`](src/lib/auth/module-registry.ts) (legacy compat defaults + fail-closed `false` default for all new ERP modules + `validateModulePatch`).
  - Hardened `POST /api/teacher/dashboard` (tenant scoping, `leave_management` gate, `save_attendance`/`save_marks` return `501`).
  - Blocked spoofable `x-client-platform: mobile` header from overriding browser Fetch Metadata/Origin/UA in `POST /api/auth/login` while preserving `stu-Teach` mobile login.
  - Replaced hardcoded temporary password with CSPRNG `generateRandomPassword(12)` + constant-time `safeCompareSecret` in `AuthService`.
- **Anupam (PR #58, merged `c154237`):**
  - Hardened `/api/institutions/[id]` (UUID validation, Super Admin-only `features` & branding updates, atomic JSONB merge `COALESCE(features, '{}'::jsonb) || ...`, public/root profile cache invalidation).
  - Hardened `/api/institution/billing/verify-payment` and all 5 fee Razorpay endpoints (`institution` + `student`) with feature gates.
- **Sachin (commit `451d23c`, integrated from `feat/sachin/day-01-shell-nav-spec` `9e0ca41`):**
  - Updated `next.config.js` Permissions-Policy to `camera=(self)` for upcoming Smart ID QR scanner.
  - Re-exported shared UI primitives (`BrandLoader`, `ErrorState`, `ModalPortal`, `PortalLoadingSkeleton`, `PortalRouteError`) in `src/components/ui/index.ts`.
  - Added canonical route/module/permission navigation config `src/config/navigation.ts` (24+ `/institution/*` routes + `filterNavigation` + `getNavigationForRoute`).
- **Sandeep (pending test & commit):**
  - Hardened `PUT /api/teacher/profile` (privileged-editor check, `SAFE_PERSONAL_KEYS` allowlist, tenant-scoped `WHERE id::text = $8 AND institution_id = $9::uuid`).
  - Hardened `GET /api/storage/presign` (path traversal check, `isTenantKey`, blocks `student`/`parent` from `receipts`/`reports`/`documents`).
  - Hardened `/api/institution/students/[id]` (`GET` cookie student self-read via `@/lib/auth/guards`; `PUT` `account_access` allowlist + strong password check; `DELETE` converted to soft-delete `deleted_at = NOW(), status = 'archived'` with token revocation + audit log).
