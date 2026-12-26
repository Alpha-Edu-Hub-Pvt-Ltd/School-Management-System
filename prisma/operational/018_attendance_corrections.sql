-- Migration 018: Attendance Late Tracking & Correction Requests
-- Safe, additive, idempotent DDL preserving existing institutional_attendance_records.

ALTER TABLE IF EXISTS institutional_attendance_records
  ADD COLUMN IF NOT EXISTS late_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS period_number INTEGER,
  ADD COLUMN IF NOT EXISTS marked_by TEXT,
  ADD COLUMN IF NOT EXISTS remark TEXT;

CREATE TABLE IF NOT EXISTS attendance_correction_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES institutional_students(id) ON DELETE CASCADE,
  class_id UUID REFERENCES institutional_classes(id) ON DELETE SET NULL,
  attendance_date DATE NOT NULL,
  period_number INTEGER,
  previous_status TEXT NOT NULL,
  requested_status TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approval_request_id UUID REFERENCES approval_requests(id) ON DELETE SET NULL,
  requested_by_id TEXT NOT NULL,
  requested_by_name TEXT,
  reviewed_by_id TEXT,
  reviewed_by_name TEXT,
  decision_note TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_att_corrections_inst_status
  ON attendance_correction_requests (institution_id, status, attendance_date DESC);
