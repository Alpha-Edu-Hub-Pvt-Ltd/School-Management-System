ALTER TABLE institutional_fee_receipts
  ADD COLUMN IF NOT EXISTS class_id UUID,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS term TEXT,
  ADD COLUMN IF NOT EXISTS breakdown JSONB;
CREATE INDEX IF NOT EXISTS idx_fee_receipts_transaction_id
  ON institutional_fee_receipts (transaction_id);
