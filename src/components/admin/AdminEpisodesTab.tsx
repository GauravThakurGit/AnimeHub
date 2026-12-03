import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Edit2,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Link2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import type * as tus from 'tus-js-client'
import { formatDuration, MAX_VIDEO_UPLOAD_MB } from '../../lib/uploadConfig'
import {
  deleteEpisodeAndFiles,
  fetchAdminAnimeList,
  fetchAdminEpisodes,
  saveEpisode,
  toggleEpisodePublish,
  type AdminEpisodeRow,
} from '../../services/adminService'
import {
  detectVideoDuration,
  extractStoragePathFromPublicUrl,
  removeStorageFiles,
  uploadPosterImage,
  uploadVideoResumable,
  validateImageFile,
  validateVideoFile,
} from '../../services/tusUploadService'
import {
  isExternalVideoUrl,
  resolveArchiveOrgVideo,
  resolvePlayableMedia,
  type PlayableMedia,
} from '../../services/videoService'
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  GlassCard,
  Input,
  Modal,
  Select,
  Skeleton,
  useToast,
} from '../ui'

export function AdminEpisodesTab() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [filterAnimeId, setFilterAnimeId] = useState('')
  const [filterSeason, setFilterSeason] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingEpisode, setEditingEpisode] = useState<AdminEpisodeRow | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminEpisodeRow | null>(null)
  const [previewEpisode, setPreviewEpisode] = useState<AdminEpisodeRow | null>(null)
  const [previewMedia, setPreviewMedia] = useState<PlayableMedia | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  // Form & upload state
  const [animeId, setAnimeId] = useState('')
  const [seasonNumber, setSeasonNumber] = useState('1')
  const [episodeNumber, setEpisodeNumber] = useState('1')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [durationSeconds, setDurationSeconds] = useState(0)
  const [maxAds, setMaxAds] = useState('2')
  const [isPublished, setIsPublished] = useState(false) // Save as draft by default

  const [videoSourceMode, setVideoSourceMode] = useState<'link' | 'upload'>('link')
  const [videoUrl, setVideoUrl] = useState('')
  const [resolvingLink, setResolvingLink] = useState(false)
  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [thumbFile, setThumbFile] = useState<File | null>(null)
  const [videoDragging, setVideoDragging] = useState(false)

  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const activeUploadRef = useRef<tus.Upload | null>(null)
  const cancelledRef = useRef(false)

  const { data: animeList = [] } = useQuery({
    queryKey: ['admin-anime'],
    queryFn: fetchAdminAnimeList,
  })

  const {
    data: episodes = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-episodes', filterAnimeId],
    queryFn: () => fetchAdminEpisodes(filterAnimeId || undefined),
  })

  // Warn before leaving while upload is in progress
  useEffect(() => {
    if (!uploading) return
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [uploading])

  const publishMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: boolean }) =>
      toggleEpisodePublish(id, next),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-episodes'] })
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      showToast('Episode visibility updated.', 'success')
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (episode: AdminEpisodeRow) => deleteEpisodeAndFiles(episode),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-episodes'] })
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      showToast('Episode and storage files deleted.', 'success')
      setDeleteTarget(null)
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error')
    },
  })

  async function handleSelectVideo(file: File | null) {
    if (!file) return
    const err = validateVideoFile(file)
    if (err) {
      showToast(err, 'error')
      return
    }
    setVideoFile(file)
    setUploadError(null)
    const detected = await detectVideoDuration(file)
    if (detected > 0) {
      setDurationSeconds(detected)
    }
  }

  function handleVideoDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setVideoDragging(false)
    const dropped = event.dataTransfer.files?.[0] ?? null
    void handleSelectVideo(dropped)
  }

  function openCreateModal() {
    setEditingEpisode(null)
    setAnimeId(filterAnimeId || animeList[0]?.id || '')
    setSeasonNumber(filterSeason || '1')
    setEpisodeNumber('1')
    setTitle('')
    setDescription('')
    setDurationSeconds(0)
    setMaxAds('2')
    setIsPublished(false)
    setVideoSourceMode('link')
    setVideoUrl('')
    setVideoFile(null)
    setThumbFile(null)
    setUploadProgress(0)
    setUploadError(null)
    setModalOpen(true)
  }

  function openEditModal(ep: AdminEpisodeRow) {
    setEditingEpisode(ep)
    setAnimeId(ep.anime_id)
    setSeasonNumber(String(ep.season_number))
    setEpisodeNumber(String(ep.episode_number))
    setTitle(ep.title)
    setDescription(ep.description)
    setDurationSeconds(ep.duration_seconds)
    setMaxAds(String(ep.max_ads ?? 2))
    setIsPublished(ep.is_published)
    const isExt = isExternalVideoUrl(ep.video_path)
    setVideoSourceMode(isExt ? 'link' : 'upload')
    setVideoUrl(isExt ? ep.video_path : '')
    setVideoFile(null)
    setThumbFile(null)
    setUploadProgress(0)
    setUploadError(null)
    setModalOpen(true)
  }

  function handleCancelUpload() {
    cancelledRef.current = true
    if (activeUploadRef.current) {
      void activeUploadRef.current.abort()
    }
    setUploading(false)
    setUploadError('Upload cancelled. You can retry when ready.')
  }

  async function handleDetectLinkDuration() {
    const trimmed = videoUrl.trim()
    if (!isExternalVideoUrl(trimmed)) {
      showToast('Enter a valid http:// or https:// video link.', 'error')
      return
    }
    setResolvingLink(true)
    try {
      if (/archive\.org\/details\//i.test(trimmed)) {
        const resolved = await resolveArchiveOrgVideo(trimmed)
        if (resolved.durationSeconds > 0) {
          setDurationSeconds(resolved.durationSeconds)
        }
        showToast('Archive.org video verified!', 'success')
      } else {
        showToast('Direct video URL looks valid.', 'success')
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not verify link.', 'error')
    } finally {
      setResolvingLink(false)
    }
  }

  async function runSaveAndUpload() {
    if (!animeId) {
      showToast('Select an anime series.', 'error')
      return
    }
    if (!title.trim()) {
      showToast('Episode title is required.', 'error')
      return
    }
    if (videoSourceMode === 'link') {
      if (!isExternalVideoUrl(videoUrl)) {
        showToast('Please enter a valid https:// video link (e.g. Archive.org).', 'error')
        return
      }
    } else if (!editingEpisode && !videoFile) {
      showToast('Please select a video file (MP4 or WebM).', 'error')
      return
    }
    if (thumbFile) {
      const thumbErr = validateImageFile(thumbFile)
      if (thumbErr) {
        showToast(thumbErr, 'error')
        return
      }
    }

    cancelledRef.current = false
    setUploading(true)
    setUploadError(null)
    setUploadProgress(0)

    let uploadedVideoPath: string | null = null
    let uploadedThumbPath: string | null = null

    try {
      let finalVideoPath = editingEpisode?.video_path ?? ''
      let finalThumbnailUrl = editingEpisode?.thumbnail_url ?? null
      let detectedDuration = durationSeconds

      if (videoSourceMode === 'link') {
        const trimmedUrl = videoUrl.trim()
        finalVideoPath = trimmedUrl
        if (detectedDuration === 0 && /archive\.org\/details\//i.test(trimmedUrl)) {
          try {
            const resolved = await resolveArchiveOrgVideo(trimmedUrl)
            if (resolved.durationSeconds > 0) {
              detectedDuration = resolved.durationSeconds
            }
          } catch {
            // Save link even if metadata duration check fails
          }
        }
      } else if (videoFile) {
        const ext = videoFile.name.split('.').pop() || 'mp4'
        const targetPath = `${animeId}/s${seasonNumber}-e${episodeNumber}-${Date.now()}.${ext}`
        uploadedVideoPath = await uploadVideoResumable({
          file: videoFile,
          objectPath: targetPath,
          onProgress: (pct) => setUploadProgress(pct),
          onUploadCreated: (upload) => {
            activeUploadRef.current = upload
          },
        })
        finalVideoPath = uploadedVideoPath
      }

      if (thumbFile) {
        const ext = thumbFile.name.split('.').pop() || 'jpg'
        const uploaded = await uploadPosterImage(
          thumbFile,
          `episodes/${animeId}/s${seasonNumber}-e${episodeNumber}-${Date.now()}.${ext}`,
        )
        uploadedThumbPath = uploaded.objectPath
        finalThumbnailUrl = uploaded.publicUrl
      }

      await saveEpisode({
        id: editingEpisode?.id,
        anime_id: animeId,
        season_number: Math.max(1, Number(seasonNumber) || 1),
        episode_number: Math.max(1, Number(episodeNumber) || 1),
        title: title.trim(),
        description: description.trim(),
        video_path: finalVideoPath,
        thumbnail_url: finalThumbnailUrl,
        duration_seconds: Math.max(0, detectedDuration),
        max_ads: Math.min(10, Math.max(0, Number(maxAds) || 0)),
        is_published: isPublished,
      })

      // Clean up replaced old storage files on edit
      if (
        editingEpisode?.video_path &&
        !isExternalVideoUrl(editingEpisode.video_path) &&
        finalVideoPath !== editingEpisode.video_path
      ) {
        await removeStorageFiles('videos', [editingEpisode.video_path])
      }
      if (uploadedThumbPath && editingEpisode?.thumbnail_url) {
        await removeStorageFiles('posters', [
          extractStoragePathFromPublicUrl(editingEpisode.thumbnail_url, 'posters'),
        ])
      }

      queryClient.invalidateQueries({ queryKey: ['admin-episodes'] })
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      showToast(editingEpisode ? 'Episode updated.' : 'Episode uploaded.', 'success')
      setModalOpen(false)
    } catch (err) {
      if (!cancelledRef.current) {
        // Remove orphan files if saving the database row failed
        await Promise.all([
          removeStorageFiles('videos', [uploadedVideoPath]),
          removeStorageFiles('posters', [uploadedThumbPath]),
        ])
        const msg = err instanceof Error ? err.message : 'Upload or save failed.'
        setUploadError(msg)
        showToast(msg, 'error')
      }
    } finally {
      activeUploadRef.current = null
      setUploading(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void runSaveAndUpload()
  }

  async function openPreview(ep: AdminEpisodeRow) {
    setPreviewEpisode(ep)
    setPreviewMedia(null)
    setPreviewLoading(true)
    try {
      const media = await resolvePlayableMedia(ep.video_path, 120)
      setPreviewMedia(media)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load video.', 'error')
      setPreviewEpisode(null)
    } finally {
      setPreviewLoading(false)
    }
  }

  const availableSeasons = Array.from(
    new Set(episodes.map((ep) => ep.season_number)),
  ).sort((a, b) => a - b)

  const filteredEpisodes = episodes.filter((ep) =>
    filterSeason ? String(ep.season_number) === filterSeason : true,
  )

  if (isLoading) {
    return (
      <GlassCard className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-16 w-full" />
      </GlassCard>
    )
  }

  if (isError) {
    return <ErrorState onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end flex-1">
          <div className="w-full sm:max-w-xs">
            <Select
              label="Filter by anime"
              value={filterAnimeId}
              onChange={(e) => setFilterAnimeId(e.target.value)}
              placeholder="All anime"
              options={animeList.map((a) => ({ value: a.id, label: a.title }))}
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              label="Season"
              value={filterSeason}
              onChange={(e) => setFilterSeason(e.target.value)}
              placeholder="All seasons"
              options={availableSeasons.map((s) => ({
                value: String(s),
                label: `Season ${s}`,
              }))}
            />
          </div>
        </div>

        <Button
          onClick={openCreateModal}
          disabled={animeList.length === 0}
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
        >
          Upload Episode
        </Button>
      </div>

      {filteredEpisodes.length === 0 ? (
        <EmptyState
          title="No episodes yet"
          description={
            animeList.length === 0
              ? 'Create an anime series first, then upload episodes.'
              : 'Upload an episode to get started.'
          }
        />
      ) : (
        <GlassCard padding="none" className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink/10 text-xs uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-3">Episode</th>
                <th className="px-4 py-3 hidden sm:table-cell">Duration</th>
                <th className="px-4 py-3 hidden md:table-cell">Views</th>
                <th className="px-4 py-3">Visibility</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {filteredEpisodes.map((ep) => (
                <tr key={ep.id} className="hover:bg-white/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {ep.thumbnail_url ? (
                        <img
                          src={ep.thumbnail_url}
                          alt={ep.title}
                          className="aspect-video h-11 rounded-lg object-cover shrink-0 bg-ink/10"
                        />
                      ) : (
                        <div className="flex aspect-video h-11 items-center justify-center rounded-lg bg-ink/10 text-ink-muted shrink-0">
                          <Film className="h-4 w-4" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-ink truncate max-w-[180px] sm:max-w-xs">
                          S{ep.season_number}E{ep.episode_number}: {ep.title}
                        </p>
                        <p className="text-xs text-ink-muted truncate">
                          {ep.anime_title ?? 'Anime'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell text-ink-muted">
                    {formatDuration(ep.duration_seconds)} • {ep.max_ads ?? 2} ads
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell text-ink-muted">
                    {ep.views.toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        publishMutation.mutate({ id: ep.id, next: !ep.is_published })
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        ep.is_published
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-ink/10 text-ink-muted'
                      }`}
                    >
                      {ep.is_published ? (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Published
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Draft
                        </>
                      )}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void openPreview(ep)}
                        aria-label={`Preview ${ep.title}`}
                        title="Preview via signed URL"
                      >
                        <Play className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditModal(ep)}
                        aria-label={`Edit ${ep.title}`}
                      >
                        <Edit2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(ep)}
                        aria-label={`Delete ${ep.title}`}
                        className="text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}

      {/* Upload / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !uploading && setModalOpen(false)}
        title={editingEpisode ? 'Edit Episode' : 'Upload Episode'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <Select
            label="Anime"
            value={animeId}
            onChange={(e) => setAnimeId(e.target.value)}
            options={animeList.map((a) => ({ value: a.id, label: a.title }))}
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Season number"
              type="number"
              min={1}
              value={seasonNumber}
              onChange={(e) => setSeasonNumber(e.target.value)}
              required
            />
            <Input
              label="Episode number"
              type="number"
              min={1}
              value={episodeNumber}
              onChange={(e) => setEpisodeNumber(e.target.value)}
              required
            />
            <Input
              label="Duration (seconds)"
              type="number"
              min={0}
              value={String(durationSeconds)}
              onChange={(e) => setDurationSeconds(Number(e.target.value) || 0)}
              hint="Auto-detected"
            />
            <Input
              label="Max mid-roll ads"
              type="number"
              min={0}
              max={10}
              value={maxAds}
              onChange={(e) => setMaxAds(e.target.value)}
              hint="0 = no ads, max 10"
            />
          </div>

          <Input
            label="Episode title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div>
            <label className="block text-sm font-medium text-ink mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-[16px] glass-surface p-3 text-sm text-ink"
            />
          </div>

          {/* Video Source Mode Toggle */}
          <div className="space-y-3">
            <div className="flex gap-2">
              <Chip
                active={videoSourceMode === 'link'}
                icon={<Link2 className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => setVideoSourceMode('link')}
              >
                Video / Embed Link (Ravok, Archive, URL)
              </Chip>
              <Chip
                active={videoSourceMode === 'upload'}
                icon={<UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => setVideoSourceMode('upload')}
              >
                Upload Video File
              </Chip>
            </div>

            {videoSourceMode === 'link' ? (
              <div className="space-y-2 rounded-[18px] glass-surface p-4">
                <Input
                  label="Embed / Video URL (Ravok, Archive.org, or Direct MP4)"
                  type="url"
                  placeholder="https://ravok.buzz/video/... or https://archive.org/details/..."
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  leftIcon={<Link2 className="h-4 w-4" aria-hidden="true" />}
                  hint="Supports ravok.buzz/video/... embed links, archive.org/details/... links, or direct .mp4 / .webm URLs."
                />
                <Button
                  variant="secondary"
                  size="sm"
                  loading={resolvingLink}
                  onClick={() => void handleDetectLinkDuration()}
                >
                  Verify Link &amp; Detect Duration
                </Button>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setVideoDragging(true)
                }}
                onDragLeave={() => setVideoDragging(false)}
                onDrop={handleVideoDrop}
                className={`rounded-[18px] border-2 border-dashed p-5 text-center glass-motion ${
                  videoDragging
                    ? 'border-accent-text bg-accent/10'
                    : 'border-ink/20 bg-white/40'
                }`}
              >
                <UploadCloud className="mx-auto h-7 w-7 text-accent-text" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  {videoFile
                    ? `${videoFile.name} (${(videoFile.size / (1024 * 1024)).toFixed(1)} MB)`
                    : editingEpisode
                      ? 'Drop a new video to replace (optional)'
                      : `Drag & drop MP4 or WebM (max ${MAX_VIDEO_UPLOAD_MB} MB)`}
                </p>
                <label className="mt-2 inline-block cursor-pointer rounded-xl bg-accent/20 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-accent/30">
                  Choose video file
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    className="sr-only"
                    onChange={(e) => void handleSelectVideo(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Thumbnail */}
          <div>
            <label className="flex items-center gap-1.5 text-sm font-medium text-ink mb-1">
              <ImageIcon className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              Thumbnail (JPG/PNG/WebP, max 5 MB)
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setThumbFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-ink-muted file:mr-3 file:rounded-xl file:border-0 file:bg-accent/20 file:px-3 file:py-1.5 file:font-semibold file:text-ink"
            />
          </div>

          {/* Progress Bar */}
          {(uploading || uploadProgress > 0) && (
            <div className="space-y-2 rounded-2xl glass-surface p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-ink">
                <span>Resumable upload progress</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink/10">
                <div
                  className="h-full bg-accent glass-motion"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              {uploading && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCancelUpload}
                  leftIcon={<X className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Cancel upload
                </Button>
              )}
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-2xl border border-red-300 bg-red-50/90 px-3.5 py-2.5 text-xs text-red-900"
            >
              <span>{uploadError}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void runSaveAndUpload()}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Retry
              </Button>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4 accent-[#E8895A]"
            />
            Publish immediately (unchecked saves as draft)
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={uploading}
            >
              Close
            </Button>
            <Button type="submit" loading={uploading}>
              {editingEpisode ? 'Save Episode' : 'Upload & Save'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Signed URL / Embed Video Preview Modal */}
      <Modal
        open={Boolean(previewEpisode)}
        onClose={() => {
          setPreviewEpisode(null)
          setPreviewMedia(null)
        }}
        title={
          previewEpisode
            ? `Preview: S${previewEpisode.season_number}E${previewEpisode.episode_number} — ${previewEpisode.title}`
            : 'Preview'
        }
        size="lg"
      >
        {previewLoading ? (
          <Skeleton className="aspect-video w-full" />
        ) : previewMedia?.kind === 'iframe' ? (
          <iframe
            src={previewMedia.url}
            title={previewEpisode?.title ?? 'Preview'}
            allowFullScreen
            allow="autoplay; fullscreen; picture-in-picture"
            className="aspect-video w-full rounded-2xl border-0 bg-black"
          />
        ) : previewMedia?.url ? (
          <video
            src={previewMedia.url}
            controls
            autoPlay
            playsInline
            className="aspect-video w-full rounded-2xl bg-black"
          />
        ) : null}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleteMutation.isPending && setDeleteTarget(null)}
        title="Delete Episode?"
        description="This deletes the episode record and removes its video and thumbnail files from storage."
        size="sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            variant="secondary"
            onClick={() => setDeleteTarget(null)}
            disabled={deleteMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleteMutation.isPending}
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
          >
            Delete Episode
          </Button>
        </div>
      </Modal>
    </div>
  )
}
