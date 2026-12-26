-- Rollback for 014_schema_reconciliation_and_hardening.sql
-- Non-destructive by default: drops added indexes and optional columns only.
-- WARNING: Review before running if institutional_designations or auth_refresh_tokens contain live data.

DROP INDEX IF EXISTS idx_institutions_features_gin;
DROP INDEX IF EXISTS idx_inst_designations_unique_name;
DROP INDEX IF EXISTS idx_inst_designations_inst_active;
DROP INDEX IF EXISTS idx_audit_logs_inst_created;
DROP INDEX IF EXISTS idx_audit_logs_module_created;
DROP INDEX IF EXISTS idx_audit_logs_actor_created;

ALTER TABLE IF EXISTS audit_logs
  DROP COLUMN IF EXISTS institution_id,
  DROP COLUMN IF EXISTS actor_user_id,
  DROP COLUMN IF EXISTS actor_role,
  DROP COLUMN IF EXISTS module_key,
  DROP COLUMN IF EXISTS metadata;

ALTER TABLE IF EXISTS institutions
  DROP COLUMN IF EXISTS suspended_reason,
  DROP COLUMN IF EXISTS suspended_at,
  DROP COLUMN IF EXISTS perm_version;

ALTER TABLE IF EXISTS institutional_staff
  DROP COLUMN IF EXISTS perm_version;
