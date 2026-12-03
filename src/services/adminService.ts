import { supabase } from '../lib/supabase'
import { slugify } from '../lib/uploadConfig'
import type {
  Anime,
  AnimeStatus,
  Episode,
  EpisodeComment,
  Genre,
  UserRoleType,
} from '../types/database'
import { extractStoragePathFromPublicUrl, removeStorageFiles } from './tusUploadService'
import { isExternalVideoUrl } from './videoService'

export interface RecentUploadItem {
  id: string
  title: string
  season_number: number
  episode_number: number
  is_published: boolean
  views: number
  duration_seconds: number
  created_at: string
  anime_title: string
  anime_slug: string
}

export interface AdminDashboardStats {
  total_anime: number
  total_episodes: number
  total_views: number
  total_users: number
  recent_uploads: RecentUploadItem[]
}

export interface AdminAnimeRow extends Anime {
  genre_ids: string[]
}

export interface AdminEpisodeRow extends Episode {
  anime_title?: string
}

export interface AdminCommentRow extends EpisodeComment {
  episode_title?: string
  anime_title?: string
}

export async function fetchAdminDashboardStats(): Promise<AdminDashboardStats> {
  const { data, error } = await supabase.rpc('get_admin_dashboard_stats')
  if (error) throw error
  return data as AdminDashboardStats
}

export async function fetchAdminAnimeList(): Promise<AdminAnimeRow[]> {
  const { data: animeRows, error: animeError } = await supabase
    .from('anime')
    .select('*')
    .order('created_at', { ascending: false })

  if (animeError) throw animeError

  const { data: genreLinks, error: linksError } = await supabase
    .from('anime_genres')
    .select('anime_id, genre_id')

  if (linksError) throw linksError

  const genresByAnime = new Map<string, string[]>()
  for (const link of genreLinks ?? []) {
    const existing = genresByAnime.get(link.anime_id) ?? []
    existing.push(link.genre_id)
    genresByAnime.set(link.anime_id, existing)
  }

  return ((animeRows ?? []) as Anime[]).map((row) => ({
    ...row,
    genre_ids: genresByAnime.get(row.id) ?? [],
  }))
}

export interface SaveAnimePayload {
  id?: string
  title: string
  slug: string
  description: string
  thumbnail_url: string | null
  banner_url: string | null
  release_year: number | null
  language: string
  status: AnimeStatus
  is_published: boolean
  genre_ids: string[]
}

export async function saveAnime(payload: SaveAnimePayload): Promise<Anime> {
  const { genre_ids, id, ...animeFields } = payload
  const cleanSlug = slugify(animeFields.slug || animeFields.title)

  let savedAnime: Anime
  if (id) {
    const { data, error } = await supabase
      .from('anime')
      .update({ ...animeFields, slug: cleanSlug })
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    savedAnime = data as Anime
  } else {
    const { data, error } = await supabase
      .from('anime')
      .insert({ ...animeFields, slug: cleanSlug })
      .select()
      .single()
    if (error) throw error
    savedAnime = data as Anime
  }

  const { error: delError } = await supabase
    .from('anime_genres')
    .delete()
    .eq('anime_id', savedAnime.id)
  if (delError) throw delError

  if (genre_ids.length > 0) {
    const { error: insError } = await supabase
      .from('anime_genres')
      .insert(genre_ids.map((genre_id) => ({ anime_id: savedAnime.id, genre_id })))
    if (insError) throw insError
  }

  return savedAnime
}

export async function toggleAnimePublish(id: string, isPublished: boolean): Promise<void> {
  const { error } = await supabase
    .from('anime')
    .update({ is_published: isPublished })
    .eq('id', id)
  if (error) throw error
}

export async function deleteAnimeAndFiles(anime: Anime): Promise<void> {
  const { data: episodes, error: epFetchError } = await supabase
    .from('episodes')
    .select('video_path, thumbnail_url')
    .eq('anime_id', anime.id)
  if (epFetchError) throw epFetchError

  const videoPaths = (episodes ?? [])
    .map((e) => e.video_path)
    .filter((p) => p && !isExternalVideoUrl(p))
  const posterPaths = [
    extractStoragePathFromPublicUrl(anime.thumbnail_url, 'posters'),
    extractStoragePathFromPublicUrl(anime.banner_url, 'posters'),
    ...(episodes ?? []).map((e) => extractStoragePathFromPublicUrl(e.thumbnail_url, 'posters')),
  ]

  const { error: delError } = await supabase.from('anime').delete().eq('id', anime.id)
  if (delError) throw delError

  await Promise.all([
    removeStorageFiles('videos', videoPaths),
    removeStorageFiles('posters', posterPaths),
  ])
}

export async function fetchAdminEpisodes(animeId?: string): Promise<AdminEpisodeRow[]> {
  let query = supabase
    .from('episodes')
    .select('*, anime(title)')
    .order('season_number', { ascending: true })
    .order('episode_number', { ascending: true })

  if (animeId) {
    query = query.eq('anime_id', animeId)
  }

  const { data, error } = await query
  if (error) throw error

  return ((data ?? []) as Array<Episode & { anime?: { title?: string } | null }>).map(
    (row) => ({
      ...row,
      anime_title: row.anime?.title,
    }),
  )
}

export interface SaveEpisodePayload {
  id?: string
  anime_id: string
  season_number: number
  episode_number: number
  title: string
  description: string
  video_path: string
  thumbnail_url: string | null
  duration_seconds: number
  max_ads: number
  is_published: boolean
}

export async function saveEpisode(payload: SaveEpisodePayload): Promise<Episode> {
  const { id, ...fields } = payload
  if (id) {
    const { data, error } = await supabase
      .from('episodes')
      .update(fields)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data as Episode
  }

  const { data, error } = await supabase
    .from('episodes')
    .insert(fields)
    .select()
    .single()
  if (error) throw error
  return data as Episode
}

export async function saveMultipleEpisodes(
  rows: Array<Omit<SaveEpisodePayload, 'id'>>,
): Promise<Episode[]> {
  if (rows.length === 0) return []
  const { data, error } = await supabase
    .from('episodes')
    .upsert(rows, { onConflict: 'anime_id,season_number,episode_number' })
    .select()
  if (error) throw error
  return (data ?? []) as Episode[]
}

export async function toggleEpisodePublish(id: string, isPublished: boolean): Promise<void> {
  const { error } = await supabase
    .from('episodes')
    .update({ is_published: isPublished })
    .eq('id', id)
  if (error) throw error
}

export async function deleteEpisodeAndFiles(episode: Episode): Promise<void> {
  const posterPath = extractStoragePathFromPublicUrl(episode.thumbnail_url, 'posters')

  const { error } = await supabase.from('episodes').delete().eq('id', episode.id)
  if (error) throw error

  const videoPaths =
    episode.video_path && !isExternalVideoUrl(episode.video_path)
      ? [episode.video_path]
      : []

  await Promise.all([
    removeStorageFiles('videos', videoPaths),
    removeStorageFiles('posters', [posterPath]),
  ])
}

export async function fetchGenres(): Promise<Genre[]> {
  const { data, error } = await supabase
    .from('genres')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return (data ?? []) as Genre[]
}

export async function createGenre(name: string): Promise<Genre> {
  const cleanName = name.trim()
  const { data, error } = await supabase
    .from('genres')
    .insert({ name: cleanName, slug: slugify(cleanName) })
    .select()
    .single()
  if (error) throw error
  return data as Genre
}

export async function renameGenre(id: string, name: string): Promise<Genre> {
  const cleanName = name.trim()
  const { data, error } = await supabase
    .from('genres')
    .update({ name: cleanName, slug: slugify(cleanName) })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data as Genre
}

export async function deleteGenre(id: string): Promise<void> {
  const { error } = await supabase.from('genres').delete().eq('id', id)
  if (error) throw error
}

export async function fetchAdminComments(): Promise<AdminCommentRow[]> {
  const { data, error } = await supabase
    .from('comments')
    .select('*, episodes(title, anime(title))')
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) throw error

  return ((data ?? []) as Array<
    EpisodeComment & {
      episodes?: { title?: string; anime?: { title?: string } | null } | null
    }
  >).map((row) => ({
    ...row,
    episode_title: row.episodes?.title,
    anime_title: row.episodes?.anime?.title ?? undefined,
  }))
}

export async function deleteAdminComment(id: string): Promise<void> {
  const { error } = await supabase.from('comments').delete().eq('id', id)
  if (error) throw error
}

export interface AdminUserRow {
  user_id: string
  email: string
  display_name: string
  role: UserRoleType
  created_at: string
}

export async function fetchAdminUsers(search = ''): Promise<AdminUserRow[]> {
  const { data, error } = await supabase.rpc('get_admin_users', {
    p_search: search,
  })
  if (error) throw error
  return (data ?? []) as AdminUserRow[]
}

export async function setUserRole(
  targetUserId: string,
  role: UserRoleType,
): Promise<void> {
  const { error } = await supabase.rpc('set_user_role', {
    p_target_user_id: targetUserId,
    p_role: role,
  })
  if (error) throw error
}
