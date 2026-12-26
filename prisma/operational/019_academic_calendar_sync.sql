-- Phase 6: Academic Calendar Sync (Admin -> Student & Teacher Mobile Apps)
-- Adds target_audience & class_id scoping + tenant-scoped RLS SELECT policy.

ALTER TABLE public.institutional_calendar_events
  ADD COLUMN IF NOT EXISTS target_audience VARCHAR(32) NOT NULL DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS class_id UUID REFERENCES public.institutional_classes(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_inst_calendar_inst_audience_date
  ON public.institutional_calendar_events (institution_id, target_audience, event_date ASC);

ALTER TABLE public.institutional_calendar_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND proname = 'alpha_has_tenant_access'
  ) THEN
    DROP POLICY IF EXISTS institutional_calendar_events_tenant_select ON public.institutional_calendar_events;
    CREATE POLICY institutional_calendar_events_tenant_select
      ON public.institutional_calendar_events
      FOR SELECT
      USING (public.alpha_has_tenant_access(institution_id));
  END IF;
END $$;
