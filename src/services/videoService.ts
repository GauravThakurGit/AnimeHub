import { isSupabaseConfigured, supabase } from '../lib/supabase'

const DEFAULT_SIGNED_URL_TTL_SECONDS = 120

export function isExternalVideoUrl(videoPath: string): boolean {
  return /^https?:\/\//i.test(videoPath.trim())
}

export function isDirectVideoFileUrl(url: string): boolean {
  const clean = url.trim().split(/[?#]/)[0]
  return /\.(mp4|webm|m4v|ogv)$/i.test(clean)
}

function parseArchiveDetailsIdentifier(url: string): string | null {
  const match = url.trim().match(/^https?:\/\/(?:www\.)?archive\.org\/details\/([^/?#]+)/i)
  return match ? decodeURIComponent(match[1]) : null
}

function parseArchiveLengthSeconds(rawLength: unknown): number {
  if (typeof rawLength === 'number' && Number.isFinite(rawLength)) {
    return Math.round(rawLength)
  }
  if (typeof rawLength !== 'string') return 0
  const trimmed = rawLength.trim()
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return Math.round(Number(trimmed))
  }
  const parts = trimmed.split(':').map(Number)
  if (parts.some((n) => !Number.isFinite(n))) return 0
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1])
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2])
  return 0
}

export async function resolveArchiveOrgVideo(detailsUrl: string): Promise<{
  streamUrl: string
  durationSeconds: number
}> {
  const identifier = parseArchiveDetailsIdentifier(detailsUrl)
  if (!identifier) {
    throw new Error('Invalid Archive.org link.')
  }

  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`)
  if (!res.ok) {
    throw new Error('Could not fetch video metadata from Archive.org.')
  }

  const data = (await res.json()) as {
    files?: Array<{ name?: string; format?: string; length?: string | number }>
  }

  const files = data.files ?? []
  const videoFile =
    files.find((f) => f.name && /\.mp4$/i.test(f.name) && f.format !== 'Archive BitTorrent') ??
    files.find((f) => f.name && /\.(webm|m4v|ogv)$/i.test(f.name))

  if (!videoFile?.name) {
    throw new Error('No playable MP4 or WebM file found in this Archive.org item.')
  }

  const encodedPath = videoFile.name
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')

  return {
    streamUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`,
    durationSeconds: parseArchiveLengthSeconds(videoFile.length),
  }
}

export interface PlayableMedia {
  kind: 'video' | 'iframe'
  url: string
}

export async function resolvePlayableMedia(
  videoPath: string,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
  downloadFileName?: string,
): Promise<PlayableMedia> {
  const trimmed = videoPath.trim()
  if (!trimmed) {
    throw new Error('Episode video path is missing.')
  }

  if (isExternalVideoUrl(trimmed)) {
    if (parseArchiveDetailsIdentifier(trimmed)) {
      const resolved = await resolveArchiveOrgVideo(trimmed)
      return { kind: 'video', url: resolved.streamUrl }
    }
    if (isDirectVideoFileUrl(trimmed)) {
      return { kind: 'video', url: trimmed }
    }
    return { kind: 'iframe', url: trimmed }
  }

  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.')
  }

  const { data, error } = await supabase.storage
    .from('videos')
    .createSignedUrl(
      trimmed,
      expiresInSeconds,
      downloadFileName ? { download: downloadFileName } : undefined,
    )

  if (error || !data?.signedUrl) {
    throw error ?? new Error('Unable to create signed video URL.')
  }

  return { kind: 'video', url: data.signedUrl }
}

export async function getEpisodeSignedUrl(
  videoPath: string,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
  downloadFileName?: string,
): Promise<string> {
  const media = await resolvePlayableMedia(videoPath, expiresInSeconds, downloadFileName)
  return media.url
}
