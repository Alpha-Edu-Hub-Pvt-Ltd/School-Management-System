-- Migration 017: Library Management & Zero-PII Smart ID Card System
-- Safe, additive, idempotent DDL. QR codes hold ONLY opaque revocable tokens (never PII).

-- 1. Library Book Catalog
CREATE TABLE IF NOT EXISTS library_books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  isbn TEXT,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  publisher TEXT,
  category TEXT NOT NULL DEFAULT 'General',
  edition TEXT,
  published_year INTEGER,
  shelf_location TEXT,
  total_copies INTEGER NOT NULL DEFAULT 0,
  available_copies INTEGER NOT NULL DEFAULT 0,
  daily_fine_rate NUMERIC(8, 2) NOT NULL DEFAULT 5.00,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_library_books_inst_title
  ON library_books (institution_id, LOWER(title))
  WHERE status = 'active';

-- 2. Physical Book Copies (barcoded/accession numbered)
CREATE TABLE IF NOT EXISTS library_copies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  book_id UUID NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
  accession_number TEXT NOT NULL,
  barcode TEXT,
  condition TEXT NOT NULL DEFAULT 'good' CHECK (condition IN ('new', 'good', 'fair', 'damaged', 'lost')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'issued', 'reserved', 'lost', 'retired')),
  acquired_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, accession_number)
);

CREATE INDEX IF NOT EXISTS idx_library_copies_book_status
  ON library_copies (institution_id, book_id, status);

-- 3. Book Loans (Issue / Return / Overdue / Fine)
CREATE TABLE IF NOT EXISTS library_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  copy_id UUID NOT NULL REFERENCES library_copies(id) ON DELETE RESTRICT,
  book_id UUID NOT NULL REFERENCES library_books(id) ON DELETE RESTRICT,
  borrower_type TEXT NOT NULL DEFAULT 'student' CHECK (borrower_type IN ('student', 'staff')),
  borrower_id UUID NOT NULL,
  borrower_name TEXT,
  issued_by TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  due_at TIMESTAMPTZ NOT NULL,
  returned_at TIMESTAMPTZ,
  returned_to TEXT,
  fine_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  fine_paid BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'returned', 'overdue', 'lost')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_library_loans_inst_status_due
  ON library_loans (institution_id, status, due_at);

CREATE INDEX IF NOT EXISTS idx_library_loans_borrower
  ON library_loans (institution_id, borrower_type, borrower_id);

-- 4. Smart ID Cards (stores ONLY SHA-256 hash of opaque QR token — zero PII in QR!)
CREATE TABLE IF NOT EXISTS student_id_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES institutional_students(id) ON DELETE CASCADE,
  card_number TEXT NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL, -- short non-sensitive display hint (e.g. first 6 chars)
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'replaced', 'lost')),
  issued_by TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoked_reason TEXT,
  replaced_by_card_id UUID REFERENCES student_id_cards(id) ON DELETE SET NULL,
  UNIQUE (institution_id, card_number)
);

CREATE INDEX IF NOT EXISTS idx_student_id_cards_inst_student
  ON student_id_cards (institution_id, student_id, status);

-- 5. Smart ID Scan Audit Logs (stores SHA-256 token hash only, never raw token)
CREATE TABLE IF NOT EXISTS id_card_scan_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  card_id UUID REFERENCES student_id_cards(id) ON DELETE SET NULL,
  student_id UUID REFERENCES institutional_students(id) ON DELETE SET NULL,
  token_hash CHAR(64) NOT NULL,
  scanner_user_id TEXT NOT NULL,
  scanner_role TEXT NOT NULL,
  scan_purpose TEXT NOT NULL DEFAULT 'identity_verify',
  outcome TEXT NOT NULL CHECK (outcome IN ('allowed', 'denied_wrong_tenant', 'denied_revoked', 'denied_permission', 'not_found')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_id_card_scan_logs_inst_time
  ON id_card_scan_logs (institution_id, scanned_at DESC);
