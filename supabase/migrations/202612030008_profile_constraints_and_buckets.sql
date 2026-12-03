-- AniGlass Part 7: Profile Length Constraints, Safe Signup Trigger, and 2MB Image Bucket Limits

-- 1. Enforce jpg, png, webp and 2 MB max on avatars and banners buckets
UPDATE storage.buckets
SET
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id IN ('avatars', 'banners');

-- 2. Normalize any existing rows before adding stricter length constraints
UPDATE public.profiles
SET
  display_name = CASE
    WHEN char_length(trim(COALESCE(display_name, ''))) = 0 THEN 'Viewer'
    ELSE left(trim(display_name), 40)
  END,
  bio = left(COALESCE(bio, ''), 160);

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_display_name_length_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_display_name_length_check
  CHECK (char_length(trim(display_name)) >= 1 AND char_length(display_name) <= 40);

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_bio_length_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_bio_length_check
  CHECK (char_length(bio) <= 160);

-- 3. Update signup trigger so long Google/OAuth names are safely truncated to 40 chars
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  raw_name TEXT;
  initial_name TEXT;
BEGIN
  raw_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    split_part(COALESCE(NEW.email, 'Viewer'), '@', 1),
    'Viewer'
  );

  initial_name := COALESCE(NULLIF(left(trim(raw_name), 40), ''), 'Viewer');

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
