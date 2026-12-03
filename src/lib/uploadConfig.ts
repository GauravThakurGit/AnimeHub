const rawMaxVideoMb = Number(import.meta.env.VITE_MAX_VIDEO_UPLOAD_MB)

export const MAX_VIDEO_UPLOAD_MB =
  Number.isFinite(rawMaxVideoMb) && rawMaxVideoMb > 0 ? rawMaxVideoMb : 50

export const MAX_VIDEO_SIZE_BYTES = MAX_VIDEO_UPLOAD_MB * 1024 * 1024
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB

export const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'] as const
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}
