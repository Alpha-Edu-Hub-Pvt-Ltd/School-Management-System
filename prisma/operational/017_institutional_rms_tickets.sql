-- Phase 4: Relationship & Grievance Management System (RMS)
-- Normalized ticketing replacing institutional_students.grievances JSONB blobs.
-- Supports Homeroom Teacher first-line review -> automatic category routing to respected authority,
-- SLA tracking, two-way threads with internal notes, and 1-5 star resolution ratings.

CREATE TABLE IF NOT EXISTS public.institutional_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  ticket_number VARCHAR(40) NOT NULL,
  reporter_type VARCHAR(20) NOT NULL CHECK (reporter_type IN ('STUDENT', 'PARENT', 'TEACHER')),
  reporter_id UUID NOT NULL,
  reporter_name VARCHAR(160),
  reporter_code VARCHAR(64),
  student_id UUID REFERENCES public.institutional_students(id) ON DELETE SET NULL,
  class_id UUID REFERENCES public.institutional_classes(id) ON DELETE SET NULL,
  homeroom_teacher_id UUID REFERENCES public.institutional_staff(id) ON DELETE SET NULL,
  category VARCHAR(32) NOT NULL CHECK (category IN ('FEES', 'EXAMS', 'TRANSPORT', 'ACADEMICS', 'FACILITY', 'SAFETY', 'OTHER')),
  priority VARCHAR(16) NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
  assigned_department_role VARCHAR(32) NOT NULL DEFAULT 'ADMIN',
  target_department_role VARCHAR(32) NOT NULL DEFAULT 'ADMIN',
  assigned_staff_id UUID REFERENCES public.institutional_staff(id) ON DELETE SET NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT false,
  forwarded_by_teacher BOOLEAN NOT NULL DEFAULT false,
  forwarded_at TIMESTAMPTZ,
  subject VARCHAR(240) NOT NULL,
  description TEXT NOT NULL,
  attachment_key TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_REVIEW', 'AWAITING_USER', 'FORWARDED', 'RESOLVED', 'CLOSED', 'REOPENED')),
  sla_due_at TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ,
  rating INT CHECK (rating >= 1 AND rating <= 5),
  rating_feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_inst_ticket_number UNIQUE (institution_id, ticket_number)
);

CREATE INDEX IF NOT EXISTS idx_inst_tickets_inst_dept_status
  ON public.institutional_tickets (institution_id, assigned_department_role, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inst_tickets_homeroom
  ON public.institutional_tickets (institution_id, homeroom_teacher_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inst_tickets_reporter
  ON public.institutional_tickets (institution_id, reporter_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.institutional_ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.institutional_tickets(id) ON DELETE CASCADE,
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  sender_role VARCHAR(32) NOT NULL,
  sender_id UUID,
  sender_name VARCHAR(160),
  body TEXT NOT NULL,
  attachment_key TEXT,
  is_internal_note BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inst_ticket_msgs_ticket
  ON public.institutional_ticket_messages (ticket_id, created_at ASC);
