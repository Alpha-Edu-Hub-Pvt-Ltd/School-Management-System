-- OPT-IN Legacy Leave Store Migration Script (DO NOT AUTO-RUN ON PRODUCTION)
-- Consolidates legacy JSONB leave arrays in institutional_staff.leave_details
-- (`applications` and `recent_applications`) into the canonical
-- `institutional_leave_applications` table idempotently.

-- Dry-run inspection query (safe):
SELECT
  s.institution_id,
  s.id AS staff_id,
  s.full_name,
  jsonb_array_length(COALESCE(s.leave_details->'applications', '[]'::jsonb)) AS legacy_apps_count,
  jsonb_array_length(COALESCE(s.leave_details->'recent_applications', '[]'::jsonb)) AS recent_apps_count
FROM institutional_staff s
WHERE jsonb_array_length(COALESCE(s.leave_details->'applications', '[]'::jsonb)) > 0
   OR jsonb_array_length(COALESCE(s.leave_details->'recent_applications', '[]'::jsonb)) > 0;
