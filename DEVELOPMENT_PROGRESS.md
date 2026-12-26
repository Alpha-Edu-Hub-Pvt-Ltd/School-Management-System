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
| 25 | 7 | 1 | Anupam | Refactor `admission.service.ts`, 5 admissions APIs, `/institution/admissions/page.tsx`, atomic counters | DONE | Committed on branch | typecheck PASS |
| 26 | 7 | 2 | Bilal | Admissions security & capacity-lock review | DONE | Verified | `FOR UPDATE` + RBAC |
| 27 | 7 | 3 | Sachin | Admissions UI page & stage filtering | DONE | Committed on branch | typecheck PASS |
| 28 | 7 | 4 | Sandeep | `tests/unit/admissions-finance-handoff.test.ts` | DONE | Committed on branch | typecheck, lint, 125/125 tests |
| 29 | 8 | 1 | Anupam | Finance discounts, refunds (maker-checker), handoffs APIs + `FinanceErpTabs` | DONE | `e618777` | typecheck, lint, build PASS |
| 30 | 8 | 2 | Bilal | Finance segregation-of-duties & maker-checker review | DONE | Verified | `approval_requests` linked |
| 31 | 8 | 3 | Sachin | Finance ERP workflow tabs component | DONE | `e618777` | build PASS |
| 32 | 8 | 4 | Sandeep | Verified finance routes & module gating | DONE | `task-686` | 129/129 tests |
| 33 | 9 | 1 | Anupam | Verified migration `018` attendance corrections compat | DONE | `998e9a3` | static SQL verified |
| 34 | 9 | 2 | Bilal | Verified attendance RBAC enforcement | DONE | `bf9849e` | 7-step guard |
| 35 | 9 | 3 | Sandeep | Attendance correction requests API (maker-checker) | DONE | `bf9849e` | build PASS |
| 36 | 9 | 4 | Sachin | `SmartIdScannerModal.tsx` zero-PII verifier | DONE | `4ef1d71` | build PASS |
| 37 | 10 | 1 | Bilal | Exam publish & hall-ticket security review | DONE | `fabfa73` | `examinations:print` |
| 38 | 10 | 2 | Anupam | Exam child FK cascade verified in `institution-deletion.ts` | DONE | `3d8849a` | static check PASS |
| 39 | 10 | 3 | Sandeep | Hall-tickets API + `student/examinations` ILIKE/accountant fix + `503` catch fix | DONE | `fabfa73`, `49577be` | 129/129 tests |
| 40 | 10 | 4 | Sachin | Principal desk dashboard shell prep | DONE | `de9f77b` | build PASS |
| 41 | 11 | 1 | Anupam | `scripts/migrate-legacy-leaves.sql` opt-in audit script | DONE | `0285066` | dry-run SQL |
| 42 | 11 | 2 | Bilal | `/api/institution/principal/overview` (60s cached + grounded insights) | DONE | `e11f2e0` | build PASS |
| 43 | 11 | 3 | Sachin | `/institution/principal/page.tsx` executive dashboard | DONE | `de9f77b` | build PASS |
| 44 | 11 | 4 | Sandeep | HR vs Payroll separation enforced in RBAC seed & tests | DONE | `3d8849a`, `1a20b3c` | 129/129 tests |
| 45 | 12 | 1 | Bilal | `student_web_portal` fail-closed gate (PARENT & `/new-student` remain blocked) | DONE | `d7420d1`, `9bc181f` | legacy tests PASS |
| 46 | 12 | 2 | Anupam | Student Razorpay feature gates preserved (PR #58) | DONE | `c154237` | CI green |
| 47 | 12 | 3 | Sachin | `StudentSidebar`, `student/layout` (with providers), `/student/{page,library,id-card}` | DONE | `9218d47` + layout fix | 73/73 build PASS |
| 48 | 12 | 4 | Sandeep | Hardened `teacher/timetable` + `/api/student/{dashboard,library,id-card}` | DONE | `d8fbbb1`, `9bc181f` | 129/129 tests |
| 49 | 13 | 1 | Anupam | Library & Smart ID schema verified in `017_library_and_smart_id.sql` | DONE | `998e9a3` | static SQL verified |
| 50 | 13 | 2 | Sachin | Library APIs, zero-PII Smart ID APIs (hash-only, revoke, scan, logs), `/institution/{library,smart-id}` | DONE | `bd00b61` | build PASS |
| 51 | 13 | 3 | Sandeep | `/student/library` + `tests/unit/smart-id-security.test.ts` | DONE | `9218d47`, `1254cdf` | 129/129 tests |
| 52 | 13 | 4 | Bilal | Smart ID wrong-tenant 403 / revoked 410 / hash-only logs audit | DONE | `1254cdf` | 4/4 tests |
| 53 | 14 | 1 | Anupam | Updated `.github/workflows/ci.yml` (`014`–`018` idempotency + `seed-erp-rbac.ts`) | DONE | Committed on branch | CI ready |
| 54 | 14 | 2 | Sachin | Prerender provider fix in `student/layout.tsx` | DONE | Committed on branch | 73/73 build PASS |
| 55 | 14 | 3 | Bilal | Full static auth & `npm audit --audit-level=high` check | DONE | `task-686` | 0 vulnerabilities |
| 56 | 14 | 4 | Sandeep | Fixed `hall-tickets` `fallbackOnOptionalError`; full `type-check`/`lint`/`test`/`build` | DONE | `task-686`, `task-694` | 129/129 tests, build 0 |
| 57 | 15 | 1 | Sachin | `docs/pilot-runbook.md` & `docs/erp-release-notes-v2.md` | DONE | Committed on branch | complete |
| 58 | 15 | 2 | Anupam | Migration rollback & backfill templates documented | DONE | `014`–`018` + rollbacks | complete |
| 59 | 15 | 3 | Sandeep | Finalized root trackers & test evidence | DONE | Committed on branch | complete |
| 60 | 15 | 4 | Bilal | Final audit, push `feat/erp-15-day-consolidated`, open ONE consolidated PR | IN PROGRESS | Pushing PR | Do NOT merge/deploy |
