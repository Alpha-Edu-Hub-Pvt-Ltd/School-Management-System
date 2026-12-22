-- ============================================================================
-- Migration 015: Reconcile institution white-label branding & feature-flag columns
-- ============================================================================
-- Upstream PRs #50 and #52 read/write these columns on public.institutions.
-- Idempotent and forward-compatible so fresh local/CI databases match the
-- application contract without altering existing rows.
-- ============================================================================

ALTER TABLE public.institutions
  ADD COLUMN IF NOT EXISTS primary_color TEXT,
  ADD COLUMN IF NOT EXISTS teacher_primary_color TEXT,
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '{}'::jsonb;
