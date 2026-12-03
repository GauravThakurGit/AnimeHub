export type UserRoleType = 'user' | 'sub_admin' | 'admin'
export type AccentColor = 'peach' | 'lavender' | 'mint' | 'sky' | 'rose'
export type AnimeStatus = 'ongoing' | 'completed'

export interface Profile {
  id: string
  display_name: string
  avatar_url: string | null
  banner_url: string | null
  bio: string
  accent_color: AccentColor
  autoplay: boolean
  history_paused: boolean
  created_at: string
}

export interface UserRole {
  user_id: string
  role: UserRoleType
  created_at: string
}

export interface Anime {
  id: string
  title: string
  slug: string
  description: string
  thumbnail_url: string | null
  banner_url: string | null
  release_year: number | null
  language: string
  status: AnimeStatus
  is_published: boolean
  created_at: string
}

export interface Episode {
  id: string
  anime_id: string
  season_number: number
  episode_number: number
  title: string
  description: string
  video_path: string
  thumbnail_url: string | null
  duration_seconds: number
  views: number
  max_ads: number
  is_published: boolean
  created_at: string
}

export interface Genre {
  id: string
  name: string
  slug: string
}

export interface WatchHistoryItem {
  user_id: string
  episode_id: string
  position_seconds: number
  completed: boolean
  watched_at: string
}

export interface WatchlistItem {
  user_id: string
  anime_id: string
  created_at: string
}

export interface EpisodeComment {
  id: string
  user_id: string
  episode_id: string
  body: string
  created_at: string
  updated_at: string
}
