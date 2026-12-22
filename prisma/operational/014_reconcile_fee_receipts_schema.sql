-- Operational Migration 014: Reconcile institutional_fee_receipts with verified production schema
-- Forward-compatible and safe to re-run (idempotent). Does NOT rename payment_status to status,
-- and does NOT remove student_code or academic_year.

ALTER TABLE institutional_fee_receipts
  ADD COLUMN IF NOT EXISTS student_code varchar,
  ADD COLUMN IF NOT EXISTS title varchar DEFAULT 'Institutional Fee Payment',
  ADD COLUMN IF NOT EXISTS term varchar DEFAULT 'Annual Fee',
  ADD COLUMN IF NOT EXISTS payment_date date DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS payment_mode varchar DEFAULT 'Online',
  ADD COLUMN IF NOT EXISTS payment_status varchar DEFAULT 'PAID',
  ADD COLUMN IF NOT EXISTS receipt_url text,
  ADD COLUMN IF NOT EXISTS academic_year varchar;

-- Backfill legacy operational rows where student_code may be absent (if student_id matches)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'institutional_fee_receipts'
      AND column_name = 'student_code'
  ) THEN
    UPDATE institutional_fee_receipts r
    SET student_code = s.student_code
    FROM institutional_students s
    WHERE r.student_id = s.id
      AND r.institution_id = s.institution_id
      AND (r.student_code IS NULL OR btrim(r.student_code) = '')
      AND s.student_code IS NOT NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'institutional_fee_receipts'
      AND column_name = 'status'
  ) THEN
    UPDATE institutional_fee_receipts
    SET payment_status = UPPER(COALESCE(NULLIF(btrim(status), ''), 'PAID'))
    WHERE payment_status IS NULL OR btrim(payment_status) = '';
  ELSE
    UPDATE institutional_fee_receipts
    SET payment_status = 'PAID'
    WHERE payment_status IS NULL OR btrim(payment_status) = '';
  END IF;
END $$;

-- Enforce verified NOT NULL constraints ONLY when no violating rows remain
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM institutional_fee_receipts WHERE student_code IS NULL
  ) THEN
    ALTER TABLE institutional_fee_receipts ALTER COLUMN student_code SET NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM institutional_fee_receipts WHERE payment_status IS NULL
  ) THEN
    ALTER TABLE institutional_fee_receipts ALTER COLUMN payment_status SET NOT NULL;
  END IF;
END $$;

-- Ensure lookup index on (institution_id, student_code) for receipt queries
CREATE INDEX IF NOT EXISTS idx_fee_receipts_inst_student_code
  ON institutional_fee_receipts (institution_id, student_code);

-- Ensure unique partial index on non-null transaction_id for payment idempotency
CREATE UNIQUE INDEX IF NOT EXISTS idx_fee_receipts_transaction_id_unique
  ON institutional_fee_receipts (transaction_id)
  WHERE transaction_id IS NOT NULL;
