-- AniGlass Part 9: Sub-Admin Role & Admin User Role Management RPCs

-- 1. Allow 'sub_admin' in user_roles
ALTER TABLE public.user_roles
  DROP CONSTRAINT IF EXISTS user_roles_role_check;

ALTER TABLE public.user_roles
  ADD CONSTRAINT user_roles_role_check
  CHECK (role IN ('user', 'sub_admin', 'admin'));

-- 2. Helper function: is_content_manager() for admin OR sub_admin
CREATE OR REPLACE FUNCTION public.is_content_manager()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role IN ('admin', 'sub_admin')
  );
$$;

-- 3. Update content & storage policies to allow admin OR sub_admin
DROP POLICY IF EXISTS "Read published anime or admin all" ON public.anime;
CREATE POLICY "Read published anime or admin all"
  ON public.anime FOR SELECT
  USING (is_published = true OR public.is_content_manager());

DROP POLICY IF EXISTS "Admins can insert anime" ON public.anime;
CREATE POLICY "Admins can insert anime"
  ON public.anime FOR INSERT
  WITH CHECK (public.is_content_manager());

DROP POLICY IF EXISTS "Admins can update anime" ON public.anime;
CREATE POLICY "Admins can update anime"
  ON public.anime FOR UPDATE
  USING (public.is_content_manager())
  WITH CHECK (public.is_content_manager());

DROP POLICY IF EXISTS "Admins can delete anime" ON public.anime;
CREATE POLICY "Admins can delete anime"
  ON public.anime FOR DELETE
  USING (public.is_content_manager());

DROP POLICY IF EXISTS "Read published episodes of published anime or admin all" ON public.episodes;
CREATE POLICY "Read published episodes of published anime or admin all"
  ON public.episodes FOR SELECT
  USING (
    public.is_content_manager()
    OR (
      is_published = true
      AND EXISTS (
        SELECT 1
        FROM public.anime a
        WHERE a.id = anime_id
          AND a.is_published = true
      )
    )
  );

DROP POLICY IF EXISTS "Admins can insert episodes" ON public.episodes;
CREATE POLICY "Admins can insert episodes"
  ON public.episodes FOR INSERT
  WITH CHECK (public.is_content_manager());

DROP POLICY IF EXISTS "Admins can update episodes" ON public.episodes;
CREATE POLICY "Admins can update episodes"
  ON public.episodes FOR UPDATE
  USING (public.is_content_manager())
  WITH CHECK (public.is_content_manager());

DROP POLICY IF EXISTS "Admins can delete episodes" ON public.episodes;
CREATE POLICY "Admins can delete episodes"
  ON public.episodes FOR DELETE
  USING (public.is_content_manager());

DROP POLICY IF EXISTS "Admins can insert genres" ON public.genres;
CREATE POLICY "Admins can insert genres"
  ON public.genres FOR INSERT
  WITH CHECK (public.is_content_manager());

DROP POLICY IF EXISTS "Admins can update genres" ON public.genres;
CREATE POLICY "Admins can update genres"
  ON public.genres FOR UPDATE
  USING (public.is_content_manager())
  WITH CHECK (public.is_content_manager());

DROP POLICY IF EXISTS "Admins can delete genres" ON public.genres;
CREATE POLICY "Admins can delete genres"
  ON public.genres FOR DELETE
  USING (public.is_content_manager());

DROP POLICY IF EXISTS "Read anime_genres for published anime or admin" ON public.anime_genres;
CREATE POLICY "Read anime_genres for published anime or admin"
  ON public.anime_genres FOR SELECT
  USING (
    public.is_content_manager()
    OR EXISTS (
      SELECT 1
      FROM public.anime a
      WHERE a.id = anime_id
        AND a.is_published = true
    )
  );

DROP POLICY IF EXISTS "Admins can insert anime_genres" ON public.anime_genres;
CREATE POLICY "Admins can insert anime_genres"
  ON public.anime_genres FOR INSERT
  WITH CHECK (public.is_content_manager());

DROP POLICY IF EXISTS "Admins can delete anime_genres" ON public.anime_genres;
CREATE POLICY "Admins can delete anime_genres"
  ON public.anime_genres FOR DELETE
  USING (public.is_content_manager());

DROP POLICY IF EXISTS "Read comments on published episodes or admin" ON public.comments;
CREATE POLICY "Read comments on published episodes or admin"
  ON public.comments FOR SELECT
  USING (
    public.is_content_manager()
    OR EXISTS (
      SELECT 1
      FROM public.episodes e
      JOIN public.anime a ON a.id = e.anime_id
      WHERE e.id = episode_id
        AND e.is_published = true
        AND a.is_published = true
    )
  );

DROP POLICY IF EXISTS "Users delete own comments or admin deletes any" ON public.comments;
CREATE POLICY "Users delete own comments or admin deletes any"
  ON public.comments FOR DELETE
  USING (auth.uid() = user_id OR public.is_content_manager());

-- Storage policies for videos & posters
DROP POLICY IF EXISTS "Admins or published episode viewers can read videos" ON storage.objects;
CREATE POLICY "Admins or published episode viewers can read videos"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'videos'
    AND (
      public.is_content_manager()
      OR EXISTS (
        SELECT 1
        FROM public.episodes e
        JOIN public.anime a ON a.id = e.anime_id
        WHERE e.video_path = name
          AND e.is_published = true
          AND a.is_published = true
      )
    )
  );

DROP POLICY IF EXISTS "Only admins can upload videos" ON storage.objects;
CREATE POLICY "Only admins can upload videos"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'videos' AND public.is_content_manager());

DROP POLICY IF EXISTS "Only admins can update videos" ON storage.objects;
CREATE POLICY "Only admins can update videos"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'videos' AND public.is_content_manager())
  WITH CHECK (bucket_id = 'videos' AND public.is_content_manager());

DROP POLICY IF EXISTS "Only admins can delete videos" ON storage.objects;
CREATE POLICY "Only admins can delete videos"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'videos' AND public.is_content_manager());

DROP POLICY IF EXISTS "Only admins can upload posters" ON storage.objects;
CREATE POLICY "Only admins can upload posters"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'posters' AND public.is_content_manager());

DROP POLICY IF EXISTS "Only admins can update posters" ON storage.objects;
CREATE POLICY "Only admins can update posters"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'posters' AND public.is_content_manager())
  WITH CHECK (bucket_id = 'posters' AND public.is_content_manager());

DROP POLICY IF EXISTS "Only admins can delete posters" ON storage.objects;
CREATE POLICY "Only admins can delete posters"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'posters' AND public.is_content_manager());

-- 4. Update dashboard stats function to allow admin OR sub_admin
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
  IF NOT public.is_content_manager() THEN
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

-- 5. Admin-only: list users & their roles
CREATE OR REPLACE FUNCTION public.get_admin_users(p_search TEXT DEFAULT '')
RETURNS TABLE (
  user_id UUID,
  email TEXT,
  display_name TEXT,
  role TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_search TEXT := lower(trim(COALESCE(p_search, '')));
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: full admin access required'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    u.id AS user_id,
    u.email::TEXT AS email,
    COALESCE(NULLIF(trim(p.display_name), ''), 'Viewer') AS display_name,
    COALESCE(r.role, 'user') AS role,
    u.created_at
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  LEFT JOIN public.user_roles r ON r.user_id = u.id
  WHERE v_search = ''
     OR lower(u.email::TEXT) LIKE '%' || v_search || '%'
     OR lower(COALESCE(p.display_name, '')) LIKE '%' || v_search || '%'
  ORDER BY u.created_at DESC
  LIMIT 100;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_users(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_users(TEXT) TO authenticated;

-- 6. Admin-only: assign user role ('user', 'sub_admin', 'admin')
CREATE OR REPLACE FUNCTION public.set_user_role(
  p_target_user_id UUID,
  p_role TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_count INTEGER;
  v_current_role TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: full admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_role NOT IN ('user', 'sub_admin', 'admin') THEN
    RAISE EXCEPTION 'Invalid role: %', p_role;
  END IF;

  SELECT role INTO v_current_role
  FROM public.user_roles
  WHERE user_id = p_target_user_id;

  IF v_current_role = 'admin' AND p_role <> 'admin' THEN
    SELECT count(*) INTO v_admin_count
    FROM public.user_roles
    WHERE role = 'admin';

    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'Cannot demote the last admin account';
    END IF;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_target_user_id, p_role)
  ON CONFLICT (user_id)
  DO UPDATE SET role = EXCLUDED.role;
END;
$$;

REVOKE ALL ON FUNCTION public.set_user_role(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_user_role(UUID, TEXT) TO authenticated;
