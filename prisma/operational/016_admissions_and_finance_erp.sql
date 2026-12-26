-- Migration 016: Admissions & Finance ERP Tables
-- Safe, additive, idempotent DDL. Preserves existing institutional_admissions,
-- institutional_fee_structures, and institutional_fee_receipts.

-- 1. Admission Applications (full lifecycle enquiry -> verification -> approved -> enrolled -> finance handoff)
CREATE TABLE IF NOT EXISTS admission_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  application_number TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2026-27',
  student_name TEXT NOT NULL,
  student_email TEXT,
  dob DATE,
  gender TEXT,
  target_class_id UUID REFERENCES institutional_classes(id) ON DELETE SET NULL,
  target_class_grade TEXT,
  parent_name TEXT NOT NULL,
  parent_phone TEXT NOT NULL,
  parent_email TEXT,
  address TEXT,
  previous_school TEXT,
  source TEXT NOT NULL DEFAULT 'walk_in',
  stage TEXT NOT NULL DEFAULT 'enquiry'
    CHECK (stage IN ('enquiry', 'applied', 'under_review', 'docs_verified', 'approved', 'enrolled', 'rejected', 'withdrawn')),
  documents JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_staff_id UUID REFERENCES institutional_staff(id) ON DELETE SET NULL,
  enrolled_student_id UUID REFERENCES institutional_students(id) ON DELETE SET NULL,
  admission_number TEXT,
  finance_handoff_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (finance_handoff_status IN ('pending', 'queued', 'completed', 'not_applicable')),
  finance_fee_due NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  deleted_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, application_number)
);

CREATE INDEX IF NOT EXISTS idx_admission_apps_inst_stage
  ON admission_applications (institution_id, stage, created_at DESC)
  WHERE deleted_at IS NULL;

-- 2. Admission Follow-ups
CREATE TABLE IF NOT EXISTS admission_followups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  application_id UUID NOT NULL REFERENCES admission_applications(id) ON DELETE CASCADE,
  staff_id TEXT,
  staff_name TEXT,
  channel TEXT NOT NULL DEFAULT 'call' CHECK (channel IN ('call', 'email', 'whatsapp', 'visit', 'note')),
  summary TEXT NOT NULL,
  next_followup_at TIMESTAMPTZ,
  outcome TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admission_followups_app
  ON admission_followups (institution_id, application_id, created_at DESC);

-- 3. Fee Discounts & Scholarships (maker-checker approved before ledger deduction)
CREATE TABLE IF NOT EXISTS fee_discounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES institutional_students(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL DEFAULT '2026-27',
  title TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('fixed', 'percentage', 'scholarship')),
  value NUMERIC(12, 2) NOT NULL CHECK (value >= 0),
  computed_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (computed_amount >= 0),
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'applied')),
  approval_request_id UUID REFERENCES approval_requests(id) ON DELETE SET NULL,
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  applied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fee_discounts_inst_student
  ON fee_discounts (institution_id, student_id, status);

-- 4. Fee Refund Requests (maker-checker approved, linked to original receipt)
CREATE TABLE IF NOT EXISTS fee_refund_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES institutional_students(id) ON DELETE CASCADE,
  receipt_id UUID REFERENCES institutional_fee_receipts(id) ON DELETE SET NULL,
  receipt_number TEXT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  refund_mode TEXT NOT NULL DEFAULT 'bank_transfer',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'processed')),
  approval_request_id UUID REFERENCES approval_requests(id) ON DELETE SET NULL,
  reference_number TEXT,
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fee_refunds_inst_status
  ON fee_refund_requests (institution_id, status, created_at DESC);
