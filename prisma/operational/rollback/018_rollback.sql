-- Rollback for 018_attendance_corrections.sql
DROP TABLE IF EXISTS attendance_correction_requests;
ALTER TABLE IF EXISTS institutional_attendance_records
  DROP COLUMN IF EXISTS late_minutes,
  DROP COLUMN IF EXISTS period_number,
  DROP COLUMN IF EXISTS marked_by,
  DROP COLUMN IF EXISTS remark;
