-- AniGlass Part 4: Default Genres Seed & RLS-Respecting Published Anime Stats View

-- 1. Seed default genres without duplicating existing ones
INSERT INTO public.genres (name, slug)
VALUES
  ('Action', 'action'),
  ('Adventure', 'adventure'),
  ('Comedy', 'comedy'),
  ('Drama', 'drama'),
  ('Fantasy', 'fantasy'),
  ('Horror', 'horror'),
  ('Mystery', 'mystery'),
  ('Romance', 'romance'),
  ('Sci-Fi', 'sci-fi'),
  ('Slice of Life', 'slice-of-life'),
  ('Sports', 'sports'),
  ('Supernatural', 'supernatural')
ON CONFLICT (slug) DO NOTHING;

-- 2. Published anime with total_views = sum of its published episodes' views
-- Uses security_invoker = true and explicitly filters is_published = true so drafts never appear
CREATE OR REPLACE VIEW public.anime_with_stats
WITH (security_invoker = true) AS
SELECT
  a.id,
  a.title,
  a.slug,
  a.description,
  a.thumbnail_url,
  a.banner_url,
  a.release_year,
  a.language,
  a.status,
  a.is_published,
  a.created_at,
  COALESCE(SUM(e.views) FILTER (WHERE e.is_published = true), 0)::BIGINT AS total_views,
  COUNT(e.id) FILTER (WHERE e.is_published = true)::INTEGER AS published_episode_count
FROM public.anime a
LEFT JOIN public.episodes e ON e.anime_id = a.id
WHERE a.is_published = true
GROUP BY a.id;

GRANT SELECT ON public.anime_with_stats TO anon, authenticated;
