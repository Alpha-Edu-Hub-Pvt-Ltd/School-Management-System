-- Phase 3: RFID / NFC Smart Card Attendance & Counter Lookup
-- Safe to run idempotently on PostgreSQL / Supabase.

CREATE TABLE IF NOT EXISTS public.institutional_rfid_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  card_uid VARCHAR(128) NOT NULL,
  holder_type VARCHAR(16) NOT NULL CHECK (holder_type IN ('STUDENT', 'STAFF')),
  holder_id UUID NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOST', 'REVOKED')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_inst_rfid_card_uid UNIQUE (institution_id, card_uid)
);

CREATE INDEX IF NOT EXISTS idx_inst_rfid_cards_holder
  ON public.institutional_rfid_cards (institution_id, holder_type, holder_id);

CREATE TABLE IF NOT EXISTS public.institutional_punch_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  card_id UUID REFERENCES public.institutional_rfid_cards(id) ON DELETE SET NULL,
  card_uid VARCHAR(128) NOT NULL,
  holder_type VARCHAR(16) NOT NULL CHECK (holder_type IN ('STUDENT', 'STAFF')),
  holder_id UUID NOT NULL,
  holder_name VARCHAR(160),
  holder_code VARCHAR(64),
  source VARCHAR(32) NOT NULL DEFAULT 'NFC_KIOSK',
  location VARCHAR(120) DEFAULT 'Main Gate',
  direction VARCHAR(16) NOT NULL DEFAULT 'IN',
  punched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  meta JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_inst_punch_logs_inst_time
  ON public.institutional_punch_logs (institution_id, punched_at DESC);

CREATE INDEX IF NOT EXISTS idx_inst_punch_logs_holder_time
  ON public.institutional_punch_logs (institution_id, holder_id, punched_at DESC);
