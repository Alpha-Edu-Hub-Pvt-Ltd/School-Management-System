# Development Progress — Alpha Edu Hub 15-Day ERP (60 Assignments)

Branch: `feat/erp-15-day-consolidated` (from `main` @ `c154237`)
Workflow: Sequential commits labeled `[Owner: <Name> | Day <N>]`, single consolidated PR at Day 15.

| # | Day | Seq | Developer | Assigned Task | Status | Commit / PR | Verification |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 1 | Bilal | Canonical module registry, teacher dashboard POST, login mobile spoof fix, CSPRNG temp pw | DONE | PR #57 (`783efb6`) | CI + Vercel green |
| 2 | 1 | 2 | Anupam | Hardening `institutions/[id]`, billing verify-payment, 5 fee Razorpay gates | DONE | PR #58 (`c154237`) | CI + Vercel green |
| 3 | 1 | 3 | Sachin | `camera=(self)` policy, UI barrel exports, `src/config/navigation.ts` | DONE | `451d23c` (from `9e0ca41`) | typecheck, lint, 98/98 tests |
| 4 | 1 | 4 | Sandeep | Harden `teacher/profile`, `storage/presign`, `institution/students/[id]` (soft delete) | DONE | Committed on branch | typecheck, lint, 101/101 tests |
| 5 | 2 | 1 | Anupam | Migrations `014`, `015` + rollbacks, `seed-erp-rbac.ts`, fix `institution-deletion.ts`, `backups`, `root-controls` | DONE | `3d8849a` | typecheck PASS |
| 6 | 2 | 2 | Bilal | Update `src/lib/security/audit.ts` & `src/lib/audit.ts` for structured tenant/actor/module columns | DONE | `c71cdac` | typecheck PASS |
| 7 | 2 | 3 | Sachin | Shared gates: `ModuleGate`, `PermissionGate`, `ModuleDisabledState`, `WorkspaceSwitcher` | DONE | `dbf6d22` | typecheck PASS |
| 8 | 2 | 4 | Sandeep | Day 2 unit/SQL static validation tests for migrations & audit | DONE | Committed on branch | typecheck, lint, 106/106 tests |
| 9 | 3 | 1 | Bilal | 7-step `permissions.ts`, `workspace.ts`, staff role fix, `rbac.ts`, `features.ts`, `guards.ts`, 9 RBAC/approval APIs | DONE | `d7420d1` + session compat fix | typecheck PASS |
| 10 | 3 | 2 | Anupam | Migrations `016`, `017`, `018` + rollbacks (admissions/finance, library/smart-id, attendance corrections) | DONE | `998e9a3` | static SQL verified |
| 11 | 3 | 3 | Sachin | Update `RoleAuthContext.tsx`, `InstitutionContext.tsx`, `logout.ts` (cache clear) | DONE | `874b416` | typecheck PASS |
| 12 | 3 | 4 | Sandeep | Tests for 7-step RBAC precedence, revocation, accountant login, fail-closed modules | DONE | Committed on branch | typecheck, lint, 112/112 tests |
| 13 | 4 | 1 | Bilal | Enforce `requireRootOwner` on AI assistant mutating superadmin actions, verify `perm_version` | DONE | `c5e4cce` | typecheck PASS |
| 14 | 4 | 2 | Anupam | Super Admin modules API, analytics API, `InstitutionModulesPanel`, profile/status/provision-fresh fixes, backfill SQL | DONE | `7362879` | typecheck PASS |
| 15 | 4 | 3 | Sachin | `/super-admin` redirect to `/new-superadmin`, wire `InstitutionModulesPanel` in `InstitutionProfileView` | DONE | `5ac4e1d` | typecheck PASS |
| 16 | 4 | 4 | Sandeep | `tests/unit/erp-module-toggles.test.ts` (School A vs B isolation, non-destructive merge) | DONE | Committed on branch | typecheck, lint, 116/116 tests |
| 17 | 5 | 1 | Bilal | Harden `audit-logs` (strict `institution_id`), block raw `account_access.permissions` in `staff/[id]` | DONE | `57e6567` | typecheck PASS |
| 18 | 5 | 2 | Sachin | `/institution/{access,approvals,audit-logs}`, `RoleMatrixEditor`, `StaffRolesDrawer`, `ApprovalInbox` | DONE | `c99e32b` | typecheck PASS |
| 19 | 5 | 3 | Anupam | Link `InstitutionProfileView` "Manage Permissions" to `/institution/access` | DONE | `40b8c1e` | typecheck PASS |
| 20 | 5 | 4 | Sandeep | Day 5 governance & audit security tests | DONE | Committed on branch | typecheck, lint, 119/119 tests |
| 21 | 6 | 1 | Sachin | Refactor `InstitutionSidebar` (dynamic module gating), `InstitutionTopNav` (`WorkspaceSwitcher`) | DONE | `f8eae01` | typecheck PASS |
| 22 | 6 | 2 | Bilal | Update `src/middleware.ts` for verified departmental ERP subpaths | DONE | Committed on branch | typecheck PASS |
| 23 | 6 | 3 | Anupam | Verify disabled module blocks nav + API while sibling school stays active | DONE | Verified via tests | 122/122 tests |
| 24 | 6 | 4 | Sandeep | Day 6 shell/routing tests + verification checkpoint | DONE | Committed on branch | typecheck, lint, 122/122 tests |
| 25 | 7 | 1 | Anupam | Refactor `admission.service.ts`, 5 admissions APIs, `/institution/admissions/page.tsx` + components | PENDING | - | - |
| 26 | 7 | 2 | Bilal | Admissions security & tenant-isolation review | PENDING | - | - |
| 27 | 7 | 3 | Sachin | Admissions UI polish / shared helpers | PENDING | - | - |
| 28 | 7 | 4 | Sandeep | `tests/unit/admissions-finance-handoff.test.ts` | PENDING | - | - |
| 29 | 8 | 1 | Anupam | Gate fee/billing routes, discounts & refunds APIs (maker-checker), upgrade fees page tabs | PENDING | - | - |
| 30 | 8 | 2 | Bilal | Finance segregation-of-duties & atomic ledger security review | PENDING | - | - |
| 31 | 8 | 3 | Sachin | Library UI components prep | PENDING | - | - |
| 32 | 8 | 4 | Sandeep | Gate `classes`, `subjects`, `academic-settings`, `timetable`, `calendar` behind `core_academics` | PENDING | - | - |
| 33 | 9 | 1 | Anupam | Verify academics/attendance migration compatibility | PENDING | - | - |
| 34 | 9 | 2 | Bilal | Verify academics/attendance RBAC enforcement | PENDING | - | - |
| 35 | 9 | 3 | Sandeep | Gate `attendance`, add `late_minutes` & upsert, `attendance/corrections` API + UI tab | PENDING | - | - |
| 36 | 9 | 4 | Sachin | `SmartIdScannerModal.tsx` & `IdCardPreview.tsx` | PENDING | - | - |
| 37 | 10 | 1 | Bilal | Examinations publish permission & security review | PENDING | - | - |
| 38 | 10 | 2 | Anupam | Verify exam FK/cascade & backup integrity | PENDING | - | - |
| 39 | 10 | 3 | Sandeep | Gate `examinations/**` & `results/**`, fix `student/examinations`, hall-tickets API + modal | PENDING | - | - |
| 40 | 10 | 4 | Sachin | `PrincipalDashboardView.tsx` shell | PENDING | - | - |
| 41 | 11 | 1 | Anupam | `scripts/migrate-legacy-leaves.sql` | PENDING | - | - |
| 42 | 11 | 2 | Bilal | `/api/institution/principal/overview` (Redis 60s cache + Groq AI insights) | PENDING | - | - |
| 43 | 11 | 3 | Sachin | `/institution/principal/page.tsx` wired to overview API | PENDING | - | - |
| 44 | 11 | 4 | Sandeep | Unify 3 leave stores onto `institutional_leave_applications`, split `hr` vs `payroll` perms | PENDING | - | - |
| 45 | 12 | 1 | Bilal | Selectively re-enable Student web login behind `student_web_portal` (keep `PARENT` blocked) | PENDING | - | - |
| 46 | 12 | 2 | Anupam | Verify student Razorpay checkout respects `online_fees` & `isRazorpayCheckoutEnabled()` | PENDING | - | - |
| 47 | 12 | 3 | Sachin | `StudentSidebar.tsx` & `src/app/student/layout.tsx` | PENDING | - | - |
| 48 | 12 | 4 | Sandeep | Harden Teacher Portal + Student Portal APIs & all `/student/*` pages | PENDING | - | - |
| 49 | 13 | 1 | Anupam | Verify library & Smart ID schema/migration integrity | PENDING | - | - |
| 50 | 13 | 2 | Sachin | Library APIs + Smart ID APIs (zero-PII opaque token, SHA-256 hash) + UI + live QR | PENDING | - | - |
| 51 | 13 | 3 | Sandeep | Wire `/student/library` + `tests/unit/smart-id-security.test.ts` | PENDING | - | - |
| 52 | 13 | 4 | Bilal | Smart ID & Library security review | PENDING | - | - |
| 53 | 14 | 1 | Anupam | Update `.github/workflows/ci.yml` (`014`–`018` + `seed-erp-rbac.ts`) | PENDING | - | - |
| 54 | 14 | 2 | Sachin | Playwright E2E spec `tests/e2e/erp-departments.spec.ts` | PENDING | - | - |
| 55 | 14 | 3 | Bilal | Integration tests (`erp-rbac-matrix`, `erp-module-toggles`, etc.) + security fixes | PENDING | - | - |
| 56 | 14 | 4 | Sandeep | Full `type-check`, `lint`, `test`, `build` & regression fixes | PENDING | - | - |
| 57 | 15 | 1 | Sachin | `docs/pilot-runbook.md` & `docs/erp-release-notes-v2.md` | PENDING | - | - |
| 58 | 15 | 2 | Anupam | Update `DATABASE_MIGRATION_REPORT.md` & `STAGING_SETUP.md` | PENDING | - | - |
| 59 | 15 | 3 | Sandeep | Update `ROLE_PERMISSION_MATRIX.md`, `PRODUCTION_RELEASE_CHECKLIST.md`, trackers | PENDING | - | - |
| 60 | 15 | 4 | Bilal | Final audit (`npm audit --audit-level=high`, build, tests), push branch, open ONE consolidated PR | PENDING | - | - |
