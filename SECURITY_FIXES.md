# Security Fixes Implemented (`security/production-readiness-v2`)

## 1. AI Assistant RBAC, Prompt-Injection & Confirmation Guard (Critical)
- **Created** `src/lib/ai/assistant-security.ts`:
  - Removed `delete_institution`, `purge_institution`, and `delete_plan` via `DISABLED_AI_ACTIONS`.
  - Added explicit `accountant` role mapping (`mapActorToAiRole`) with minimal `['update_fee_status', 'summarise_data']` permissions.
  - Enforced `checkAiActionAuthorization` requiring valid UUID `callerInstId` for non-superadmin actors, blocking cross-tenant targets (`TENANT_ISOLATION_BLOCKED`), and requiring explicit `confirmed === true` for sensitive actions (`SENSITIVE_AI_ACTIONS`).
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

## 7. Regression Tests Added
- **Created** `tests/integration/ai-assistant-security.test.ts` (4 tests covering AI RBAC, tenant isolation, confirmation gating, prompt-injection sanitization, and static no-delete invariants).
