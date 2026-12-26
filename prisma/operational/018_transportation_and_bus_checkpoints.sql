-- Phase 5: Transportation Directory, Checkpoint Bus Tracking & Conductor Activity Logs
-- Safe to run idempotently on PostgreSQL / Supabase.

CREATE TABLE IF NOT EXISTS public.institutional_buses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  bus_number VARCHAR(40) NOT NULL,
  registration_plate VARCHAR(40),
  capacity INTEGER NOT NULL DEFAULT 40,
  driver_name VARCHAR(140),
  driver_phone VARCHAR(32),
  conductor_staff_id UUID REFERENCES public.institutional_staff(id) ON DELETE SET NULL,
  conductor_name VARCHAR(140),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_inst_bus_number UNIQUE (institution_id, bus_number)
);

CREATE TABLE IF NOT EXISTS public.institutional_bus_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  bus_id UUID REFERENCES public.institutional_buses(id) ON DELETE SET NULL,
  route_name VARCHAR(140) NOT NULL,
  stops JSONB NOT NULL DEFAULT '[]'::jsonb,
  monthly_transport_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inst_bus_routes_inst
  ON public.institutional_bus_routes (institution_id, is_active);

CREATE TABLE IF NOT EXISTS public.institutional_student_transport (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.institutional_students(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES public.institutional_bus_routes(id) ON DELETE CASCADE,
  pickup_stop_name VARCHAR(140),
  drop_stop_name VARCHAR(140),
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_inst_student_transport UNIQUE (institution_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.institutional_bus_trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  bus_id UUID NOT NULL REFERENCES public.institutional_buses(id) ON DELETE CASCADE,
  bus_number VARCHAR(40) NOT NULL,
  route_id UUID REFERENCES public.institutional_bus_routes(id) ON DELETE SET NULL,
  conductor_id UUID,
  conductor_name VARCHAR(140),
  trip_type VARCHAR(32) NOT NULL DEFAULT 'MORNING_PICKUP' CHECK (trip_type IN ('MORNING_PICKUP', 'AFTERNOON_DROP')),
  status VARCHAR(24) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS', 'COMPLETED', 'EMERGENCY')),
  current_checkpoint VARCHAR(160),
  stops_completed JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inst_bus_trips_inst_bus
  ON public.institutional_bus_trips (institution_id, bus_id, started_at DESC);

CREATE TABLE IF NOT EXISTS public.institutional_bus_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  trip_id UUID REFERENCES public.institutional_bus_trips(id) ON DELETE SET NULL,
  bus_id UUID NOT NULL REFERENCES public.institutional_buses(id) ON DELETE CASCADE,
  bus_number VARCHAR(40) NOT NULL,
  actor_id UUID,
  actor_name VARCHAR(140) NOT NULL,
  action VARCHAR(40) NOT NULL,
  checkpoint_name VARCHAR(160),
  notes TEXT,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inst_bus_activity_inst_time
  ON public.institutional_bus_activity_logs (institution_id, logged_at DESC);
