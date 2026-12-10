-- Per-institution encrypted payment gateway credentials (strictly isolated in private schema)
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.institutional_payment_secrets (
  institution_id UUID PRIMARY KEY REFERENCES public.institutions(id) ON DELETE CASCADE,
  provider VARCHAR(32) NOT NULL DEFAULT 'razorpay',
  key_id TEXT NOT NULL,
  key_secret_enc TEXT NOT NULL,
  webhook_secret_enc TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  mode VARCHAR(16) NOT NULL DEFAULT 'live',
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

REVOKE ALL ON TABLE private.institutional_payment_secrets FROM PUBLIC;
