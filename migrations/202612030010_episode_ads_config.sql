-- AniGlass Part 10: Per-Episode Max Mid-Roll Ads Setting

ALTER TABLE public.episodes
  ADD COLUMN IF NOT EXISTS max_ads INTEGER NOT NULL DEFAULT 2
  CHECK (max_ads >= 0 AND max_ads <= 10);
