ALTER TABLE public.institutional_students
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS institutional_students_visible_by_institution
  ON public.institutional_students (institution_id)
  WHERE deleted_at IS NULL;
