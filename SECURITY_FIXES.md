# Security Fixes Implemented (`security/production-readiness-v2`)

## 1. AI Assistant RBAC, Prompt-Injection & Confirmation Guard (Critical)
- **Created** `src/lib/ai/assistant-security.ts`:
  - Removed `delete_institution`, `purge_institution`, and `delete_plan` via `DISABLED_AI_ACTIONS`.
  - Added explicit `accountant` role mapping (`mapActorToAiRole`) with minimal `['update_fee_status', 'summarise_data']` permissions.
  - Enforced `checkAiActionAuthorization` requiring valid UUID `callerInstId` for non-superadmin actors, blocking cross-tenant targets (`TENANT_ISOLATION_BLOCKED`), and requiring a single-use HMAC-SHA256 `confirmationToken` (5-minute TTL, bound to `userId`, `tenantId`, `actionName`, and normalized `params` hash) for sensitive actions (`SENSITIVE_AI_ACTIONS`).
  - Added `sanitizeAiMessageContent` to neutralize injected `ACTION_JSON:` tags in user messages.
- **Modified** `src/app/api/ai/assistant/route.ts`:
  - Removed `deleteInstitutionCascade` import/execution, dead `normalizeRole` function, `SPECIAL DIRECTIVE FOR DELETING AN INSTITUTION` prompt text, and the regex fallback auto-delete block.
  - Enforced `403` when non-superadmin callers lack a valid `tenantId`.
  - Converted AI `delete_examination`, `delete_student`, `delete_staff`, `delete_space`, and `delete_notice` handlers to soft-archive/deactivate `UPDATE`s.

## 2. Student & Staff Data Isolation in AI Context (High)
- **Modified** `src/app/api/ai/assistant/route.ts`:
  - Filtered `institutional_exam_marks` strictly by `AND m.student_id::text = $2` when `userRole === 'student'`, and skipped marks queries for `accountant`.
  - Restricted `institutional_notices` for `student` to `target_audience IN ('all', 'students', 'parents')`.
  - Restricted `studentBreakdown`, `staffBreakdown`, `facultyCatalogRows`, `staffSubjectsRows`, and `timetableDraftRows` by role so students and accountants cannot leak school-wide student/staff metrics or draft timetables into LLM prompts.

## 3. Physical Deletion Replacement & Soft-Archive Migration (High)
- **Created** `prisma/operational/007_soft_archive_columns.sql`:
  - Backward-compatible `ADD COLUMN IF NOT EXISTS status` and `updated_at` on `institutional_notices`.
- **Modified**:
  - `src/app/api/institution/classes/route.ts`: Archives `institutional_classes` and enrollments (`status = 'archived'`) instead of deleting `institutional_fee_structures` or classes.
  - `src/app/api/institution/examinations/route.ts`: Archives `institutional_examinations` (`status = 'Archived', is_locked = true`) while preserving marks, papers, duties, and seating.
  - `src/app/api/institution/subjects/route.ts`: Deactivates `institutional_subjects` (`is_active = FALSE`) instead of deleting.
  - `src/app/api/institution/notices/route.ts`: Archives `institutional_notices` (`status = 'archived'`).
  - `src/app/api/teacher/assignments/[id]/route.ts`: Archives `institutional_assignments` (`status = 'archived'`).

## 4. Payment Integrity (Medium)
- **Modified** `src/app/api/institution/billing/verify-payment/route.ts`:
  - Removed fallback to client-supplied `amount` when `computedAmount <= 0`; rejects zero/unconfigured billable amount with `400`.

## 5. Browser & Session Cookie Security (Medium)
- **Modified** `next.config.js`:
  - Removed `'unsafe-eval'` from `Content-Security-Policy` `script-src`.
- **Modified** `src/app/api/auth/callback/supabase/route.ts` and `src/app/api/auth/login/route.ts`:
  - Applied `getSessionCookieOptions(...)` to `alpha_session` so both `session_token` and `alpha_session` enforce `httpOnly: true`, `sameSite: 'lax'`, and `secure` in production/HTTPS.

## 6. Secrets & TLS Infrastructure Hardening (Low)
- **Modified** `src/lib/emailjs.ts`:
  - Changed Nodemailer SMTP fallback `tls.rejectUnauthorized` from `false` to `true`.
- **Modified** `src/lib/supabase.ts`, `src/app/api/auth/callback/supabase/route.ts`, `src/lib/logout.ts`:
  - Removed hardcoded Supabase project URL and publishable key fallback literals.

## 7. AI Signed Confirmation Tokens, Parent Scoping, Soft-Archive Reads, CSRF & ESLint Cleanup
- **Modified** `src/lib/ai/assistant-security.ts` and `src/app/api/ai/assistant/route.ts`:
  - Replaced raw client boolean confirmation with server-signed HMAC-SHA256 `confirmationToken` (`issueAiConfirmationToken` / `verifyAiConfirmationToken`) bound to `userId`, `tenantId`, `actionName`, normalized `params` hash, 5-minute TTL, and single-use nonce replay protection.
  - Updated `recentMarks` AI query for `parent` actors to allow `(m.student_id::text = $2 OR LOWER(COALESCE(st.parent_email, '')) = LOWER($4))` while keeping other students' records isolated.
- **Modified** active `GET` & restore `PATCH` routes:
  - Filtered archived records out of active `GET` queries in `classes/route.ts`, `examinations/route.ts`, `subjects/route.ts`, `notices/route.ts`, and `teacher/assignments/route.ts`, and added `action="restore"` support in `notices/route.ts` `PATCH`.
- **Modified** `src/middleware.ts`:
  - Added CSRF validation blocking cross-origin (`Origin`) and cross-site (`Sec-Fetch-Site: cross-site`) mutating API requests carrying session cookies.
- **Resolved all 26 React `useEffect` ESLint warnings**:
  - Updated 18 UI pages/components with stable `useRef` callback/state references (`npm run lint`: `0 errors, 0 warnings`).

## 8. Redis `lazyConnect` Handshake Fix, Native WSL Staging & Non-Breaking Dependency Audit Fixes
- **Modified** `src/lib/redis.ts` and `src/lib/session-revocation.ts`:
  - Fixed a live cross-instance revocation bug where `ioredis` configured with both `lazyConnect: true` and `enableOfflineQueue: false` threw before completing the handshake on the first `redis.set`/`redis.get` call in a fresh instance, silently falling back to local memory instead of writing to Redis. Added `ensureRedisConnected()` and verified two-process logout across ports `3010` ↔ `3011` backed by live Redis 8 (`6380`).
- **Configured Docker-Free Native WSL Staging & CI Gates**:
  - Removed Docker Compose dependency and added `scripts/staging-wsl-setup.sh` + `scripts/rehearse-migrations-and-backup.sh` configuring native WSL Ubuntu PostgreSQL 18.7 (`127.0.0.1:5433`) and Redis 8.0.5 (`127.0.0.1:6380`), alongside `.env.staging.example`, `prisma/seeds/two-school-synthetic.sql`, and secret-leak / `npm audit` / migration checks in `.github/workflows/ci.yml`.
- **Added Live Postgres & Redis Staging Integration Suite**:
  - Created `tests/integration/live-db-redis-staging.test.ts` (5 live DB/Redis tests covering multi-instance Redis logout, two-school isolation, soft-archive/restore + preserved exam marks, concurrent duplicate Razorpay webhooks, mismatched replay `409`, zero-amount billing `400`, and live password/role verification).
- **Executed Non-Breaking Dependency Fixes (`npm audit fix`)**:
  - Patched 11 non-breaking vulnerabilities (`36 → 25`), eliminating the `cross-spawn` Critical and `dompurify` High / `nodemailer` Moderate advisories.
## 9. Complete Dependency Remediation (`0` Vulnerabilities), Spreadsheet Replacement & Deferred Feature Gates
- **Replaced `xlsx@0.18.5` & `exceljs@4.4.0` with `fflate@0.8.4`**:
  - Rewrote [src/lib/excel.ts](file:///c:/Users/pc/Downloads/alphaEduHub/src/lib/excel.ts) and created [src/lib/spreadsheet-client.ts](file:///c:/Users/pc/Downloads/alphaEduHub/src/lib/spreadsheet-client.ts) using zero-dependency `fflate`, adding 20MB decompressed ZIP-bomb limits, ZIP path-traversal blocking, and header prototype-pollution blocking; migrated [classExportUtils.ts](file:///c:/Users/pc/Downloads/alphaEduHub/src/lib/classExportUtils.ts), [results/page.tsx](file:///c:/Users/pc/Downloads/alphaEduHub/src/app/institution/results/page.tsx), [staff/page.tsx](file:///c:/Users/pc/Downloads/alphaEduHub/src/app/institution/staff/page.tsx), and [students/page.tsx](file:///c:/Users/pc/Downloads/alphaEduHub/src/app/institution/students/page.tsx) cleanly (`tests/unit/excel-ooxml.test.ts`).
- **Upgraded Frameworks & Libraries to `0` Vulnerabilities**:
  - Upgraded `next@16.5.1`, `react@19.3.1`, `react-dom@19.3.1`, `@clerk/nextjs@7.12.4`, `zod@4.6.7`, `@t3-oss/env-nextjs@0.13.11`, `eslint@10.16.0`, and `eslint-config-next@16.5.1`; updated async `cookies()`/`headers()`/`params`/`searchParams`, async Clerk `auth()`, Zod v4 `.error.issues`/`z.record`, and ESLint 10 `eslint.config.mjs`. `npm audit --json` reports `0` vulnerabilities.
- **Added Distributed Redis AI Confirmation Replay Protection**:
  - Added `checkAiActionAuthorizationDistributed` in [src/lib/ai/assistant-security.ts](file:///c:/Users/pc/Downloads/alphaEduHub/src/lib/ai/assistant-security.ts) and wired it into [src/app/api/ai/assistant/route.ts](file:///c:/Users/pc/Downloads/alphaEduHub/src/app/api/ai/assistant/route.ts) to atomically claim nonces in Redis (`SET ... PX ... NX`), blocking replay across instances.
- **Replaced Institution Cascade Deletion with Soft-Archive + Restore**:
  - Replaced `deleteInstitutionCascade` in `DELETE /api/institutions/[id]` ([src/app/api/institutions/[id]/route.ts](file:///c:/Users/pc/Downloads/alphaEduHub/src/app/api/institutions/[id]/route.ts)) with `status = 'archived'`, added `PATCH` `action="restore"`, and filtered archived institutions out of active `GET /api/institutions` listings.
- **Disabled Deferred Unverified External Flows by Default**:
  - Added [src/lib/security/feature-gates.ts](file:///c:/Users/pc/Downloads/alphaEduHub/src/lib/security/feature-gates.ts) gating `POST /api/auth/google`, `GET /api/auth/callback/supabase`, `/api/student/fees/razorpay/*`, `/api/institution/billing/create-order`, `/api/institution/billing/verify-payment` (post-validation), `/login` Google button, and `/pay` Razorpay checkout behind `ENABLE_GOOGLE_OAUTH=true` / `ENABLE_RAZORPAY_CHECKOUT=true` (`tests/integration/deferred-gates.test.ts`).
