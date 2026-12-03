-- AniGlass Part 2: Core Schema, Foreign Keys, Unique Constraints & Indexes

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  banner_url TEXT,
  bio TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 160),
  accent_color TEXT NOT NULL DEFAULT 'peach' CHECK (accent_color IN ('peach', 'lavender', 'mint', 'sky', 'rose')),
  autoplay BOOLEAN NOT NULL DEFAULT true,
  history_paused BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. User Roles
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Anime
CREATE TABLE IF NOT EXISTS public.anime (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT,
  banner_url TEXT,
  release_year INTEGER CHECK (release_year >= 1900 AND release_year <= 2100),
  language TEXT NOT NULL DEFAULT 'Japanese',
  status TEXT NOT NULL DEFAULT 'ongoing' CHECK (status IN ('ongoing', 'completed')),
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Episodes
CREATE TABLE IF NOT EXISTS public.episodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anime_id UUID NOT NULL REFERENCES public.anime(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL DEFAULT 1 CHECK (season_number >= 1),
  episode_number INTEGER NOT NULL CHECK (episode_number >= 1),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  video_path TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  views BIGINT NOT NULL DEFAULT 0 CHECK (views >= 0),
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (anime_id, season_number, episode_number)
);

-- 5. Genres
CREATE TABLE IF NOT EXISTS public.genres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

-- 6. Anime Genres (join)
CREATE TABLE IF NOT EXISTS public.anime_genres (
  anime_id UUID NOT NULL REFERENCES public.anime(id) ON DELETE CASCADE,
  genre_id UUID NOT NULL REFERENCES public.genres(id) ON DELETE CASCADE,
  PRIMARY KEY (anime_id, genre_id)
);

-- 7. Favorite Genres
CREATE TABLE IF NOT EXISTS public.favorite_genres (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  genre_id UUID NOT NULL REFERENCES public.genres(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, genre_id)
);

-- 8. Watch History
CREATE TABLE IF NOT EXISTS public.watch_history (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  episode_id UUID NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  position_seconds INTEGER NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  completed BOOLEAN NOT NULL DEFAULT false,
  watched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, episode_id)
);

-- 9. Watchlist
CREATE TABLE IF NOT EXISTS public.watchlist (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  anime_id UUID NOT NULL REFERENCES public.anime(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, anime_id)
);

-- 10. Likes
CREATE TABLE IF NOT EXISTS public.likes (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  episode_id UUID NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, episode_id)
);

-- 11. Comments
CREATE TABLE IF NOT EXISTS public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  episode_id UUID NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles (role);
CREATE INDEX IF NOT EXISTS idx_anime_published_created ON public.anime (is_published, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_anime_slug ON public.anime (slug);
CREATE INDEX IF NOT EXISTS idx_episodes_anime_season_ep ON public.episodes (anime_id, season_number, episode_number);
CREATE INDEX IF NOT EXISTS idx_episodes_published_views ON public.episodes (is_published, views DESC);
CREATE INDEX IF NOT EXISTS idx_anime_genres_genre ON public.anime_genres (genre_id);
CREATE INDEX IF NOT EXISTS idx_favorite_genres_genre ON public.favorite_genres (genre_id);
CREATE INDEX IF NOT EXISTS idx_watch_history_user_watched ON public.watch_history (user_id, watched_at DESC);
CREATE INDEX IF NOT EXISTS idx_watchlist_user_created ON public.watchlist (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_likes_episode ON public.likes (episode_id);
CREATE INDEX IF NOT EXISTS idx_comments_episode_created ON public.comments (episode_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_user ON public.comments (user_id);
