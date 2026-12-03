import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Anime, Episode } from '../types/database'
import type { AnimeWithStats } from './discoveryService'

export interface WatchPageData {
  episode: Episode
  anime: Anime
  episodes: Episode[]
  nextEpisode: Episode | null
  relatedAnime: AnimeWithStats[]
}

export interface WatchCommentItem {
  id: string
  user_id: string
  episode_id: string
  body: string
  created_at: string
  updated_at: string
  display_name: string
  avatar_url: string | null
}

export async function fetchWatchEpisodeData(
  episodeId: string,
): Promise<WatchPageData | null> {
  if (!isSupabaseConfigured || !episodeId) return null

  const { data: epRow, error: epError } = await supabase
    .from('episodes')
    .select('*, anime!inner(*)')
    .eq('id', episodeId)
    .eq('is_published', true)
    .eq('anime.is_published', true)
    .maybeSingle()

  if (epError) throw epError
  if (!epRow) return null

  const { anime, ...episodeFields } = epRow as Episode & { anime: Anime }
  const episode = episodeFields as Episode

  const [episodesRes, genreLinksRes] = await Promise.all([
    supabase
      .from('episodes')
      .select('*')
      .eq('anime_id', anime.id)
      .eq('is_published', true)
      .order('season_number', { ascending: true })
      .order('episode_number', { ascending: true }),
    supabase
      .from('anime_genres')
      .select('genre_id')
      .eq('anime_id', anime.id),
  ])

  if (episodesRes.error) throw episodesRes.error
  if (genreLinksRes.error) throw genreLinksRes.error

  const episodes = (episodesRes.data ?? []) as Episode[]
  const currentIndex = episodes.findIndex((e) => e.id === episode.id)
  const nextEpisode =
    currentIndex >= 0 && currentIndex + 1 < episodes.length
      ? episodes[currentIndex + 1]
      : null

  let relatedAnime: AnimeWithStats[] = []
  const genreIds = (genreLinksRes.data ?? []).map((g) => g.genre_id)
  if (genreIds.length > 0) {
    const { data: relatedLinks } = await supabase
      .from('anime_genres')
      .select('anime_id')
      .in('genre_id', genreIds)
      .neq('anime_id', anime.id)

    const relatedIds = Array.from(new Set((relatedLinks ?? []).map((r) => r.anime_id)))
    if (relatedIds.length > 0) {
      const { data: relatedRows } = await supabase
        .from('anime_with_stats')
        .select('*')
        .eq('is_published', true)
        .in('id', relatedIds)
        .order('total_views', { ascending: false })
        .limit(6)

      relatedAnime = (relatedRows ?? []) as AnimeWithStats[]
    }
  }

  return {
    episode,
    anime,
    episodes,
    nextEpisode,
    relatedAnime,
  }
}

export async function recordEpisodeView(episodeId: string): Promise<boolean> {
  if (!isSupabaseConfigured) return false
  const { data, error } = await supabase.rpc('record_episode_view', {
    p_episode_id: episodeId,
  })
  if (error) throw error
  return Boolean(data)
}

export async function fetchEpisodeLikeState(
  episodeId: string,
  userId?: string,
): Promise<{ count: number; liked: boolean }> {
  if (!isSupabaseConfigured) return { count: 0, liked: false }

  const countPromise = supabase.rpc('get_episode_like_count', {
    p_episode_id: episodeId,
  })

  const likedPromise = userId
    ? supabase
        .from('likes')
        .select('episode_id')
        .eq('user_id', userId)
        .eq('episode_id', episodeId)
        .maybeSingle()
    : Promise.resolve({ data: null, error: null })

  const [countRes, likedRes] = await Promise.all([countPromise, likedPromise])
  if (countRes.error) throw countRes.error
  if (likedRes.error) throw likedRes.error

  return {
    count: Number(countRes.data ?? 0),
    liked: Boolean(likedRes.data),
  }
}

export async function toggleEpisodeLike(
  episodeId: string,
  userId: string,
  currentlyLiked: boolean,
): Promise<boolean> {
  if (currentlyLiked) {
    const { error } = await supabase
      .from('likes')
      .delete()
      .eq('user_id', userId)
      .eq('episode_id', episodeId)
    if (error) throw error
    return false
  } else {
    const { error } = await supabase
      .from('likes')
      .insert({ user_id: userId, episode_id: episodeId })
    if (error) throw error
    return true
  }
}

export async function fetchWatchlistState(
  animeId: string,
  userId?: string,
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId) return false
  const { data, error } = await supabase
    .from('watchlist')
    .select('anime_id')
    .eq('user_id', userId)
    .eq('anime_id', animeId)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export async function toggleWatchlist(
  animeId: string,
  userId: string,
  currentlySaved: boolean,
): Promise<boolean> {
  if (currentlySaved) {
    const { error } = await supabase
      .from('watchlist')
      .delete()
      .eq('user_id', userId)
      .eq('anime_id', animeId)
    if (error) throw error
    return false
  } else {
    const { error } = await supabase
      .from('watchlist')
      .insert({ user_id: userId, anime_id: animeId })
    if (error) throw error
    return true
  }
}

export async function fetchEpisodeComments(
  episodeId: string,
  page = 0,
  pageSize = 15,
): Promise<{ items: WatchCommentItem[]; hasMore: boolean }> {
  if (!isSupabaseConfigured) return { items: [], hasMore: false }
  const { data, error } = await supabase.rpc('get_episode_comments', {
    p_episode_id: episodeId,
    p_limit: pageSize + 1,
    p_offset: page * pageSize,
  })
  if (error) throw error
  const rows = (data ?? []) as WatchCommentItem[]
  return {
    items: rows.slice(0, pageSize),
    hasMore: rows.length > pageSize,
  }
}

export async function addEpisodeComment(
  episodeId: string,
  userId: string,
  body: string,
): Promise<void> {
  const { error } = await supabase.from('comments').insert({
    episode_id: episodeId,
    user_id: userId,
    body: body.trim(),
  })
  if (error) throw error
}

export async function updateEpisodeComment(
  commentId: string,
  body: string,
): Promise<void> {
  const { error } = await supabase
    .from('comments')
    .update({ body: body.trim(), updated_at: new Date().toISOString() })
    .eq('id', commentId)
  if (error) throw error
}

export async function deleteEpisodeComment(commentId: string): Promise<void> {
  const { error } = await supabase.from('comments').delete().eq('id', commentId)
  if (error) throw error
}
