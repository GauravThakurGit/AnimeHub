import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bookmark, Film, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Button,
  EmptyState,
  ErrorState,
  GlassCard,
  Select,
  VideoCardSkeleton,
  useToast,
} from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { fetchWatchlistItems } from '../services/libraryService'
import { toggleWatchlist } from '../services/watchService'

export function WatchlistPage() {
  useDocumentTitle('Watchlist')
  const { user } = useAuth()
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const [sort, setSort] = useState<'recent' | 'az'>('recent')

  const watchlistQuery = useQuery({
    queryKey: ['watchlist-page', user?.id, sort],
    queryFn: () => fetchWatchlistItems({ userId: user!.id, sort }),
    enabled: Boolean(user?.id),
  })

  const removeMutation = useMutation({
    mutationFn: (animeId: string) => toggleWatchlist(animeId, user!.id, true),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['watchlist-page', user?.id] })
      void queryClient.invalidateQueries({ queryKey: ['anime-watchlist-state'] })
      showToast('Removed from watchlist.', 'success')
    },
    onError: () => showToast('Could not remove item.', 'error'),
  })

  const items = watchlistQuery.data ?? []

  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Watchlist
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Your saved anime series ready to watch anytime.
          </p>
        </div>

        <div className="w-full sm:w-48">
          <Select
            label="Sort by"
            value={sort}
            onChange={(e) => setSort(e.target.value as 'recent' | 'az')}
            options={[
              { value: 'recent', label: 'Recently added' },
              { value: 'az', label: 'A to Z' },
            ]}
          />
        </div>
      </GlassCard>

      {watchlistQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <VideoCardSkeleton key={i} />
          ))}
        </div>
      ) : watchlistQuery.isError ? (
        <ErrorState onRetry={() => watchlistQuery.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="h-6 w-6" aria-hidden="true" />}
          title="Your watchlist is empty"
          description="Save anime series from any watch page to find them quickly here."
          action={
            <Link to="/search">
              <Button variant="secondary" size="sm">
                Discover Anime
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map(({ anime }) => (
            <GlassCard key={anime.id} hoverLift padding="none" className="overflow-hidden">
              <Link to={`/anime/${anime.slug}`} className="block">
                <div className="relative aspect-video w-full overflow-hidden bg-ink/10">
                  {anime.banner_url || anime.thumbnail_url ? (
                    <img
                      src={anime.banner_url || anime.thumbnail_url || ''}
                      alt={anime.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-muted">
                      <Film className="h-8 w-8" aria-hidden="true" />
                    </div>
                  )}
                </div>
              </Link>

              <div className="flex items-start justify-between gap-2 p-3.5">
                <Link to={`/anime/${anime.slug}`} className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-bold text-ink hover:text-accent-text">
                    {anime.title}
                  </h2>
                  <p className="mt-0.5 text-xs capitalize text-ink-muted">
                    {anime.status}
                    {anime.release_year ? ` • ${anime.release_year}` : ''}
                  </p>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeMutation.mutate(anime.id)}
                  aria-label={`Remove ${anime.title} from watchlist`}
                  className="shrink-0 text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  )
}
