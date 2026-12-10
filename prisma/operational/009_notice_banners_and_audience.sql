-- Operational Migration 009: Notice Banner Fields & Role-Separated Audience Filters
-- Adds explicit banner presentation columns so banners render in the mobile
-- Spotlight Carousel rather than the regular notices feed, while keeping
-- Students / Teachers / Both audience targeting cleanly separated.

ALTER TABLE public.institutional_notices
  ADD COLUMN IF NOT EXISTS is_banner BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS banner_title TEXT,
  ADD COLUMN IF NOT EXISTS banner_subtitle TEXT,
  ADD COLUMN IF NOT EXISTS banner_tag_1 TEXT,
  ADD COLUMN IF NOT EXISTS banner_tag_2 TEXT,
  ADD COLUMN IF NOT EXISTS banner_tag_3 TEXT;

CREATE INDEX IF NOT EXISTS idx_institutional_notices_inst_banner_audience
  ON public.institutional_notices (institution_id, is_banner, target_audience, created_at DESC);
