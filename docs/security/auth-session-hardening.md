# Authentication hardening and rollout

## Session format

New browser sign-ins issue the canonical `session_token` JWT only, including the password, server-action, OTP, Google and Supabase callback paths. New sign-ins expire the legacy `alpha_session` cookie rather than issuing another HMAC credential. The legacy HMAC format remains accepted only as a compatibility path for already-issued, unexpired sessions; it is not reissued and its verifier validates the payload shape, role, tenant UUID and expiry. A present but invalid JWT is never reinterpreted as a legacy HMAC token. Tenant resolution now checks the signed JWT before using the legacy HMAC fallback.

New JWTs are signed with HS256 and include:
- issuer: `https://alphaeduhub.in`
- audience: `alphaeduhub-web`
- required subject, issued-at and expiry claims
- tenant UUID for every tenant-scoped role; Super Admin tokens must use `tenantId: null`
- an allowlisted application role and a well-formed tenant claim

JWTs issued before issuer/audience enforcement are accepted only when both claims are absent. A token with only one of the two claims, the wrong issuer/audience, an unknown role, or an invalid tenant claim is rejected. The old Super Admin tenant sentinel `global-platform-superadmin` is normalized to `null` during the compatibility window.

## Refresh-token storage and rotation

The new opaque refresh-token family table is introduced by:

`prisma/migrations/20261213000100_auth_refresh_token_rotation/migration.sql`

Refresh tokens are random, HttpOnly cookie credentials. Only SHA-256 hashes are stored. Rotation locks the current token row, marks it consumed and inserts its replacement in one database transaction. Reuse of a consumed token revokes the whole family and revokes the user's access sessions. Logout, password reset and password change also revoke refresh credentials. Refresh rechecks account status and the Super Admin email allowlist before issuing a replacement access token. The password, server-action, OTP, Google and Supabase callback sign-in paths issue refresh credentials when the feature flag is enabled.

Access-token lifetimes remain governed by the existing role policy. Refresh lifetimes are 30 days for platform/institution admins and accountants, and 90 days for teachers, students and parents. The refresh cookie is not exposed to browser JavaScript.

## Deployment sequence — required

Do not enable refresh-token issuance until the database migration is applied.

1. Back up the production database and deploy this branch to staging.
2. Run `npx prisma migrate deploy` against the target database.
3. Confirm the `auth_refresh_tokens` table and indexes exist.
4. Deploy the application code to all instances.
5. Set `AUTH_REFRESH_TOKENS_ENABLED=true` in the runtime environment and restart/redeploy the application.
6. Test password login, Google/Supabase Super Admin login, page refresh after access-token expiry, token rotation, logout, password change and password reset.
7. Monitor authentication 401/503 rates and database/Redis errors before production rollout.

If the feature flag is unset or false, refresh routes remain disabled and login continues with the existing access-token lifetime. Once enabled, the migration must remain present. Do not roll back to code that does not understand the refresh-token table while the flag is enabled.

Production should set `REDIS_FAIL_CLOSED=true` so access-token revocation does not silently degrade to per-process memory when Redis is unavailable. Keep JWT/session secrets in the deployment secret manager; never commit them.

## Tenant and route authorization review

The institution API route inventory was reviewed. Institution data endpoints use `requireInstitutionTenant`; staff/student record endpoints additionally compare the selected row's institution to the verified actor tenant; teacher routes use `requireTeacherAccess` / `resolveAuthorizedTeacher`; student routes bind queries to the actor's tenant and user identity; platform administration routes use Super Admin guards. Razorpay webhooks verify HMAC signatures and the per-institution webhook also checks the institution identifier against payment notes. Public onboarding endpoints are intentionally unauthenticated and rate-limited.

The account-deletion request endpoint was tightened: it now requires an authenticated account, binds the request email and user ID to that session, and applies a per-user/IP rate limit. It no longer accepts an arbitrary email supplied by an anonymous caller.

## Performance changes

The Super Admin page now renders its shell directly instead of waiting for a client-only dynamic import. Secondary portal tabs are split into lazy-loaded chunks. Dashboard and institution-list fetches are single-flight, retry delays were removed, and the Super Admin's forced 30-second refresh loop was removed; visibility refreshes only after a two-minute stale interval. Institution dashboard requests are deduplicated, the update listener remains attached when client cache is present, and the client-side dashboard cache is keyed by active tenant.

These changes reduce avoidable browser chunk loading and duplicate API/database work. Actual production latency still needs to be measured with browser timings and database query metrics after deployment.


## Browser credential exposure and CSRF

- Browser login and cookie-authenticated password-change responses do not return the access JWT in JSON. The JWT remains in the HttpOnly cookie; bearer/mobile clients retain their explicit token response.
- CSRF middleware treats `session_token`, `alpha_session` and `refresh_token` as cookie credentials. A bearer header does not bypass CSRF checks when a browser session cookie is also present, and cross-site refresh requests are rejected even when the Origin header is absent.
