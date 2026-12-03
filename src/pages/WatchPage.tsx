import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  Download,
  Edit2,
  Film,
  Share2,
  ThumbsUp,
  Trash2,
} from 'lucide-react'
import { useCallback, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AdSlot } from '../components/AdSlot'
import { AnimeCard } from '../components/AnimeCard'
import { IframePlayer } from '../components/IframePlayer'
import { VideoPlayer } from '../components/VideoPlayer'
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  GlassCard,
  Skeleton,
  useToast,
} from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { openSmartlink } from '../lib/adConfig'
import { formatCompactViews, formatUploadAge } from '../lib/formatters'
import {
  fetchSavedEpisodePosition,
  saveWatchProgress,
} from '../services/libraryService'
import {
  getEpisodeSignedUrl,
  resolvePlayableMedia,
  type PlayableMedia,
} from '../services/videoService'
import {
  addEpisodeComment,
  deleteEpisodeComment,
  fetchEpisodeComments,
  fetchEpisodeLikeState,
  fetchWatchEpisodeData,
  fetchWatchlistState,
  recordEpisodeView,
  toggleEpisodeLike,
  toggleWatchlist,
  updateEpisodeComment,
} from '../services/watchService'

export function WatchPage() {
  const { episodeId = '' } = useParams<{ episodeId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { user, profile } = useAuth()

  const [theatreMode, setTheatreMode] = useState(false)
  const [descExpanded, setDescExpanded] = useState(false)
  const [selectedSideSeason, setSelectedSideSeason] = useState<number | null>(null)
  const [refreshedMedia, setRefreshedMedia] = useState<PlayableMedia | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [prevEpisodeId, setPrevEpisodeId] = useState(episodeId)

  if (episodeId !== prevEpisodeId) {
    setPrevEpisodeId(episodeId)
    setRefreshedMedia(null)
    setSelectedSideSeason(null)
  }

  const [commentBody, setCommentBody] = useState('')
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
  const [editingBody, setEditingBody] = useState('')

  const watchQuery = useQuery({
    queryKey: ['watch-episode', episodeId],
    queryFn: () => fetchWatchEpisodeData(episodeId),
    enabled: Boolean(episodeId),
  })

  const episode = watchQuery.data?.episode
  const anime = watchQuery.data?.anime
  const episodes = watchQuery.data?.episodes ?? []
  const nextEpisode = watchQuery.data?.nextEpisode ?? null
  const relatedAnime = watchQuery.data?.relatedAnime ?? []

  useDocumentTitle(
    episode && anime
      ? `${anime.title} S${episode.season_number}E${episode.episode_number}`
      : 'Watch',
  )

  const signedUrlQuery = useQuery({
    queryKey: ['episode-signed-url', episode?.id, episode?.video_path],
    queryFn: () => resolvePlayableMedia(episode!.video_path, 120),
    enabled: Boolean(episode?.video_path),
    staleTime: 90_000,
  })

  const savedPositionQuery = useQuery({
    queryKey: ['saved-episode-position', user?.id, episodeId],
    queryFn: () => fetchSavedEpisodePosition(user?.id, episodeId),
    enabled: Boolean(user?.id && episode?.id),
    staleTime: 0,
  })

  const playableMedia = refreshedMedia ?? signedUrlQuery.data ?? null
  const urlError = signedUrlQuery.isError
    ? (signedUrlQuery.error instanceof Error
        ? signedUrlQuery.error.message
        : 'Unable to load video stream.')
    : null

  const refreshSignedUrl = useCallback(async () => {
    if (!episode?.video_path) return null
    try {
      const nextMedia = await resolvePlayableMedia(episode.video_path, 120)
      setRefreshedMedia(nextMedia)
      return nextMedia.url
    } catch {
      return null
    }
  }, [episode])

  const likeQuery = useQuery({
    queryKey: ['episode-likes', episodeId, user?.id],
    queryFn: () => fetchEpisodeLikeState(episodeId, user?.id),
    enabled: Boolean(episode?.id),
  })

  const watchlistQuery = useQuery({
    queryKey: ['anime-watchlist-state', anime?.id, user?.id],
    queryFn: () => fetchWatchlistState(anime!.id, user?.id),
    enabled: Boolean(anime?.id && user?.id),
  })

  const commentsQuery = useInfiniteQuery({
    queryKey: ['episode-comments', episodeId],
    queryFn: ({ pageParam }) => fetchEpisodeComments(episodeId, pageParam, 15),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.hasMore ? allPages.length : undefined,
    enabled: Boolean(episode?.id),
  })

  const likeMutation = useMutation({
    mutationFn: () =>
      toggleEpisodeLike(episodeId, user!.id, Boolean(likeQuery.data?.liked)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['episode-likes', episodeId] })
    },
    onError: () => showToast('Could not update like.', 'error'),
  })

  const watchlistMutation = useMutation({
    mutationFn: () =>
      toggleWatchlist(anime!.id, user!.id, Boolean(watchlistQuery.data)),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({
        queryKey: ['anime-watchlist-state', anime?.id, user?.id],
      })
      showToast(saved ? 'Added to watchlist.' : 'Removed from watchlist.', 'success')
    },
    onError: () => showToast('Could not update watchlist.', 'error'),
  })

  const addCommentMutation = useMutation({
    mutationFn: (body: string) => addEpisodeComment(episodeId, user!.id, body),
    onSuccess: () => {
      setCommentBody('')
      void queryClient.invalidateQueries({ queryKey: ['episode-comments', episodeId] })
      showToast('Comment posted.', 'success')
    },
    onError: (err) =>
      showToast(err instanceof Error ? err.message : 'Failed to post comment.', 'error'),
  })

  const updateCommentMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) =>
      updateEpisodeComment(id, body),
    onSuccess: () => {
      setEditingCommentId(null)
      setEditingBody('')
      void queryClient.invalidateQueries({ queryKey: ['episode-comments', episodeId] })
      showToast('Comment updated.', 'success')
    },
    onError: () => showToast('Failed to update comment.', 'error'),
  })

  const deleteCommentMutation = useMutation({
    mutationFn: (id: string) => deleteEpisodeComment(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['episode-comments', episodeId] })
      showToast('Comment deleted.', 'success')
    },
    onError: () => showToast('Failed to delete comment.', 'error'),
  })

  function requireLogin(actionLabel: string): boolean {
    if (user) return true
    showToast(`Please log in to ${actionLabel}.`, 'info')
    return false
  }

  async function handleShare() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      showToast('Episode link copied!', 'success')
    } catch {
      showToast('Copy the URL from your browser address bar.', 'info')
    }
  }

  async function handleDownload() {
    if (!episode || !anime) return
    openSmartlink()
    setDownloading(true)
    try {
      const safeName = `${anime.slug}-s${episode.season_number}e${episode.episode_number}.mp4`
      const downloadUrl = await getEpisodeSignedUrl(episode.video_path, 120, safeName)
      const link = document.createElement('a')
      link.href = downloadUrl
      link.download = safeName
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      document.body.appendChild(link)
      link.click()
      link.remove()
      showToast('Download started.', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start download.', 'error')
    } finally {
      setDownloading(false)
    }
  }

  const handleViewThreshold = useCallback(() => {
    if (!episode?.id) return
    void recordEpisodeView(episode.id).then((incremented) => {
      if (incremented) {
        void queryClient.invalidateQueries({ queryKey: ['watch-episode', episode.id] })
        void queryClient.invalidateQueries({ queryKey: ['home-trending-anime'] })
        void queryClient.invalidateQueries({ queryKey: ['home-recent-anime'] })
        void queryClient.invalidateQueries({ queryKey: ['anime-detail'] })
        void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      }
    })
  }, [episode, queryClient])

  function handleAddComment(event: FormEvent) {
    event.preventDefault()
    if (!requireLogin('comment')) return
    const trimmed = commentBody.trim()
    if (!trimmed) return
    addCommentMutation.mutate(trimmed)
  }

  const handleSaveProgress = useCallback(
    (positionSeconds: number, durationSeconds: number) => {
      if (!user || !episode) return
      void saveWatchProgress({
        userId: user.id,
        episodeId: episode.id,
        positionSeconds,
        durationSeconds,
        historyPaused: Boolean(profile?.history_paused),
      }).then(() => {
        void queryClient.invalidateQueries({ queryKey: ['home-continue-watching'] })
        void queryClient.invalidateQueries({ queryKey: ['user-episode-progress'] })
      })
    },
    [episode, profile, queryClient, user],
  )

  if (watchQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="aspect-video w-full rounded-[20px]" />
        <Skeleton className="h-32 w-full" />
      </div>
    )
  }

  if (watchQuery.isError) {
    return <ErrorState onRetry={() => watchQuery.refetch()} />
  }

  if (!episode || !anime) {
    return (
      <EmptyState
        title="Episode not found"
        description="This episode may be a draft or no longer available."
        action={
          <Link to="/">
            <Button variant="secondary" size="sm">
              Back to Home
            </Button>
          </Link>
        }
      />
    )
  }

  const comments = commentsQuery.data?.pages.flatMap((p) => p.items) ?? []
  const displayViews = episode.views
  const autoplayEnabled = profile?.autoplay ?? true

  const playerElement = urlError ? (
    <ErrorState
      title="Stream unavailable"
      description={urlError}
      onRetry={() => void refreshSignedUrl()}
    />
  ) : !playableMedia || (user && savedPositionQuery.isLoading) ? (
    <Skeleton className="aspect-video w-full rounded-[20px]" />
  ) : playableMedia.kind === 'iframe' ? (
    <IframePlayer
      src={playableMedia.url}
      title={`${anime.title} — ${episode.title}`}
      maxAds={episode.max_ads ?? 2}
      hasNextEpisode={Boolean(nextEpisode)}
      theatreMode={theatreMode}
      onToggleTheatre={() => setTheatreMode((prev) => !prev)}
      onNextEpisode={() => nextEpisode && navigate(`/watch/${nextEpisode.id}`)}
      onViewThresholdReached={handleViewThreshold}
      onSaveProgress={user ? handleSaveProgress : undefined}
    />
  ) : (
    <VideoPlayer
      src={playableMedia.url}
      poster={episode.thumbnail_url || anime.thumbnail_url}
      title={`${anime.title} — ${episode.title}`}
      initialPositionSeconds={savedPositionQuery.data ?? 0}
      maxAds={episode.max_ads ?? 2}
      autoplayNext={autoplayEnabled}
      hasNextEpisode={Boolean(nextEpisode)}
      nextEpisodeTitle={
        nextEpisode
          ? `S${nextEpisode.season_number}E${nextEpisode.episode_number}: ${nextEpisode.title}`
          : undefined
      }
      theatreMode={theatreMode}
      onToggleTheatre={() => setTheatreMode((prev) => !prev)}
      onNextEpisode={() => nextEpisode && navigate(`/watch/${nextEpisode.id}`)}
      onRefreshUrl={refreshSignedUrl}
      onViewThresholdReached={handleViewThreshold}
      onSaveProgress={user ? handleSaveProgress : undefined}
    />
  )

  const belowPlayerContent = (
    <div className="space-y-5">
      <GlassCard className="space-y-4">
        <div>
          <Link
            to={`/anime/${anime.slug}`}
            className="text-xs font-bold uppercase tracking-wider text-accent-text hover:underline"
          >
            {anime.title}
          </Link>
          <h1 className="mt-1 text-xl font-extrabold text-ink sm:text-2xl">
            S{episode.season_number}E{episode.episode_number}: {episode.title}
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            {formatCompactViews(displayViews)} • {formatUploadAge(episode.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={likeQuery.data?.liked ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => {
              if (!requireLogin('like episodes')) return
              likeMutation.mutate()
            }}
            leftIcon={<ThumbsUp className="h-4 w-4" aria-hidden="true" />}
          >
            <span>{likeQuery.data?.count ?? 0}</span>
          </Button>

          <Button
            variant={watchlistQuery.data ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => {
              if (!requireLogin('save to watchlist')) return
              watchlistMutation.mutate()
            }}
            leftIcon={
              watchlistQuery.data ? (
                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )
            }
          >
            {watchlistQuery.data ? 'In Watchlist' : 'Watchlist'}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleShare()}
            leftIcon={<Share2 className="h-4 w-4" aria-hidden="true" />}
          >
            Share
          </Button>

          <Button
            variant="secondary"
            size="sm"
            loading={downloading}
            onClick={() => void handleDownload()}
            leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
          >
            Download
          </Button>

          {!user && (
            <Link to="/login" className="ml-auto text-xs font-semibold text-accent-text hover:underline">
              Log in to interact
            </Link>
          )}
        </div>

        {episode.description && (
          <div className="rounded-2xl bg-white/45 p-3.5 text-sm text-ink">
            <p className={descExpanded ? '' : 'line-clamp-2'}>
              {episode.description}
            </p>
            <button
              type="button"
              onClick={() => setDescExpanded((prev) => !prev)}
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-accent-text hover:underline cursor-pointer"
            >
              {descExpanded ? (
                <>
                  Show less <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  Show more <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        )}
      </GlassCard>

      {/* Sponsored Native & Responsive Banner Ads */}
      <AdSlot variant="banner-728x90" />
      <AdSlot variant="banner-300x250" className="md:hidden" />
      <GlassCard padding="sm" className="space-y-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          Sponsored
        </p>
        <AdSlot variant="native" />
      </GlassCard>

      {/* Comments */}
      <GlassCard className="space-y-4">
        <h2 className="text-base font-extrabold text-ink">Comments</h2>

        {user ? (
          <form onSubmit={handleAddComment} className="space-y-2.5">
            <textarea
              rows={3}
              maxLength={1000}
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Add a comment (max 1000 characters)..."
              className="w-full rounded-[16px] glass-surface p-3 text-sm text-ink placeholder:text-ink-muted/75"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-ink-muted">
                {commentBody.length}/1000
              </span>
              <Button
                type="submit"
                size="sm"
                loading={addCommentMutation.isPending}
                disabled={!commentBody.trim()}
              >
                Post Comment
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between rounded-2xl bg-white/45 px-4 py-3 text-sm">
            <span className="text-ink-muted">Log in to join the discussion.</span>
            <Link to="/login">
              <Button size="sm">Log in</Button>
            </Link>
          </div>
        )}

        {commentsQuery.isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : comments.length === 0 ? (
          <p className="text-sm text-ink-muted">
            No comments yet. Be the first to share your thoughts!
          </p>
        ) : (
          <div className="divide-y divide-ink/10">
            {comments.map((c) => {
              const isOwner = user?.id === c.user_id
              const isEditing = editingCommentId === c.id

              return (
                <div key={c.id} className="py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={c.avatar_url} name={c.display_name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {c.display_name}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {formatUploadAge(c.created_at)}
                        </p>
                      </div>
                    </div>

                    {isOwner && !isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommentId(c.id)
                            setEditingBody(c.body)
                          }}
                          aria-label="Edit comment"
                          className="rounded-lg p-1.5 text-ink-muted hover:bg-ink/8 hover:text-ink cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCommentMutation.mutate(c.id)}
                          aria-label="Delete comment"
                          className="rounded-lg p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-2 pl-10">
                      <textarea
                        rows={2}
                        maxLength={1000}
                        value={editingBody}
                        onChange={(e) => setEditingBody(e.target.value)}
                        className="w-full rounded-[14px] glass-surface p-2.5 text-sm text-ink"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          loading={updateCommentMutation.isPending}
                          onClick={() =>
                            editingBody.trim() &&
                            updateCommentMutation.mutate({
                              id: c.id,
                              body: editingBody,
                            })
                          }
                        >
                          Save
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingCommentId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="pl-10 text-sm text-ink whitespace-pre-wrap break-words">
                      {c.body}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {commentsQuery.hasNextPage && (
          <div className="flex justify-center pt-2">
            <Button
              variant="secondary"
              size="sm"
              loading={commentsQuery.isFetchingNextPage}
              onClick={() => void commentsQuery.fetchNextPage()}
            >
              Load more comments
            </Button>
          </div>
        )}
      </GlassCard>
    </div>
  )

  const sideSeasons = Array.from(
    new Set(episodes.map((ep) => ep.season_number)),
  ).sort((a, b) => a - b)
  const activeSideSeason =
    selectedSideSeason && sideSeasons.includes(selectedSideSeason)
      ? selectedSideSeason
      : episode.season_number
  const sideEpisodes = episodes.filter(
    (ep) => ep.season_number === activeSideSeason,
  )

  const sidePanelContent = (
    <aside className="space-y-5">
      <GlassCard padding="sm" className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-extrabold text-ink">Episodes</h2>
          {sideSeasons.length > 1 ? (
            <select
              aria-label="Filter episodes by season"
              value={activeSideSeason}
              onChange={(e) => setSelectedSideSeason(Number(e.target.value))}
              className="rounded-xl glass-surface px-2.5 py-1 text-xs font-semibold text-ink cursor-pointer"
            >
              {sideSeasons.map((s) => (
                <option key={s} value={s}>
                  Season {s}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-ink-muted">
              Season {activeSideSeason} • {sideEpisodes.length} ep{sideEpisodes.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
          {sideEpisodes.map((ep) => {
            const isCurrent = ep.id === episode.id
            return (
              <Link
                key={ep.id}
                to={`/watch/${ep.id}`}
                className={`flex items-center gap-2.5 rounded-2xl p-2 glass-motion ${
                  isCurrent
                    ? 'bg-accent/25 border border-accent/40'
                    : 'hover:bg-white/60'
                }`}
              >
                {ep.thumbnail_url || anime.thumbnail_url ? (
                  <img
                    src={ep.thumbnail_url || anime.thumbnail_url || ''}
                    alt={ep.title}
                    loading="lazy"
                    className="aspect-video h-12 rounded-lg object-cover shrink-0 bg-ink/10"
                  />
                ) : (
                  <div className="flex aspect-video h-12 items-center justify-center rounded-lg bg-ink/10 text-ink-muted shrink-0">
                    <Film className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-ink">
                    S{ep.season_number}E{ep.episode_number}: {ep.title}
                  </p>
                </div>
              </Link>
            )
          })}
        </div>
      </GlassCard>

      <AdSlot variant="banner-300x250" />

      {relatedAnime.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-extrabold text-ink px-1">Related Anime</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {relatedAnime.map((rel) => (
              <AnimeCard key={rel.id} anime={rel} />
            ))}
          </div>
        </div>
      )}
    </aside>
  )

  return (
    <div className="space-y-6">
      {theatreMode ? (
        <>
          <div className="w-full">{playerElement}</div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
            <div className="min-w-0">{belowPlayerContent}</div>
            <div className="min-w-0">{sidePanelContent}</div>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-5">
            {playerElement}
            {belowPlayerContent}
          </div>
          <div className="min-w-0">{sidePanelContent}</div>
        </div>
      )}
    </div>
  )
}
