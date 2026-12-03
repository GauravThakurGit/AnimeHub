import { supabase } from '../lib/supabase'
import { ALLOWED_IMAGE_MIME_TYPES } from '../lib/uploadConfig'
import type { AccentColor } from '../types/database'
import { extractStoragePathFromPublicUrl } from './tusUploadService'

export const MAX_PROFILE_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB

export function validateProfileImage(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return 'Only JPG, PNG, and WebP images are allowed.'
  }
  if (file.size > MAX_PROFILE_IMAGE_BYTES) {
    return 'Image size must be 2 MB or smaller.'
  }
  return null
}

export async function uploadUserImage({
  bucket,
  userId,
  blob,
  extension,
  contentType,
}: {
  bucket: 'avatars' | 'banners'
  userId: string
  blob: Blob
  extension: string
  contentType: string
}): Promise<string> {
  if (blob.size > MAX_PROFILE_IMAGE_BYTES) {
    throw new Error('Processed image exceeds the 2 MB limit.')
  }

  const path = `${userId}/${bucket === 'avatars' ? 'avatar' : 'banner'}-${Date.now()}.${extension}`
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    upsert: true,
    contentType,
    cacheControl: '3600',
  })
  if (error) throw error

  const { data } = supabase.storage.from(bucket).getPublicUrl(path)
  return data.publicUrl
}

export async function removeOldProfileImage(
  bucket: 'avatars' | 'banners',
  oldUrl: string | null | undefined,
): Promise<void> {
  const path = extractStoragePathFromPublicUrl(oldUrl, bucket)
  if (!path) return
  const { error } = await supabase.storage.from(bucket).remove([path])
  if (error) {
    // Best-effort cleanup of replaced profile image
    return
  }
}

export async function fetchFavoriteGenreIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('favorite_genres')
    .select('genre_id')
    .eq('user_id', userId)
  if (error) throw error
  return (data ?? []).map((r) => r.genre_id)
}

export async function saveProfileSettings({
  userId,
  displayName,
  bio,
  accentColor,
  autoplay,
  avatarUrl,
  bannerUrl,
  favoriteGenreIds,
}: {
  userId: string
  displayName: string
  bio: string
  accentColor: AccentColor
  autoplay: boolean
  avatarUrl: string | null
  bannerUrl: string | null
  favoriteGenreIds: string[]
}): Promise<void> {
  const cleanName = displayName.trim()
  if (!cleanName || cleanName.length > 40) {
    throw new Error('Display name is required and must be 40 characters or less.')
  }
  if (bio.length > 160) {
    throw new Error('Bio must be 160 characters or less.')
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .update({
      display_name: cleanName,
      bio,
      accent_color: accentColor,
      autoplay,
      avatar_url: avatarUrl,
      banner_url: bannerUrl,
    })
    .eq('id', userId)

  if (profileError) throw profileError

  const { error: delFavError } = await supabase
    .from('favorite_genres')
    .delete()
    .eq('user_id', userId)
  if (delFavError) throw delFavError

  if (favoriteGenreIds.length > 0) {
    const { error: insFavError } = await supabase
      .from('favorite_genres')
      .insert(favoriteGenreIds.map((genre_id) => ({ user_id: userId, genre_id })))
    if (insFavError) throw insFavError
  }
}

export async function deleteOwnAccount(): Promise<void> {
  const { data, error } = await supabase.functions.invoke('delete-account')
  if (error) {
    throw new Error(error.message || 'Account deletion failed.')
  }
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error))
  }
}
