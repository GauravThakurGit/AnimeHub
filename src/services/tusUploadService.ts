import * as tus from 'tus-js-client'
import { supabase } from '../lib/supabase'
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
  MAX_VIDEO_UPLOAD_MB,
} from '../lib/uploadConfig'

export function validateVideoFile(file: File): string | null {
  if (!ALLOWED_VIDEO_MIME_TYPES.includes(file.type as (typeof ALLOWED_VIDEO_MIME_TYPES)[number])) {
    return 'Video must be MP4 or WebM.'
  }
  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    return `Video exceeds the ${MAX_VIDEO_UPLOAD_MB} MB upload limit.`
  }
  return null
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return 'Image must be JPG, PNG, or WebP.'
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'Image exceeds the 5 MB limit.'
  }
  return null
}

export function detectVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl)
      video.remove()
    }

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? Math.round(video.duration) : 0
      cleanup()
      resolve(duration)
    }

    video.onerror = () => {
      cleanup()
      resolve(0)
    }

    video.src = objectUrl
  })
}

export interface TusUploadOptions {
  file: File
  objectPath: string
  onProgress: (percent: number, bytesUploaded: number, bytesTotal: number) => void
  onUploadCreated?: (upload: tus.Upload) => void
}

export async function uploadVideoResumable({
  file,
  objectPath,
  onProgress,
  onUploadCreated,
}: TusUploadOptions): Promise<string> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
  if (sessionError || !sessionData.session) {
    throw new Error('You must be logged in as an admin to upload videos.')
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase environment variables are missing.')
  }

  return new Promise((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint: `${supabaseUrl}/storage/v1/upload/resumable`,
      retryDelays: [0, 2000, 5000, 10000],
      headers: {
        authorization: `Bearer ${sessionData.session.access_token}`,
        apikey: supabaseAnonKey,
        'x-upsert': 'true',
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: {
        bucketName: 'videos',
        objectName: objectPath,
        contentType: file.type,
        cacheControl: '3600',
      },
      chunkSize: 6 * 1024 * 1024,
      onError: (err) => {
        reject(err)
      },
      onProgress: (bytesUploaded, bytesTotal) => {
        const pct = bytesTotal > 0 ? Math.round((bytesUploaded / bytesTotal) * 100) : 0
        onProgress(pct, bytesUploaded, bytesTotal)
      },
      onSuccess: () => {
        resolve(objectPath)
      },
    })

    onUploadCreated?.(upload)

    upload.findPreviousUploads().then((previousUploads) => {
      if (previousUploads.length > 0) {
        upload.resumeFromPreviousUpload(previousUploads[0])
      }
      upload.start()
    }).catch(() => {
      upload.start()
    })
  })
}

export async function uploadPosterImage(
  file: File,
  objectPath: string,
): Promise<{ objectPath: string; publicUrl: string }> {
  const validationError = validateImageFile(file)
  if (validationError) {
    throw new Error(validationError)
  }

  const { error } = await supabase.storage
    .from('posters')
    .upload(objectPath, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })

  if (error) throw error

  const { data } = supabase.storage.from('posters').getPublicUrl(objectPath)
  return { objectPath, publicUrl: data.publicUrl }
}

export function extractStoragePathFromPublicUrl(
  url: string | null | undefined,
  bucket: string,
): string | null {
  if (!url) return null
  const marker = `/storage/v1/object/public/${bucket}/`
  const idx = url.indexOf(marker)
  if (idx === -1) return null
  return decodeURIComponent(url.slice(idx + marker.length))
}

export async function removeStorageFiles(
  bucket: 'videos' | 'posters',
  paths: (string | null | undefined)[],
): Promise<void> {
  const validPaths = paths.filter((p): p is string => Boolean(p && p.trim()))
  if (validPaths.length === 0) return

  const { error } = await supabase.storage.from(bucket).remove(validPaths)
  if (error) {
    // Best-effort storage cleanup
    return
  }
}
