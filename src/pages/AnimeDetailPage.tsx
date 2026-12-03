import { useQuery } from '@tanstack/react-query'
import { Calendar, Eye, Film, Globe } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { VideoCard } from '../components/VideoCard'
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  GlassCard,
  Skeleton,
  VideoCardSkeleton,
} from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatCompactViews, formatUploadAge } from '../lib/formatters'
import { formatDuration } from '../lib/uploadConfig'
import { fetchAnimeDetailBySlug } from '../services/discoveryService'
import { fetchUserEpisodeProgressMap } from '../services/libraryService'

export function AnimeDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { user } = useAuth()
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null)

  const progressQuery = useQuery({
    queryKey: ['user-episode-progress', user?.id],
    queryFn: () => fetchUserEpisodeProgressMap(user?.id),
    enabled: Boolean(user?.id),
  })
  const progressMap = progressQuery.data ?? {}

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['anime-detail', slug],
    queryFn: () => fetchAnimeDetailBySlug(slug),
    enabled: Boolean(slug),
  })

  useDocumentTitle(data?.anime?.title ?? 'Anime Detail')

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-64 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <VideoCardSkeleton key={i} />
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return <ErrorState onRetry={() => refetch()} />
  }

  if (!data?.anime) {
    return (
      <EmptyState
        title="Anime not found"
        description="This series may be unpublished or unavailable."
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

  const { anime, genres, episodes } = data
  const seasons = Array.from(new Set(episodes.map((ep) => ep.season_number))).sort(
    (a, b) => a - b,
  )
  const activeSeason =
    selectedSeason && seasons.includes(selectedSeason)
      ? selectedSeason
      : (seasons[0] ?? null)

  const visibleEpisodes = activeSeason
    ? episodes.filter((ep) => ep.season_number === activeSeason)
    : episodes

  return (
    <div className="space-y-6">
      <GlassCard padding="none" className="overflow-hidden">
        {(anime.banner_url || anime.thumbnail_url) && (
          <div className="relative h-44 w-full overflow-hidden bg-ink/10 sm:h-64">
            <img
              src={anime.banner_url || anime.thumbnail_url || ''}
              alt={anime.title}
              className="h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-cream via-cream/40 to-transparent"
            />
          </div>
        )}

        <div className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            {anime.thumbnail_url && (
              <img
                src={anime.thumbnail_url}
                alt={anime.title}
                className="h-36 w-24 rounded-2xl object-cover shadow-md shrink-0 hidden sm:block"
              />
            )}
            <div className="min-w-0 flex-1 space-y-3">
              <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                {anime.title}
              </h1>

              <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-ink-muted">
                <span className="inline-flex items-center gap-1 capitalize rounded-full bg-ink/8 px-2.5 py-1 text-ink">
                  {anime.status}
                </span>
                {anime.release_year && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    {anime.release_year}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  {anime.language}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatCompactViews(anime.total_views)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  {anime.published_episode_count} episodes
                </span>
              </div>

              {genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {genres.map((g) => (
                    <Link
                      key={g.id}
                      to={`/genre/${g.slug}`}
                      className="rounded-full glass-surface px-3 py-1 text-xs font-semibold text-ink hover:bg-white/80"
                    >
                      {g.name}
                    </Link>
                  ))}
                </div>
              )}

              {anime.description && (
                <p className="text-sm leading-relaxed text-ink-muted">
                  {anime.description}
                </p>
              )}
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Season Selector & Episodes */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-ink">Episodes</h2>
          {seasons.length >= 1 && (
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Seasons">
              {seasons.map((season) => (
                <Chip
                  key={season}
                  role="tab"
                  aria-selected={activeSeason === season}
                  active={activeSeason === season}
                  onClick={() => setSelectedSeason(season)}
                >
                  Season {season}
                </Chip>
              ))}
            </div>
          )}
        </div>

        {visibleEpisodes.length === 0 ? (
          <EmptyState
            title="No published episodes yet"
            description="Episodes for this series will appear here once published."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibleEpisodes.map((ep) => (
              <VideoCard
                key={ep.id}
                episodeId={ep.id}
                title={`S${ep.season_number}E${ep.episode_number}: ${ep.title}`}
                seriesTitle={anime.title}
                thumbnailUrl={ep.thumbnail_url || anime.thumbnail_url}
                duration={formatDuration(ep.duration_seconds)}
                viewsLabel={formatCompactViews(ep.views)}
                uploadAge={formatUploadAge(ep.created_at)}
                progressPercent={progressMap[ep.id]}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
