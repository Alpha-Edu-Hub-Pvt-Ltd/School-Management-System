ALTER TABLE institutional_assignments
  ADD COLUMN IF NOT EXISTS class_id UUID,
  ADD COLUMN IF NOT EXISTS academic_year TEXT;

CREATE TABLE IF NOT EXISTS institutional_assignment_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  assignment_id UUID NOT NULL,
  student_id TEXT,
  student_code TEXT,
  status TEXT,
  obtained_marks NUMERIC,
  max_marks NUMERIC,
  submitted_at TIMESTAMPTZ,
  graded_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_inst_assignment_submissions
  ON institutional_assignment_submissions (institution_id, assignment_id);
