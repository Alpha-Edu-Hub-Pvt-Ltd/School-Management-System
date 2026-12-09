-- Back up the database first, and apply the operational migrations.
-- PostgreSQL 16+ is required for IS JSON OBJECT.
WITH candidates AS (
  SELECT id, CASE WHEN notes IS JSON OBJECT THEN notes::jsonb END AS metadata
  FROM institutions
), changed AS (
  UPDATE institutions AS institution
  SET notes = jsonb_set(candidates.metadata, '{temporary_password}', '""'::jsonb)::text,
      must_reset_password = TRUE
  FROM candidates
  WHERE institution.id = candidates.id
    AND NULLIF(candidates.metadata->>'temporary_password', '') IS NOT NULL
  RETURNING institution.id
)
SELECT count(*) AS institution_rows_changed FROM changed;
