import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Film,
  History as HistoryIcon,
  PauseCircle,
  PlayCircle,
  Search,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Button,
  EmptyState,
  ErrorState,
  GlassCard,
  Input,
  Modal,
  Skeleton,
  useToast,
} from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatDuration } from '../lib/uploadConfig'
import {
  clearAllWatchHistory,
  fetchWatchHistoryPage,
  removeWatchHistoryItem,
  setHistoryPaused,
  type HistoryEntry,
} from '../services/libraryService'

type HistoryGroupLabel = 'Today' | 'Yesterday' | 'This Week' | 'Older'

function getLocalGroupLabel(isoDate: string): HistoryGroupLabel {
  const target = new Date(isoDate)
  const now = new Date()

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfYesterday = new Date(startOfToday)
  startOfYesterday.setDate(startOfToday.getDate() - 1)
  const startOfWeek = new Date(startOfToday)
  startOfWeek.setDate(startOfToday.getDate() - 6)

  if (target >= startOfToday) return 'Today'
  if (target >= startOfYesterday) return 'Yesterday'
  if (target >= startOfWeek) return 'This Week'
  return 'Older'
}

const GROUP_ORDER: HistoryGroupLabel[] = ['Today', 'Yesterday', 'This Week', 'Older']

export function HistoryPage() {
  useDocumentTitle('Watch History')
  const { user, profile, refreshProfile } = useAuth()
  const { showToast } = useToast()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [clearModalOpen, setClearModalOpen] = useState(false)

  const historyPaused = Boolean(profile?.history_paused)

  const historyQuery = useInfiniteQuery({
    queryKey: ['watch-history', user?.id],
    queryFn: ({ pageParam }) =>
      fetchWatchHistoryPage({ userId: user!.id, page: pageParam, pageSize: 20 }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.hasMore ? allPages.length : undefined,
    enabled: Boolean(user?.id),
  })

  const togglePauseMutation = useMutation({
    mutationFn: (nextPaused: boolean) => setHistoryPaused(user!.id, nextPaused),
    onSuccess: async (_data, nextPaused) => {
      await refreshProfile()
      showToast(
        nextPaused ? 'Watch history paused.' : 'Watch history resumed.',
        'info',
      )
    },
    onError: () => showToast('Failed to update history setting.', 'error'),
  })

  const removeMutation = useMutation({
    mutationFn: (episodeId: string) => removeWatchHistoryItem(user!.id, episodeId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['watch-history', user?.id] })
      void queryClient.invalidateQueries({ queryKey: ['home-continue-watching'] })
      void queryClient.invalidateQueries({ queryKey: ['user-episode-progress'] })
      showToast('Removed from history.', 'success')
    },
    onError: () => showToast('Failed to remove item.', 'error'),
  })

  const clearMutation = useMutation({
    mutationFn: () => clearAllWatchHistory(user!.id),
    onSuccess: () => {
      setClearModalOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['watch-history', user?.id] })
      void queryClient.invalidateQueries({ queryKey: ['home-continue-watching'] })
      void queryClient.invalidateQueries({ queryKey: ['user-episode-progress'] })
      showToast('Watch history cleared.', 'success')
    },
    onError: () => showToast('Failed to clear history.', 'error'),
  })

  const allItems = historyQuery.data?.pages.flatMap((p) => p.items) ?? []
  const queryLower = search.trim().toLowerCase()
  const filteredItems = queryLower
    ? allItems.filter(
        (item) =>
          item.episode.title.toLowerCase().includes(queryLower) ||
          item.episode.anime.title.toLowerCase().includes(queryLower),
      )
    : allItems

  const grouped = new Map<HistoryGroupLabel, HistoryEntry[]>()
  for (const label of GROUP_ORDER) grouped.set(label, [])
  for (const item of filteredItems) {
    const label = getLocalGroupLabel(item.watched_at)
    grouped.get(label)!.push(item)
  }

  return (
    <div className="space-y-6">
      <GlassCard className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              Watch History
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              {historyPaused
                ? 'History is currently paused. New playback will not be recorded.'
                : 'Resume where you left off across all your devices.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant={historyPaused ? 'primary' : 'secondary'}
              size="sm"
              loading={togglePauseMutation.isPending}
              onClick={() => togglePauseMutation.mutate(!historyPaused)}
              leftIcon={
                historyPaused ? (
                  <PlayCircle className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PauseCircle className="h-4 w-4" aria-hidden="true" />
                )
              }
            >
              {historyPaused ? 'Resume History' : 'Pause History'}
            </Button>

            {allItems.length > 0 && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setClearModalOpen(true)}
                leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
              >
                Clear All
              </Button>
            )}
          </div>
        </div>

        <div className="max-w-md">
          <Input
            placeholder="Search watch history..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      </GlassCard>

      {historyQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : historyQuery.isError ? (
        <ErrorState onRetry={() => historyQuery.refetch()} />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="h-6 w-6" aria-hidden="true" />}
          title={search ? 'No matching history items' : 'No watch history yet'}
          description={
            search
              ? 'Try another search term.'
              : 'Episodes you watch will appear here.'
          }
          action={
            !search ? (
              <Link to="/">
                <Button variant="secondary" size="sm">
                  Browse Anime
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {GROUP_ORDER.map((groupLabel) => {
            const items = grouped.get(groupLabel) ?? []
            if (items.length === 0) return null

            return (
              <section key={groupLabel} className="space-y-3">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-ink-muted px-1">
                  {groupLabel}
                </h2>
                <div className="space-y-2.5">
                  {items.map((item) => {
                    const thumb =
                      item.episode.thumbnail_url || item.episode.anime.thumbnail_url
                    return (
                      <GlassCard
                        key={item.episode_id}
                        padding="sm"
                        className="flex flex-col gap-3 sm:flex-row sm:items-center"
                      >
                        <Link
                          to={`/watch/${item.episode_id}`}
                          className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-ink/10 sm:w-44"
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={item.episode.title}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-ink-muted">
                              <Film className="h-6 w-6" aria-hidden="true" />
                            </div>
                          )}
                          <span className="absolute bottom-1.5 right-1.5 rounded-md bg-ink/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {formatDuration(item.episode.duration_seconds)}
                          </span>
                          {item.progress_percent > 0 && (
                            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/35">
                              <div
                                className="h-full bg-[#E85A3C]"
                                style={{ width: `${item.progress_percent}%` }}
                              />
                            </div>
                          )}
                        </Link>

                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/watch/${item.episode_id}`}
                            className="block truncate text-sm font-bold text-ink hover:text-accent-text"
                          >
                            S{item.episode.season_number}E{item.episode.episode_number}:{' '}
                            {item.episode.title}
                          </Link>
                          <Link
                            to={`/anime/${item.episode.anime.slug}`}
                            className="text-xs font-medium text-ink-muted hover:underline"
                          >
                            {item.episode.anime.title}
                          </Link>
                          <p className="mt-1 text-xs text-ink-muted">
                            {item.completed
                              ? 'Completed'
                              : `Stopped at ${formatDuration(item.position_seconds)}`}{' '}
                            • {new Date(item.watched_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeMutation.mutate(item.episode_id)}
                          aria-label={`Remove ${item.episode.title} from history`}
                          className="self-end text-red-700 hover:bg-red-50 sm:self-center"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </GlassCard>
                    )
                  })}
                </div>
              </section>
            )
          })}

          {historyQuery.hasNextPage && (
            <div className="flex justify-center pt-2">
              <Button
                variant="secondary"
                size="sm"
                loading={historyQuery.isFetchingNextPage}
                onClick={() => void historyQuery.fetchNextPage()}
              >
                Load more history
              </Button>
            </div>
          )}
        </div>
      )}

      <Modal
        open={clearModalOpen}
        onClose={() => !clearMutation.isPending && setClearModalOpen(false)}
        title="Clear Watch History?"
        description="This permanently removes all episodes from your watch history."
        size="sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            variant="secondary"
            onClick={() => setClearModalOpen(false)}
            disabled={clearMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={clearMutation.isPending}
            onClick={() => clearMutation.mutate()}
          >
            Clear All
          </Button>
        </div>
      </Modal>
    </div>
  )
}
