import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { sanitizeSearchInput } from '../lib/formatters'
import type { Anime, Episode, Genre } from '../types/database'

export interface AnimeWithStats extends Anime {
  total_views: number
  published_episode_count: number
}

export interface EpisodeCardData {
  id: string
  anime_id: string
  season_number: number
  episode_number: number
  title: string
  thumbnail_url: string | null
  duration_seconds: number
  views: number
  created_at: string
  anime_title: string
  anime_slug: string
  anime_thumbnail_url: string | null
  progress_percent?: number
}

export type SearchSortOption = 'newest' | 'most_viewed' | 'az'

export interface SearchAnimeParams {
  query?: string
  genreSlug?: string
  year?: string
  status?: string
  language?: string
  sort?: SearchSortOption
  page?: number
  pageSize?: number
}

type EpisodeJoinRow = Episode & {
  anime: {
    id: string
    title: string
    slug: string
    thumbnail_url: string | null
    is_published: boolean
  }
}

function mapEpisodeRow(row: EpisodeJoinRow, progressPercent?: number): EpisodeCardData {
  return {
    id: row.id,
    anime_id: row.anime_id,
    season_number: row.season_number,
    episode_number: row.episode_number,
    title: `S${row.season_number}E${row.episode_number}: ${row.title}`,
    thumbnail_url: row.thumbnail_url || row.anime.thumbnail_url,
    duration_seconds: row.duration_seconds,
    views: row.views,
    created_at: row.created_at,
    anime_title: row.anime.title,
    anime_slug: row.anime.slug,
    anime_thumbnail_url: row.anime.thumbnail_url,
    progress_percent: progressPercent,
  }
}

export async function fetchPublishedGenres(): Promise<Genre[]> {
  if (!isSupabaseConfigured) return []
  const { data, error } = await supabase
    .from('genres')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return (data ?? []) as Genre[]
}

export async function fetchHeroAnime(): Promise<AnimeWithStats | null> {
  if (!isSupabaseConfigured) return null
  const { data, error } = await supabase
    .from('anime_with_stats')
    .select('*')
    .eq('is_published', true)
    .order('total_views', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return (data as AnimeWithStats | null) ?? null
}

export async function fetchTrendingAnime(limit = 8): Promise<AnimeWithStats[]> {
  if (!isSupabaseConfigured) return []
  const { data, error } = await supabase
    .from('anime_with_stats')
    .select('*')
    .eq('is_published', true)
    .order('total_views', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return (data ?? []) as AnimeWithStats[]
}

export async function fetchRecentAnime(limit = 8): Promise<AnimeWithStats[]> {
  if (!isSupabaseConfigured) return []
  const { data, error } = await supabase
    .from('anime_with_stats')
    .select('*')
    .eq('is_published', true)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return (data ?? []) as AnimeWithStats[]
}

export async function fetchTrendingEpisodes(limit = 8): Promise<EpisodeCardData[]> {
  if (!isSupabaseConfigured) return []
  const { data, error } = await supabase
    .from('episodes')
    .select('*, anime!inner(id, title, slug, thumbnail_url, is_published)')
    .eq('is_published', true)
    .eq('anime.is_published', true)
    .order('views', { ascending: false })
    .limit(limit)

  if (error) throw error
  return ((data ?? []) as EpisodeJoinRow[]).map((row) => mapEpisodeRow(row))
}

export async function fetchRecentEpisodes(limit = 8): Promise<EpisodeCardData[]> {
  if (!isSupabaseConfigured) return []
  const { data, error } = await supabase
    .from('episodes')
    .select('*, anime!inner(id, title, slug, thumbnail_url, is_published)')
    .eq('is_published', true)
    .eq('anime.is_published', true)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return ((data ?? []) as EpisodeJoinRow[]).map((row) => mapEpisodeRow(row))
}

export async function fetchContinueWatching(userId: string | undefined): Promise<EpisodeCardData[]> {
  if (!isSupabaseConfigured || !userId) return []

  const { data, error } = await supabase
    .from('watch_history')
    .select(
      'position_seconds, completed, watched_at, episodes!inner(*, anime!inner(id, title, slug, thumbnail_url, is_published))',
    )
    .eq('user_id', userId)
    .eq('completed', false)
    .eq('episodes.is_published', true)
    .eq('episodes.anime.is_published', true)
    .order('watched_at', { ascending: false })
    .limit(24)

  if (error) throw error

  const seenAnime = new Set<string>()
  const result: EpisodeCardData[] = []

  for (const row of (data ?? []) as unknown as Array<{
    position_seconds: number
    episodes: EpisodeJoinRow
  }>) {
    if (seenAnime.has(row.episodes.anime_id)) continue
    seenAnime.add(row.episodes.anime_id)
    const duration = row.episodes.duration_seconds || 1
    const pct = Math.min(99, Math.round((row.position_seconds / duration) * 100))
    result.push(mapEpisodeRow(row.episodes, pct))
    if (result.length >= 8) break
  }

  return result
}

export async function fetchRecommendedAnime(userId: string | undefined): Promise<AnimeWithStats[]> {
  if (!isSupabaseConfigured || !userId) return []

  const { data: favs, error: favError } = await supabase
    .from('favorite_genres')
    .select('genre_id')
    .eq('user_id', userId)

  if (favError) throw favError
  const genreIds = (favs ?? []).map((f) => f.genre_id)
  if (genreIds.length === 0) return []

  const { data: links, error: linkError } = await supabase
    .from('anime_genres')
    .select('anime_id')
    .in('genre_id', genreIds)

  if (linkError) throw linkError
  const animeIds = Array.from(new Set((links ?? []).map((l) => l.anime_id)))
  if (animeIds.length === 0) return []

  const { data, error } = await supabase
    .from('anime_with_stats')
    .select('*')
    .eq('is_published', true)
    .in('id', animeIds)
    .order('total_views', { ascending: false })
    .limit(8)

  if (error) throw error
  return (data ?? []) as AnimeWithStats[]
}

export async function fetchGenreDetail(slug: string): Promise<{
  genre: Genre | null
  anime: AnimeWithStats[]
}> {
  if (!isSupabaseConfigured) return { genre: null, anime: [] }

  const { data: genre, error: genreError } = await supabase
    .from('genres')
    .select('*')
    .eq('slug', slug)
    .maybeSingle()

  if (genreError) throw genreError
  if (!genre) return { genre: null, anime: [] }

  const { data: links, error: linkError } = await supabase
    .from('anime_genres')
    .select('anime_id')
    .eq('genre_id', genre.id)

  if (linkError) throw linkError
  const animeIds = (links ?? []).map((l) => l.anime_id)
  if (animeIds.length === 0) return { genre: genre as Genre, anime: [] }

  const { data: animeRows, error: animeError } = await supabase
    .from('anime_with_stats')
    .select('*')
    .eq('is_published', true)
    .in('id', animeIds)
    .order('total_views', { ascending: false })

  if (animeError) throw animeError
  return {
    genre: genre as Genre,
    anime: (animeRows ?? []) as AnimeWithStats[],
  }
}

export async function fetchAnimeDetailBySlug(slug: string): Promise<{
  anime: AnimeWithStats | null
  genres: Genre[]
  episodes: Episode[]
}> {
  if (!isSupabaseConfigured) return { anime: null, genres: [], episodes: [] }

  const { data: anime, error: animeError } = await supabase
    .from('anime_with_stats')
    .select('*')
    .eq('slug', slug)
    .eq('is_published', true)
    .maybeSingle()

  if (animeError) throw animeError
  if (!anime) return { anime: null, genres: [], episodes: [] }

  const [genresRes, episodesRes] = await Promise.all([
    supabase
      .from('anime_genres')
      .select('genres(*)')
      .eq('anime_id', anime.id),
    supabase
      .from('episodes')
      .select('*')
      .eq('anime_id', anime.id)
      .eq('is_published', true)
      .order('season_number', { ascending: true })
      .order('episode_number', { ascending: true }),
  ])

  if (genresRes.error) throw genresRes.error
  if (episodesRes.error) throw episodesRes.error

  const genres = ((genresRes.data ?? []) as unknown as Array<{ genres: Genre | null }>)
    .map((r) => r.genres)
    .filter((g): g is Genre => Boolean(g))

  return {
    anime: anime as AnimeWithStats,
    genres,
    episodes: (episodesRes.data ?? []) as Episode[],
  }
}

export async function fetchSearchSuggestions(rawQuery: string): Promise<
  Array<{ id: string; title: string; slug: string; release_year: number | null }>
> {
  if (!isSupabaseConfigured) return []
  const cleaned = sanitizeSearchInput(rawQuery)
  if (!cleaned) return []

  const { data, error } = await supabase
    .from('anime')
    .select('id, title, slug, release_year')
    .eq('is_published', true)
    .ilike('title', `%${cleaned}%`)
    .order('title', { ascending: true })
    .limit(6)

  if (error) throw error
  return (data ?? []) as Array<{
    id: string
    title: string
    slug: string
    release_year: number | null
  }>
}

export async function fetchSearchFilterOptions(): Promise<{
  years: number[]
  languages: string[]
}> {
  if (!isSupabaseConfigured) return { years: [], languages: [] }
  const { data, error } = await supabase
    .from('anime')
    .select('release_year, language')
    .eq('is_published', true)

  if (error) throw error

  const years = Array.from(
    new Set(
      (data ?? [])
        .map((r) => r.release_year)
        .filter((y): y is number => typeof y === 'number'),
    ),
  ).sort((a, b) => b - a)

  const languages = Array.from(
    new Set(
      (data ?? [])
        .map((r) => r.language)
        .filter((l): l is string => Boolean(l && l.trim())),
    ),
  ).sort()

  return { years, languages }
}

export async function searchAnimeCatalog({
  query = '',
  genreSlug = '',
  year = '',
  status = '',
  language = '',
  sort = 'newest',
  page = 0,
  pageSize = 12,
}: SearchAnimeParams): Promise<{ items: AnimeWithStats[]; hasMore: boolean }> {
  if (!isSupabaseConfigured) return { items: [], hasMore: false }

  let genreAnimeIds: string[] | null = null
  if (genreSlug) {
    const { data: genre } = await supabase
      .from('genres')
      .select('id')
      .eq('slug', genreSlug)
      .maybeSingle()

    if (!genre) return { items: [], hasMore: false }

    const { data: links, error: linkErr } = await supabase
      .from('anime_genres')
      .select('anime_id')
      .eq('genre_id', genre.id)

    if (linkErr) throw linkErr
    genreAnimeIds = (links ?? []).map((l) => l.anime_id)
    if (genreAnimeIds.length === 0) return { items: [], hasMore: false }
  }

  let builder = supabase
    .from('anime_with_stats')
    .select('*')
    .eq('is_published', true)

  const cleanedQuery = sanitizeSearchInput(query)
  if (cleanedQuery) {
    builder = builder.ilike('title', `%${cleanedQuery}%`)
  }
  if (genreAnimeIds) {
    builder = builder.in('id', genreAnimeIds)
  }
  if (year) {
    const parsedYear = Number(year)
    if (Number.isFinite(parsedYear)) {
      builder = builder.eq('release_year', parsedYear)
    }
  }
  if (status === 'ongoing' || status === 'completed') {
    builder = builder.eq('status', status)
  }
  if (language) {
    builder = builder.eq('language', language)
  }

  if (sort === 'most_viewed') {
    builder = builder.order('total_views', { ascending: false })
  } else if (sort === 'az') {
    builder = builder.order('title', { ascending: true })
  } else {
    builder = builder.order('created_at', { ascending: false })
  }

  const from = page * pageSize
  const to = from + pageSize // fetch 1 extra to determine hasMore
  const { data, error } = await builder.range(from, to)
  if (error) throw error

  const rows = (data ?? []) as AnimeWithStats[]
  return {
    items: rows.slice(0, pageSize),
    hasMore: rows.length > pageSize,
  }
}
