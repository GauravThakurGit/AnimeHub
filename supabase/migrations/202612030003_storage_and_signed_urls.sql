-- AniGlass Part 2: Storage Buckets and Storage RLS Policies

-- Create buckets
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('videos', 'videos', false),
  ('posters', 'posters', true),
  ('avatars', 'avatars', true),
  ('banners', 'banners', true)
ON CONFLICT (id) DO NOTHING;

-- VIDEOS BUCKET (private; signed URLs only for published episodes or admins)
CREATE POLICY "Admins or published episode viewers can read videos"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'videos'
    AND (
      public.is_admin()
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

CREATE POLICY "Only admins can upload videos"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'videos' AND public.is_admin());

CREATE POLICY "Only admins can update videos"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'videos' AND public.is_admin())
  WITH CHECK (bucket_id = 'videos' AND public.is_admin());

CREATE POLICY "Only admins can delete videos"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'videos' AND public.is_admin());

-- POSTERS BUCKET (public read, admin write)
CREATE POLICY "Anyone can read posters"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'posters');

CREATE POLICY "Only admins can upload posters"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'posters' AND public.is_admin());

CREATE POLICY "Only admins can update posters"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'posters' AND public.is_admin())
  WITH CHECK (bucket_id = 'posters' AND public.is_admin());

CREATE POLICY "Only admins can delete posters"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'posters' AND public.is_admin());

-- AVATARS & BANNERS BUCKETS (public read, users write only inside own <uid>/ folder)
CREATE POLICY "Anyone can read avatars and banners"
  ON storage.objects FOR SELECT
  USING (bucket_id IN ('avatars', 'banners'));

CREATE POLICY "Users upload avatars or banners to own folder"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id IN ('avatars', 'banners')
    AND auth.role() = 'authenticated'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users update own avatars or banners"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id IN ('avatars', 'banners')
    AND auth.uid()::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id IN ('avatars', 'banners')
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users delete own avatars or banners"
  ON storage.objects FOR DELETE
  USING (
    bucket_id IN ('avatars', 'banners')
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
