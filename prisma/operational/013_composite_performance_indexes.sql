-- Operational Migration 013: Composite Performance Indexes
-- Improves multi-tenant query latency on high-traffic student, attendance, exam marks,
-- and homeroom messaging tables using idempotent non-destructive index creation.

CREATE INDEX IF NOT EXISTS idx_inst_students_inst_grade_sec_active
  ON public.institutional_students (institution_id, class_grade, section)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_inst_attendance_records_inst_student_date
  ON public.institutional_attendance_records (institution_id, student_id, date);

CREATE INDEX IF NOT EXISTS idx_inst_exam_marks_inst_exam_student
  ON public.institutional_exam_marks (institution_id, exam_id, student_id);

-- Guarded because homeroom_messages is provisioned by the companion mobile app schema
-- and is not present in standalone web CI databases.
DO $$
BEGIN
  IF to_regclass('public.homeroom_messages') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_homeroom_messages_inst_student_teacher_created
      ON public.homeroom_messages (institution_id, student_id, homeroom_teacher_id, created_at DESC);
  END IF;
END
$$;
