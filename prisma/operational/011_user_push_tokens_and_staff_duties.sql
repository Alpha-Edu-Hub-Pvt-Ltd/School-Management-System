-- Migration: user_push_tokens and institutional_staff_duties
-- Captures live mobile push token table and adds persisted non-exam staff duty roster.

CREATE TABLE IF NOT EXISTS public.user_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID REFERENCES public.institutions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  user_role TEXT NOT NULL,
  expo_push_token TEXT NOT NULL,
  platform TEXT DEFAULT 'unknown',
  exam_alerts BOOLEAN DEFAULT true,
  homework_alerts BOOLEAN DEFAULT true,
  circular_alerts BOOLEAN DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_push_token
  ON public.user_push_tokens(user_id, expo_push_token);

CREATE INDEX IF NOT EXISTS idx_user_push_tokens_inst_role
  ON public.user_push_tokens(institution_id, user_role);

CREATE TABLE IF NOT EXISTS public.institutional_staff_duties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.institutional_staff(id) ON DELETE CASCADE,
  staff_name VARCHAR(200) NOT NULL,
  staff_code VARCHAR(80),
  duty_type VARCHAR(200) NOT NULL,
  location VARCHAR(200) NOT NULL,
  time_slot VARCHAR(120) NOT NULL,
  frequency VARCHAR(120) DEFAULT 'Daily (Mon – Fri)',
  status VARCHAR(40) DEFAULT 'active',
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inst_staff_duties_inst
  ON public.institutional_staff_duties(institution_id, status, created_at DESC);
