-- Phase 1: Tenant-Scoped Login IDs (<regNo>@<nickname>) & Composite Staff Code Uniqueness
-- Safe to run idempotently on PostgreSQL / Supabase.

ALTER TABLE public.institutions
  ADD COLUMN IF NOT EXISTS nickname VARCHAR(32);

CREATE UNIQUE INDEX IF NOT EXISTS uq_institutions_nickname_lower
  ON public.institutions (LOWER(TRIM(nickname)))
  WHERE nickname IS NOT NULL AND TRIM(nickname) <> '';

-- Replace global UNIQUE(staff_code) with tenant-scoped UNIQUE(institution_id, staff_code)
ALTER TABLE public.institutional_staff
  DROP CONSTRAINT IF EXISTS institutional_staff_staff_code_key;

DROP INDEX IF EXISTS institutional_staff_staff_code_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_institutional_staff_inst_code
  ON public.institutional_staff (institution_id, LOWER(TRIM(staff_code)))
  WHERE institution_id IS NOT NULL AND staff_code IS NOT NULL AND TRIM(staff_code) <> '';

-- Fast O(1) composite lookup indexes for <regNo>@<nickname> login resolution
CREATE INDEX IF NOT EXISTS idx_inst_staff_inst_code_lower
  ON public.institutional_staff (institution_id, LOWER(TRIM(staff_code)));

CREATE INDEX IF NOT EXISTS idx_inst_students_inst_code_lower
  ON public.institutional_students (institution_id, LOWER(TRIM(student_code)))
  WHERE deleted_at IS NULL;
