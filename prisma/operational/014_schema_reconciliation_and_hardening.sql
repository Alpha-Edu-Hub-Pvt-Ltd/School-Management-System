-- Migration 014: Schema Reconciliation & Audit Log Hardening
-- Safe, additive, idempotent DDL bringing prisma/operational/ in sync with live runtime queries.
-- Target: operational PostgreSQL schema (NOT prisma/schema.prisma).

-- 1. Reconcile institutions branding & feature toggle JSONB columns
ALTER TABLE IF EXISTS institutions
  ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS primary_color TEXT,
  ADD COLUMN IF NOT EXISTS teacher_primary_color TEXT,
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS suspended_reason TEXT,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_institutions_features_gin
  ON institutions USING GIN (features);

-- 2. Reconcile institutional_designations (used by academic-settings and staff routes)
CREATE TABLE IF NOT EXISTS institutional_designations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  staff_type TEXT NOT NULL DEFAULT 'teaching',
  department TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_inst_designations_unique_name
  ON institutional_designations (institution_id, LOWER(TRIM(name)));

CREATE INDEX IF NOT EXISTS idx_inst_designations_inst_active
  ON institutional_designations (institution_id, is_active);

-- 3. Reconcile auth_refresh_tokens (mirrors prisma/migrations/20261213000100_auth_refresh_token_rotation)
CREATE TABLE IF NOT EXISTS auth_refresh_tokens (
  id UUID PRIMARY KEY,
  subject_id TEXT NOT NULL,
  tenant_id TEXT,
  role TEXT NOT NULL,
  email TEXT NOT NULL,
  first_name TEXT,
  last_name TEXT,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  family_id UUID NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  user_agent TEXT,
  ip_address TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auth_refresh_tokens_subject_expiry_idx
  ON auth_refresh_tokens (subject_id, expires_at);

CREATE INDEX IF NOT EXISTS auth_refresh_tokens_family_idx
  ON auth_refresh_tokens (family_id);

CREATE INDEX IF NOT EXISTS auth_refresh_tokens_active_expiry_idx
  ON auth_refresh_tokens (expires_at)
  WHERE consumed_at IS NULL AND revoked_at IS NULL;

-- 4. Harden audit_logs for strict tenant isolation and structured ERP telemetry
ALTER TABLE IF EXISTS audit_logs
  ADD COLUMN IF NOT EXISTS institution_id UUID,
  ADD COLUMN IF NOT EXISTS actor_user_id TEXT,
  ADD COLUMN IF NOT EXISTS actor_role TEXT,
  ADD COLUMN IF NOT EXISTS module_key TEXT,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_audit_logs_inst_created
  ON audit_logs (institution_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_module_created
  ON audit_logs (module_key, created_at DESC)
  WHERE module_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
  ON audit_logs (actor_user_id, created_at DESC)
  WHERE actor_user_id IS NOT NULL;

-- 5. Add soft-delete support for examinations and staff where missing
ALTER TABLE IF EXISTS institutional_examinations
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE IF EXISTS institutional_staff
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS perm_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE IF EXISTS institutions
  ADD COLUMN IF NOT EXISTS perm_version INTEGER NOT NULL DEFAULT 1;
