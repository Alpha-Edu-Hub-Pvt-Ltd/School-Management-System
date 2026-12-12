-- Opaque refresh credentials for the legacy multi-table identity model.
-- No foreign key is used because login subjects currently live in institutions,
-- institutional_staff and institutional_students rather than one User table.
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
