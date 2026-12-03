import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Anime, Episode } from '../types/database'

export interface HistoryEntry {
  episode_id: string
  position_seconds: number
  completed: boolean
  watched_at: string
  progress_percent: number
  episode: Episode & {
    anime: Pick<Anime, 'id' | 'title' | 'slug' | 'thumbnail_url' | 'is_published'>
  }
}

export interface WatchlistEntry {
  anime_id: string
  created_at: string
  anime: Anime
}

export async function fetchSavedEpisodePosition(
  userId: string | undefined,
  episodeId: string,
): Promise<number> {
  if (!isSupabaseConfigured || !userId || !episodeId) return 0

  const { data, error } = await supabase
    .from('watch_history')
    .select('position_seconds, completed')
    .eq('user_id', userId)
    .eq('episode_id', episodeId)
    .maybeSingle()

  if (error || !data) return 0
  if (data.completed) return 0
  return Math.max(0, data.position_seconds)
}

export async function saveWatchProgress({
  userId,
  episodeId,
  positionSeconds,
  durationSeconds,
  historyPaused,
}: {
  userId: string
  episodeId: string
  positionSeconds: number
  durationSeconds: number
  historyPaused: boolean
}): Promise<void> {
  if (!isSupabaseConfigured || !userId || !episodeId || historyPaused) return

  const safePos = Math.max(0, Math.floor(positionSeconds))
  const completed =
    durationSeconds > 0 && safePos / durationSeconds >= 0.9

  const { error } = await supabase.from('watch_history').upsert(
    {
      user_id: userId,
      episode_id: episodeId,
      position_seconds: safePos,
      completed,
      watched_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,episode_id' },
  )

  if (error && error.code !== '42501') {
    throw error
  }
}

export async function fetchUserEpisodeProgressMap(
  userId: string | undefined,
): Promise<Record<string, number>> {
  if (!isSupabaseConfigured || !userId) return {}

  const { data, error } = await supabase
    .from('watch_history')
    .select('episode_id, position_seconds, completed, episodes(duration_seconds)')
    .eq('user_id', userId)

  if (error || !data) return {}

  const map: Record<string, number> = {}
  for (const row of data as unknown as Array<{
    episode_id: string
    position_seconds: number
    completed: boolean
    episodes?: { duration_seconds?: number } | null
  }>) {
    if (row.completed) {
      map[row.episode_id] = 100
    } else {
      const dur = row.episodes?.duration_seconds ?? 0
      map[row.episode_id] =
        dur > 0 ? Math.min(99, Math.round((row.position_seconds / dur) * 100)) : 0
    }
  }
  return map
}

export async function fetchWatchHistoryPage({
  userId,
  page = 0,
  pageSize = 20,
}: {
  userId: string
  page?: number
  pageSize?: number
}): Promise<{ items: HistoryEntry[]; hasMore: boolean }> {
  if (!isSupabaseConfigured || !userId) return { items: [], hasMore: false }

  const from = page * pageSize
  const to = from + pageSize

  const { data, error } = await supabase
    .from('watch_history')
    .select(
      'episode_id, position_seconds, completed, watched_at, episodes!inner(*, anime!inner(id, title, slug, thumbnail_url, is_published))',
    )
    .eq('user_id', userId)
    .eq('episodes.is_published', true)
    .eq('episodes.anime.is_published', true)
    .order('watched_at', { ascending: false })
    .range(from, to)

  if (error) throw error

  const rows = (data ?? []) as unknown as Array<{
    episode_id: string
    position_seconds: number
    completed: boolean
    watched_at: string
    episodes: Episode & {
      anime: Pick<Anime, 'id' | 'title' | 'slug' | 'thumbnail_url' | 'is_published'>
    }
  }>

  const mapped: HistoryEntry[] = rows.slice(0, pageSize).map((r) => {
    const dur = r.episodes.duration_seconds || 1
    const pct = r.completed
      ? 100
      : Math.min(99, Math.round((r.position_seconds / dur) * 100))
    return {
      episode_id: r.episode_id,
      position_seconds: r.position_seconds,
      completed: r.completed,
      watched_at: r.watched_at,
      progress_percent: pct,
      episode: r.episodes,
    }
  })

  return {
    items: mapped,
    hasMore: rows.length > pageSize,
  }
}

export async function removeWatchHistoryItem(
  userId: string,
  episodeId: string,
): Promise<void> {
  const { error } = await supabase
    .from('watch_history')
    .delete()
    .eq('user_id', userId)
    .eq('episode_id', episodeId)
  if (error) throw error
}

export async function clearAllWatchHistory(userId: string): Promise<void> {
  const { error } = await supabase
    .from('watch_history')
    .delete()
    .eq('user_id', userId)
  if (error) throw error
}

export async function setHistoryPaused(
  userId: string,
  paused: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ history_paused: paused })
    .eq('id', userId)
  if (error) throw error
}

export async function fetchWatchlistItems({
  userId,
  sort = 'recent',
}: {
  userId: string
  sort?: 'recent' | 'az'
}): Promise<WatchlistEntry[]> {
  if (!isSupabaseConfigured || !userId) return []

  const { data, error } = await supabase
    .from('watchlist')
    .select('anime_id, created_at, anime!inner(*)')
    .eq('user_id', userId)
    .eq('anime.is_published', true)
    .order('created_at', { ascending: false })

  if (error) throw error

  const items = (data ?? []) as unknown as WatchlistEntry[]
  if (sort === 'az') {
    return [...items].sort((a, b) =>
      a.anime.title.localeCompare(b.anime.title),
    )
  }
  return items
}
