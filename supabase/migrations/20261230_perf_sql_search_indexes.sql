-- Performance indexes for indexable audit_logs & JSONB target_grades lookups
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_created
  ON public.audit_logs (entity, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_details_prefix
  ON public.audit_logs (details text_pattern_ops);

CREATE INDEX IF NOT EXISTS idx_exams_target_grades_gin
  ON public.institutional_examinations USING gin (target_grades);
