-- Operational Migration 014: Multi-Department Staff Roles & Specialized Department Modules
-- 1. Adds institutional_staff.portal_role & permissions + tenant-scoped staff_code uniqueness
-- 2. Creates normalized tables for Finance (expenses + fee waivers) & Admissions (lead pipeline + doc tracking)
-- 3. Adds Exam Controller moderation metadata on institutional_exams

-- ── 1. Staff Portal Role Isolation & Tenant-Scoped Registration Codes ─────────────────────────
ALTER TABLE public.institutional_staff
  ADD COLUMN IF NOT EXISTS portal_role VARCHAR(32) NOT NULL DEFAULT 'TEACHER';

ALTER TABLE public.institutional_staff
  ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Backfill existing staff whose explicit staff_type/designation maps to a department portal
UPDATE public.institutional_staff
SET portal_role = CASE
  WHEN LOWER(COALESCE(staff_type, '')) IN ('finance', 'accountant', 'accounts')
    OR LOWER(COALESCE(designation, '')) LIKE '%accountant%'
    OR LOWER(COALESCE(designation, '')) LIKE '%bursar%'
    OR LOWER(COALESCE(designation, '')) LIKE '%finance officer%'
    THEN 'FINANCE'
  WHEN LOWER(COALESCE(staff_type, '')) IN ('admissions', 'admission')
    OR LOWER(COALESCE(designation, '')) LIKE '%admission%'
    THEN 'ADMISSIONS'
  WHEN LOWER(COALESCE(staff_type, '')) IN ('exam_controller', 'exam controller', 'examination')
    OR LOWER(COALESCE(designation, '')) LIKE '%controller of exam%'
    OR LOWER(COALESCE(designation, '')) LIKE '%exam controller%'
    THEN 'EXAM_CONTROLLER'
  ELSE portal_role
END
WHERE portal_role = 'TEACHER';

-- Convert global single-column staff_code uniqueness into per-institution uniqueness
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.institutional_staff'::regclass
      AND conname = 'institutional_staff_staff_code_key'
  ) THEN
    ALTER TABLE public.institutional_staff DROP CONSTRAINT institutional_staff_staff_code_key;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.institutional_staff'::regclass
      AND conname = 'institutional_staff_inst_code_key'
  ) THEN
    ALTER TABLE public.institutional_staff
      ADD CONSTRAINT institutional_staff_inst_code_key UNIQUE (institution_id, staff_code);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_inst_staff_inst_portal_role
  ON public.institutional_staff (institution_id, portal_role)
  WHERE status = 'active';

-- ── 2. Admissions Pipeline & Enquiry Conversion ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.institutional_admissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  enquiry_number VARCHAR(40) NOT NULL,
  applicant_name VARCHAR(160) NOT NULL,
  dob DATE,
  gender VARCHAR(24),
  parent_name VARCHAR(160) NOT NULL,
  parent_phone VARCHAR(40) NOT NULL,
  parent_email VARCHAR(180),
  target_grade VARCHAR(48) NOT NULL,
  preferred_section VARCHAR(24),
  academic_year VARCHAR(24) NOT NULL DEFAULT '2026-27',
  source VARCHAR(48) NOT NULL DEFAULT 'Walk-In',
  stage VARCHAR(40) NOT NULL DEFAULT 'ENQUIRY',
  priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
  previous_school VARCHAR(200),
  documents JSONB NOT NULL DEFAULT '{"birth_certificate":false,"transfer_certificate":false,"previous_marksheet":false,"passport_photo":false,"id_proof":false}'::jsonb,
  counselor_id UUID REFERENCES public.institutional_staff(id) ON DELETE SET NULL,
  counselor_name VARCHAR(140),
  follow_up_date DATE,
  notes TEXT,
  converted_student_id UUID REFERENCES public.institutional_students(id) ON DELETE SET NULL,
  converted_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT institutional_admissions_inst_enq_key UNIQUE (institution_id, enquiry_number)
);

ALTER TABLE public.institutional_admissions
  ADD COLUMN IF NOT EXISTS enquiry_number VARCHAR(48),
  ADD COLUMN IF NOT EXISTS applicant_name VARCHAR(140),
  ADD COLUMN IF NOT EXISTS parent_name VARCHAR(140),
  ADD COLUMN IF NOT EXISTS parent_phone VARCHAR(32),
  ADD COLUMN IF NOT EXISTS parent_email VARCHAR(180),
  ADD COLUMN IF NOT EXISTS target_grade VARCHAR(48),
  ADD COLUMN IF NOT EXISTS preferred_section VARCHAR(24),
  ADD COLUMN IF NOT EXISTS academic_year VARCHAR(24) DEFAULT '2026-27',
  ADD COLUMN IF NOT EXISTS source VARCHAR(48) DEFAULT 'Walk-In',
  ADD COLUMN IF NOT EXISTS stage VARCHAR(40) DEFAULT 'ENQUIRY',
  ADD COLUMN IF NOT EXISTS priority VARCHAR(20) DEFAULT 'NORMAL',
  ADD COLUMN IF NOT EXISTS previous_school VARCHAR(200),
  ADD COLUMN IF NOT EXISTS documents JSONB DEFAULT '{"birth_certificate":false,"transfer_certificate":false,"previous_marksheet":false,"passport_photo":false,"id_proof":false}'::jsonb,
  ADD COLUMN IF NOT EXISTS counselor_id UUID,
  ADD COLUMN IF NOT EXISTS counselor_name VARCHAR(140),
  ADD COLUMN IF NOT EXISTS follow_up_date DATE,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS converted_student_id UUID,
  ADD COLUMN IF NOT EXISTS converted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_by UUID;

CREATE INDEX IF NOT EXISTS idx_inst_admissions_inst_stage_grade
  ON public.institutional_admissions (institution_id, stage, target_grade, created_at DESC);

ALTER TABLE public.institutional_admissions ENABLE ROW LEVEL SECURITY;

-- ── 3. Finance Department: Expenses / Vouchers & Fee Waivers / Scholarships ───────────────────
CREATE TABLE IF NOT EXISTS public.institutional_finance_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  voucher_number VARCHAR(48) NOT NULL,
  category VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  vendor_name VARCHAR(160),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_mode VARCHAR(40) NOT NULL DEFAULT 'BANK_TRANSFER',
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status VARCHAR(24) NOT NULL DEFAULT 'APPROVED',
  reference_no VARCHAR(80),
  notes TEXT,
  recorded_by UUID,
  recorded_by_name VARCHAR(140),
  approved_by VARCHAR(140),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT institutional_finance_expenses_inst_voucher_key UNIQUE (institution_id, voucher_number)
);

CREATE INDEX IF NOT EXISTS idx_inst_finance_expenses_inst_date
  ON public.institutional_finance_expenses (institution_id, expense_date DESC);

ALTER TABLE public.institutional_finance_expenses ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.institutional_fee_waivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.institutional_students(id) ON DELETE CASCADE,
  student_code VARCHAR(64) NOT NULL,
  student_name VARCHAR(160) NOT NULL,
  class_grade VARCHAR(48),
  waiver_type VARCHAR(48) NOT NULL DEFAULT 'MERIT',
  title VARCHAR(180) NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  academic_year VARCHAR(24) NOT NULL DEFAULT '2026-27',
  status VARCHAR(24) NOT NULL DEFAULT 'APPLIED',
  reason TEXT,
  applied_by UUID,
  applied_by_name VARCHAR(140),
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inst_fee_waivers_inst_student
  ON public.institutional_fee_waivers (institution_id, student_id, status);

ALTER TABLE public.institutional_fee_waivers ENABLE ROW LEVEL SECURITY;

-- ── 4. Exam Controller Governance Columns ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.institutional_examinations') IS NOT NULL THEN
    ALTER TABLE public.institutional_examinations
      ADD COLUMN IF NOT EXISTS moderation_notes TEXT;
    ALTER TABLE public.institutional_examinations
      ADD COLUMN IF NOT EXISTS results_published_by VARCHAR(140);
  END IF;
END
$$;
