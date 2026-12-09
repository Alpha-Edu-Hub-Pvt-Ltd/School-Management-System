# Role Permission Matrix

Verified against `src/lib/auth/guards.ts`, `src/middleware.ts`, `src/lib/ai/assistant-security.ts`, `tests/integration/role-tenant-matrix.test.ts`, `tests/integration/ai-assistant-security.test.ts`, and live PostgreSQL checks in `tests/integration/live-db-redis-staging.test.ts`.

| Resource / Action | SUPER_ADMIN | ADMIN | ACCOUNTANT | TEACHER | PARENT | STUDENT | Unauth |
|---|---|---|---|---|---|---|---|
| `/new-superadmin/*` & `/api/institutions*` | Allow (200) | Deny (403/307) | Deny (403/307) | Deny (403/307) | Deny (403/307) | Deny (403/307) | 401/307 |
| `/institution` (Dashboard & Finance: fees, payroll, billing, reports) | Allow (200) | Allow (own tenant) | Allow (own tenant) | Deny (403/307) | Deny (403/307) | Deny (403/307) | 401/307 |
| `/institution/students`, `/staff`, `/classes`, `/examinations` | Allow (200) | Allow (own tenant) | Deny (403/307) | Deny (403/307) | Deny (403/307) | Deny (403/307) | 401/307 |
| `/teacher/*` & `/api/teacher/*` | Allow (200) | Allow (own tenant) | Deny (403/307) | Allow (own records) | Deny (403/307) | Deny (403/307) | 401/307 |
| `/new-student/*` (Retired Web Portal) | Redirect `/login?studentApp=1` | Redirect | Redirect | Redirect | Redirect | Redirect | Redirect |
| `/api/student/examinations` | Allow | Allow (own tenant) | Deny (403) | Allow (own tenant) | Own linked student only | Own record only | 401 |
| `/api/student/fees/razorpay/*` | Deny (403) | Deny (403) | Deny (403) | Deny (403) | Deny (403) | Allow when `ENABLE_RAZORPAY_CHECKOUT=true` (`503` disabled by default) | 401 |
| `/api/auth/google` & `/api/auth/callback/supabase` | Allow when `ENABLE_GOOGLE_OAUTH=true` (`503` / disabled redirect by default) | Same | Same | Same | Denied (app-only) | Denied (app-only) | 401 / Redirect |
| `/api/ai/assistant` — `delete_institution` / `purge_institution` | Disabled (403) | Disabled (403) | Disabled (403) | Disabled (403) | Disabled (403) | Disabled (403) | 401 |
| `/api/ai/assistant` — `update_fee_status` (requires `confirmationToken`) | Allow | Allow (own tenant) | Allow (own tenant) | Deny | Deny | Deny | 401 |
| `/api/ai/assistant` — `create_examination` / `delete_student` (archive) | Allow | Allow (own tenant) | Deny | Deny | Deny | Deny | 401 |
| `/api/ai/assistant` — `submit_marks` / `mark_attendance` | Allow | Allow (own tenant) | Deny | Allow (own tenant) | Deny | Deny | 401 |
| `/api/ai/assistant` — `summarise_data` | Allow (all) | Allow (own tenant) | Allow (own tenant, no marks) | Allow (own tenant) | Allow (own records only) | Allow (own marks only) | 401 |
