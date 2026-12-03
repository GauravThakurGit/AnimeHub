-- AniGlass Part 3: Admin Dashboard Stats RPC & Bucket Size/MIME Enforcement

-- 1. Enforce MIME types and file size limits on storage buckets
-- Adjust file_size_limit on 'videos' to match your Supabase plan (50 MB = 52428800 bytes on Free plan)
UPDATE storage.buckets
SET
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY['video/mp4', 'video/webm']
WHERE id = 'videos';

UPDATE storage.buckets
SET
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'posters';

-- 2. Security definer admin stats function (rejects non-admins)
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_total_anime BIGINT;
  v_total_episodes BIGINT;
  v_total_views BIGINT;
  v_total_users BIGINT;
  v_recent_uploads JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required'
      USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_total_anime FROM public.anime;
  SELECT count(*) INTO v_total_episodes FROM public.episodes;
  SELECT coalesce(sum(views), 0) INTO v_total_views FROM public.episodes;
  SELECT count(*) INTO v_total_users FROM public.profiles;

  SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_recent_uploads
  FROM (
    SELECT
      e.id,
      e.title,
      e.season_number,
      e.episode_number,
      e.is_published,
      e.views,
      e.duration_seconds,
      e.created_at,
      a.title AS anime_title,
      a.slug AS anime_slug
    FROM public.episodes e
    JOIN public.anime a ON a.id = e.anime_id
    ORDER BY e.created_at DESC
    LIMIT 8
  ) t;

  RETURN jsonb_build_object(
    'total_anime', v_total_anime,
    'total_episodes', v_total_episodes,
    'total_views', v_total_views,
    'total_users', v_total_users,
    'recent_uploads', v_recent_uploads
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_stats() TO authenticated;
