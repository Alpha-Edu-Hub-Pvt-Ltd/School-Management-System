ALTER TABLE institutions
  ADD COLUMN IF NOT EXISTS app_display_name TEXT,
  ADD COLUMN IF NOT EXISTS current_academic_year TEXT;

ALTER TABLE platform_users ADD COLUMN IF NOT EXISTS institution_id UUID;

ALTER TABLE institutional_staff
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS attendance_stats JSONB DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS leave_details JSONB DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS salary_payroll JSONB DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS documents JSONB DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS performance JSONB DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS career_history JSONB DEFAULT '[]';

ALTER TABLE institutional_classes ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS institutional_class_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  class_id UUID NOT NULL,
  student_id UUID NOT NULL,
  status TEXT DEFAULT 'INVITED',
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE institutional_fee_receipts ADD COLUMN IF NOT EXISTS payment_date DATE DEFAULT CURRENT_DATE;

ALTER TABLE institutional_notices
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS author TEXT,
  ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS attachment_url TEXT;

ALTER TABLE institutional_schedules ADD COLUMN IF NOT EXISTS scheduled_date DATE DEFAULT CURRENT_DATE;

ALTER TABLE institutional_timetable_master
  ADD COLUMN IF NOT EXISTS class_id UUID,
  ADD COLUMN IF NOT EXISTS subject_id UUID;

ALTER TABLE institutional_exam_marks
  ADD COLUMN IF NOT EXISTS roll_number TEXT,
  ADD COLUMN IF NOT EXISTS subject_id UUID,
  ADD COLUMN IF NOT EXISTS passing_marks NUMERIC DEFAULT 33,
  ADD COLUMN IF NOT EXISTS is_exempt BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS retest_requested BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'draft';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM institutional_exam_marks
    GROUP BY institution_id, exam_id, student_id, subject
    HAVING count(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_inst_exam_mark_identity
      ON institutional_exam_marks (institution_id, exam_id, student_id, subject);
  END IF;
END
$$;
