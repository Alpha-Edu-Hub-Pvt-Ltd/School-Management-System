-- Issue #96 (AUD-013): Persist Platform User invitations, access scope, and permissions.
-- Additive, idempotent migration. DO NOT run automatically in production without review
-- and staging rehearsal.

ALTER TABLE public.platform_users
  ADD COLUMN IF NOT EXISTS access_scope VARCHAR(120),
  ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS invited_by_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS invited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS permissions_initialized_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Abort loudly with full duplicate report instead of silently skipping the unique index
-- or deleting any existing records.
DO $$
DECLARE
  dup_emails TEXT;
BEGIN
  SELECT STRING_AGG(norm_email || ' (' || cnt || ' rows)', ', ' ORDER BY norm_email)
  INTO dup_emails
  FROM (
    SELECT LOWER(TRIM(email)) AS norm_email, COUNT(*) AS cnt
    FROM public.platform_users
    GROUP BY LOWER(TRIM(email))
    HAVING COUNT(*) > 1
  ) dups;

  IF dup_emails IS NOT NULL THEN
    RAISE EXCEPTION
      'Migration 020 aborted: duplicate emails found in public.platform_users: %. Resolve duplicates manually before creating idx_platform_users_email_lower.',
      dup_emails;
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_users_email_lower
  ON public.platform_users (LOWER(TRIM(email)));

-- Report legacy rows BEFORE any backfill so staging/production reviewers can verify
-- every account before approving permission assignments.
DO $$
DECLARE
  legacy_super_admins TEXT;
  legacy_scoped_rows TEXT;
  unknown_roles TEXT;
  unknown_statuses TEXT;
BEGIN
  SELECT STRING_AGG(email || ' (status=' || COALESCE(status, 'NULL') || ')', ', ' ORDER BY email)
  INTO legacy_super_admins
  FROM public.platform_users
  WHERE permissions_initialized_at IS NULL
    AND invited_by_email IS NULL
    AND invited_at IS NULL
    AND LOWER(TRIM(COALESCE(role, ''))) = 'super_admin';

  IF legacy_super_admins IS NOT NULL THEN
    RAISE NOTICE
      'Migration 020 REVIEW REQUIRED: legacy super_admin rows will NOT be auto-granted full permissions (Root Owners remain unaffected via ROOT_OWNER_EMAIL; non-root accounts fail closed until a Root Owner explicitly assigns permissions): %',
      legacy_super_admins;
  END IF;

  SELECT STRING_AGG(email || ' (role=' || COALESCE(role, 'NULL') || ')', ', ' ORDER BY email)
  INTO legacy_scoped_rows
  FROM public.platform_users
  WHERE permissions_initialized_at IS NULL
    AND invited_by_email IS NULL
    AND invited_at IS NULL
    AND LOWER(TRIM(COALESCE(role, ''))) IN ('admin', 'support_lead', 'auditor');

  IF legacy_scoped_rows IS NOT NULL THEN
    RAISE NOTICE
      'Migration 020 REVIEW: legacy non-super_admin rows eligible for one-time scoped backfill: %',
      legacy_scoped_rows;
  END IF;

  SELECT STRING_AGG(email || ' (role=' || COALESCE(role, 'NULL') || ')', ', ' ORDER BY email)
  INTO unknown_roles
  FROM public.platform_users
  WHERE LOWER(TRIM(COALESCE(role, ''))) NOT IN ('super_admin', 'admin', 'support_lead', 'auditor');

  IF unknown_roles IS NOT NULL THEN
    RAISE NOTICE
      'Migration 020: platform_users with unrecognized role left fail-closed (permissions=[]): %',
      unknown_roles;
  END IF;

  SELECT STRING_AGG(email || ' (status=' || COALESCE(status, 'NULL') || ')', ', ' ORDER BY email)
  INTO unknown_statuses
  FROM public.platform_users
  WHERE LOWER(TRIM(COALESCE(status, ''))) NOT IN ('invited', 'active', 'suspended', 'inactive');

  IF unknown_statuses IS NOT NULL THEN
    RAISE NOTICE
      'Migration 020: platform_users with unexpected status left unchanged: %',
      unknown_statuses;
  END IF;
END
$$;

-- One-time, strictly guarded backfill for legacy non-super_admin rows ONLY.
-- 1. Never auto-grants full permissions to legacy non-root 'super_admin' rows.
-- 2. Uses permissions_initialized_at IS NULL so reruns CANNOT restore revoked permissions
--    even if a Root Owner later sets permissions = '[]'::jsonb and clears access_scope.
-- 3. Never modifies rows already invited/managed via the application API.
UPDATE public.platform_users
SET
  access_scope = CASE LOWER(TRIM(COALESCE(role, '')))
    WHEN 'admin' THEN 'Tenant Provisioning & Support'
    WHEN 'support_lead' THEN 'Billing & Invoicing Read-Write'
    WHEN 'auditor' THEN 'Audit Trail & Security Logs Only'
    ELSE access_scope
  END,
  permissions = CASE LOWER(TRIM(COALESCE(role, '')))
    WHEN 'admin' THEN '["institutions:manage","onboarding:manage","support:manage","audit:read"]'::jsonb
    WHEN 'support_lead' THEN '["payments:manage","support:manage"]'::jsonb
    WHEN 'auditor' THEN '["audit:read"]'::jsonb
    ELSE permissions
  END,
  permissions_initialized_at = NOW(),
  updated_at = NOW()
WHERE permissions_initialized_at IS NULL
  AND invited_by_email IS NULL
  AND invited_at IS NULL
  AND (access_scope IS NULL OR TRIM(access_scope) = '')
  AND (permissions IS NULL OR permissions = '[]'::jsonb)
  AND LOWER(TRIM(COALESCE(role, ''))) IN ('admin', 'support_lead', 'auditor');

-- Mark uninitialized legacy super_admin and unknown-role rows as initialized with
-- fail-closed permissions ('[]'::jsonb) so reruns remain strictly idempotent.
-- Root Owners keep full access through isRootOwnerEmail(); non-root accounts must
-- be granted explicit permissions by a Root Owner in the Platform Users console.
UPDATE public.platform_users
SET
  access_scope = COALESCE(NULLIF(TRIM(access_scope), ''), 'Pending Root Owner Permission Assignment'),
  permissions = COALESCE(permissions, '[]'::jsonb),
  permissions_initialized_at = NOW(),
  updated_at = NOW()
WHERE permissions_initialized_at IS NULL
  AND invited_by_email IS NULL
  AND invited_at IS NULL;

-- Optional CHECK constraints are intentionally omitted until staging data is verified
-- so legacy rows with custom status/role labels do not cause unexpected migration failures.
-- Enforced strictly at the application layer on all writes.
