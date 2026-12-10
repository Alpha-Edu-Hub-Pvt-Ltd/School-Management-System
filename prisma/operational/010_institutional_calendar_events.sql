-- Operational Migration 010: Dedicated Academic Calendar Events Table
-- Separates institutional monthly calendar events (holidays, exams, meetings, school events)
-- cleanly from daily timetable period rows in institutional_schedules.

CREATE TABLE IF NOT EXISTS public.institutional_calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  event_date DATE NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  event_type VARCHAR(40) NOT NULL DEFAULT 'school',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_institutional_calendar_events_inst_date
  ON public.institutional_calendar_events (institution_id, event_date ASC);
