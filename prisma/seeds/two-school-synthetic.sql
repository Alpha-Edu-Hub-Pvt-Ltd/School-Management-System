-- Synthetic Two-School Seed for Isolated Staging & Multi-Tenant Verification
-- Safe, idempotent synthetic records only (no real student, staff, or school PII).

INSERT INTO institutions (id, name, slug, location, contact_email, status, plan_id, per_student_fee, base_fee, student_count, staff_count)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'Alpha Staging Academy A', 'alpha-staging-a', 'Bengaluru, India', 'admin-a@staging.invalid', 'active', 'growth', 100, 1000, 2, 2),
  ('22222222-2222-4222-8222-222222222222', 'Beta Staging Academy B', 'beta-staging-b', 'Mumbai, India', 'admin-b@staging.invalid', 'active', 'growth', 150, 1500, 1, 1)
ON CONFLICT (id) DO NOTHING;

-- Synthetic Platform Users (Super Admin + Accountants)
INSERT INTO platform_users (id, full_name, email, role, institution_id, status)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'QA Super Admin', 'qa-superadmin@staging.invalid', 'SUPER_ADMIN', NULL, 'active'),
  ('33333333-3333-4333-8333-333333333331', 'Accountant School A', 'accountant-a@staging.invalid', 'ACCOUNTANT', '11111111-1111-4111-8111-111111111111', 'active'),
  ('44444444-4444-4444-8444-444444444441', 'Accountant School B', 'accountant-b@staging.invalid', 'ACCOUNTANT', '22222222-2222-4222-8222-222222222222', 'active')
ON CONFLICT (id) DO NOTHING;

-- Synthetic Staff / Teachers
INSERT INTO institutional_staff (id, institution_id, staff_code, full_name, email, designation, department, staff_type, monthly_salary, status)
VALUES
  ('33333333-3333-4333-8333-333333333332', '11111111-1111-4111-8111-111111111111', 'STF-A-01', 'Teacher School A', 'teacher-a@staging.invalid', 'Senior Teacher', 'Mathematics', 'Teacher', 45000, 'active'),
  ('44444444-4444-4444-8444-444444444442', '22222222-2222-4222-8222-222222222222', 'STF-B-01', 'Teacher School B', 'teacher-b@staging.invalid', 'Senior Teacher', 'Science', 'Teacher', 45000, 'active')
ON CONFLICT (id) DO NOTHING;

-- Synthetic Classes
INSERT INTO institutional_classes (id, institution_id, class_grade, section, class_label, status)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-4111-8111-111111111111', 'Class 10', 'A', 'Class 10-A', 'active'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', '22222222-2222-4222-8222-222222222222', 'Class 10', 'A', 'Class 10-A', 'active')
ON CONFLICT (id) DO NOTHING;

-- Synthetic Students (with verified Parent emails for School A and School B)
INSERT INTO institutional_students (id, institution_id, class_id, student_code, full_name, student_email, parent_name, parent_email, class_grade, section, roll_number, fee_amount_due, fee_amount_paid, fee_status, status)
VALUES
  ('55555555-5555-4555-8555-555555555551', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'STU-A-01', 'Student A1', 'student-a1@staging.invalid', 'Parent A1', 'parent-a1@staging.invalid', 'Class 10', 'A', '1', 5000, 0, 'pending', 'active'),
  ('55555555-5555-4555-8555-555555555552', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'STU-A-02', 'Student A2', 'student-a2@staging.invalid', 'Parent A2', 'parent-a2@staging.invalid', 'Class 10', 'A', '2', 5000, 0, 'pending', 'active'),
  ('66666666-6666-4666-8666-666666666661', '22222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'STU-B-01', 'Student B1', 'student-b1@staging.invalid', 'Parent B1', 'parent-b1@staging.invalid', 'Class 10', 'A', '1', 7500, 0, 'pending', 'active')
ON CONFLICT (id) DO NOTHING;
