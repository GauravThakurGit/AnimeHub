-- AniGlass Part 2: RLS, Security Definer Helper, and Auth Signup Trigger

-- Enable Row Level Security on every table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anime ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.episodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anime_genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorite_genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watchlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

-- Security definer admin check with fixed search_path
CREATE OR REPLACE FUNCTION public.is_admin()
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
      AND role = 'admin'
  );
$$;

-- Trigger function: auto-create profile and 'user' role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  initial_name TEXT;
BEGIN
  initial_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    split_part(COALESCE(NEW.email, 'user'), '@', 1)
  );

  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    initial_name,
    NULLIF(trim(NEW.raw_user_meta_data ->> 'avatar_url'), '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- PROFILES: users access only their own profile (admins can view for moderation)
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- USER_ROLES: read own role only; NO client can insert, update, or delete roles
CREATE POLICY "Users can read own role"
  ON public.user_roles FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

-- ANIME: guests/users read only published; only admins write
CREATE POLICY "Read published anime or admin all"
  ON public.anime FOR SELECT
  USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins can insert anime"
  ON public.anime FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update anime"
  ON public.anime FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete anime"
  ON public.anime FOR DELETE
  USING (public.is_admin());

-- EPISODES: visible only if episode AND parent anime are published (or admin)
CREATE POLICY "Read published episodes of published anime or admin all"
  ON public.episodes FOR SELECT
  USING (
    public.is_admin()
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

CREATE POLICY "Admins can insert episodes"
  ON public.episodes FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update episodes"
  ON public.episodes FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete episodes"
  ON public.episodes FOR DELETE
  USING (public.is_admin());

-- GENRES: public read; only admins write
CREATE POLICY "Anyone can read genres"
  ON public.genres FOR SELECT
  USING (true);

CREATE POLICY "Admins can insert genres"
  ON public.genres FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update genres"
  ON public.genres FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete genres"
  ON public.genres FOR DELETE
  USING (public.is_admin());

-- ANIME_GENRES: read for published anime or admin; only admins write
CREATE POLICY "Read anime_genres for published anime or admin"
  ON public.anime_genres FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.anime a
      WHERE a.id = anime_id
        AND a.is_published = true
    )
  );

CREATE POLICY "Admins can insert anime_genres"
  ON public.anime_genres FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete anime_genres"
  ON public.anime_genres FOR DELETE
  USING (public.is_admin());

-- FAVORITE_GENRES: users access only their own
CREATE POLICY "Users manage own favorite genres"
  ON public.favorite_genres FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- WATCH_HISTORY: users access only their own
CREATE POLICY "Users manage own watch history"
  ON public.watch_history FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- WATCHLIST: users access only their own
CREATE POLICY "Users manage own watchlist"
  ON public.watchlist FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- LIKES: users access only their own
CREATE POLICY "Users manage own likes"
  ON public.likes FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- COMMENTS: public read on published episodes; users insert/edit/delete own; admins delete any
CREATE POLICY "Read comments on published episodes or admin"
  ON public.comments FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.episodes e
      JOIN public.anime a ON a.id = e.anime_id
      WHERE e.id = episode_id
        AND e.is_published = true
        AND a.is_published = true
    )
  );

CREATE POLICY "Authenticated users can comment on published episodes"
  ON public.comments FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM public.episodes e
      JOIN public.anime a ON a.id = e.anime_id
      WHERE e.id = episode_id
        AND e.is_published = true
        AND a.is_published = true
    )
  );

CREATE POLICY "Users can update own comments"
  ON public.comments FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own comments or admin deletes any"
  ON public.comments FOR DELETE
  USING (auth.uid() = user_id OR public.is_admin());
