# Tenant Isolation Report

## Isolation Controls Verified
1. **Middleware Header Stripping (`src/middleware.ts`)**:
   - Client-supplied `x-user-id`, `x-user-role`, `x-user-email`, `x-user-tenant-id`, `x-tenant-id`, `x-tenant-slug`, `x-tenant-name`, `x-tenant-domain`, and `x-is-superadmin-domain` headers are unconditionally deleted before request handling.
2. **Tenant Guard (`requireInstitutionTenant` in `src/lib/auth/guards.ts`)**:
   - Rejects any `ADMIN` or `ACCOUNTANT` attempting to override `institutionId` via `explicitTargetId`, `x-institution-id` header, or `institutionId`/`institution_id` query parameters (`403 Forbidden: Cross-tenant access denied`).
3. **Teacher Ownership (`requireTeacherAccess`, `isTeacherRecordAuthorized`)**:
   - Binds `faculty` actors strictly to `actor.userId` and `actor.tenantId`; cross-teacher or cross-school lookups return `403`.
4. **Student & Parent Scoping (`requireStudentAccess`, Razorpay student routes)**:
   - Binds `student` and `parent` actors to their session `userId` and `tenantId`, returning `403` when requesting another student's ID or another school's tenant ID.
5. **AI Assistant Tenant Binding (`src/app/api/ai/assistant/route.ts`, `src/lib/ai/assistant-security.ts`)**:
   - Rejects non-superadmin requests missing a valid UUID `tenantId` (`403`).
   - Ignores `context.institutionId` and `params.institution_name` overrides for all non-superadmin actors; queries and actions execute strictly against `actor.tenantId`.

## Regression Test Evidence
- `tests/integration/role-tenant-matrix.test.ts`: verified School A vs School B isolation for `ADMIN`, `ACCOUNTANT`, `TEACHER`, `PARENT`, and `STUDENT`.
- `tests/integration/api-auth-regression.test.ts`: verified unauthenticated `401` and cross-tenant `403` blocks across protected APIs.
- `tests/integration/ai-assistant-security.test.ts`: verified cross-tenant AI action blocking, missing-tenant rejection, and parent/student marks isolation.
- `tests/integration/live-db-redis-staging.test.ts` *(live WSL PostgreSQL 18.7)*: verified real SQL tenant isolation between synthetic School A (`11111111-...`) and School B (`22222222-...`), cross-tenant `403` enforcement, student/parent examination scoping, and all 6 roles (`SUPER_ADMIN`, `ADMIN`, `ACCOUNTANT`, `TEACHER`, `PARENT`, `STUDENT`).

## Live Staging PostgreSQL & Browser Verification (PASSED)
- Executed against native WSL Ubuntu PostgreSQL 18.7 (`alpha_staging_db`, `127.0.0.1:5433`) seeded with `prisma/seeds/two-school-synthetic.sql` (`institutions: 2`, `platform_users: 3`, `institutional_staff: 2`, `institutional_students: 3`, `institutional_classes: 2`) and verified alongside Playwright E2E checks (`tests/e2e/critical-journeys.spec.ts`).
