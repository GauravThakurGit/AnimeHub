-- AniGlass Part 5: View Counting, Safe Like Counts, Safe Commenter Profiles, Comment Length Limit

-- 1. Limit comment length in the database (1 to 1000 chars)
ALTER TABLE public.comments
  DROP CONSTRAINT IF EXISTS comments_body_length_check;

ALTER TABLE public.comments
  ADD CONSTRAINT comments_body_length_check
  CHECK (char_length(trim(body)) >= 1 AND char_length(body) <= 1000);

-- 2. Track signed-in user views per episode (24-hour duplicate protection)
CREATE TABLE IF NOT EXISTS public.episode_view_logs (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  episode_id UUID NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, episode_id)
);

ALTER TABLE public.episode_view_logs ENABLE ROW LEVEL SECURITY;
-- No client policies on episode_view_logs; accessed only by record_episode_view()

-- 3. Security definer view counter (published episodes only; 24h dedupe for signed-in users)
CREATE OR REPLACE FUNCTION public.record_episode_view(p_episode_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_is_published BOOLEAN;
  v_last_viewed TIMESTAMPTZ;
BEGIN
  SELECT (e.is_published AND a.is_published)
  INTO v_is_published
  FROM public.episodes e
  JOIN public.anime a ON a.id = e.anime_id
  WHERE e.id = p_episode_id;

  IF NOT COALESCE(v_is_published, false) THEN
    RETURN false;
  END IF;

  IF v_user_id IS NOT NULL THEN
    SELECT viewed_at
    INTO v_last_viewed
    FROM public.episode_view_logs
    WHERE user_id = v_user_id
      AND episode_id = p_episode_id;

    IF v_last_viewed IS NOT NULL AND v_last_viewed > (now() - interval '24 hours') THEN
      RETURN false;
    END IF;

    INSERT INTO public.episode_view_logs (user_id, episode_id, viewed_at)
    VALUES (v_user_id, p_episode_id, now())
    ON CONFLICT (user_id, episode_id)
    DO UPDATE SET viewed_at = now();
  END IF;

  UPDATE public.episodes
  SET views = views + 1
  WHERE id = p_episode_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.record_episode_view(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_episode_view(UUID) TO anon, authenticated;

-- 4. Safe total like count function (likes table remains private under RLS)
CREATE OR REPLACE FUNCTION public.get_episode_like_count(p_episode_id UUID)
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1
      FROM public.episodes e
      JOIN public.anime a ON a.id = e.anime_id
      WHERE e.id = p_episode_id
        AND e.is_published = true
        AND a.is_published = true
    ) THEN (
      SELECT count(*)::BIGINT
      FROM public.likes l
      WHERE l.episode_id = p_episode_id
    )
    ELSE 0::BIGINT
  END;
$$;

REVOKE ALL ON FUNCTION public.get_episode_like_count(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_episode_like_count(UUID) TO anon, authenticated;

-- 5. Safe paginated comments function exposing ONLY commenter display_name and avatar_url
CREATE OR REPLACE FUNCTION public.get_episode_comments(
  p_episode_id UUID,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  episode_id UUID,
  body TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  display_name TEXT,
  avatar_url TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.user_id,
    c.episode_id,
    c.body,
    c.created_at,
    c.updated_at,
    COALESCE(NULLIF(trim(p.display_name), ''), 'Viewer') AS display_name,
    p.avatar_url
  FROM public.comments c
  JOIN public.episodes e ON e.id = c.episode_id
  JOIN public.anime a ON a.id = e.anime_id
  LEFT JOIN public.profiles p ON p.id = c.user_id
  WHERE c.episode_id = p_episode_id
    AND e.is_published = true
    AND a.is_published = true
  ORDER BY c.created_at DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 50)
  OFFSET GREATEST(p_offset, 0);
$$;

REVOKE ALL ON FUNCTION public.get_episode_comments(UUID, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_episode_comments(UUID, INTEGER, INTEGER) TO anon, authenticated;
