-- Rollback for 017_library_and_smart_id.sql
DROP TABLE IF EXISTS id_card_scan_logs;
DROP TABLE IF EXISTS student_id_cards;
DROP TABLE IF EXISTS library_loans;
DROP TABLE IF EXISTS library_copies;
DROP TABLE IF EXISTS library_books;
