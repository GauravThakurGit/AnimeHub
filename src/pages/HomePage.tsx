import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Play, Sparkles } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { AdSlot } from '../components/AdSlot'
import { AnimeCard } from '../components/AnimeCard'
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
import {
  fetchContinueWatching,
  fetchHeroAnime,
  fetchPublishedGenres,
  fetchRecentAnime,
  fetchRecommendedAnime,
  fetchTrendingAnime,
  type EpisodeCardData,
} from '../services/discoveryService'
import { fetchUserEpisodeProgressMap } from '../services/libraryService'

function renderEpisodeGrid(
  episodes: EpisodeCardData[],
  progressMap: Record<string, number>,
) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {episodes.map((ep) => (
        <VideoCard
          key={ep.id}
          episodeId={ep.id}
          title={ep.title}
          seriesTitle={ep.anime_title}
          thumbnailUrl={ep.thumbnail_url}
          viewsLabel={formatCompactViews(ep.views)}
          uploadAge={formatUploadAge(ep.created_at)}
          progressPercent={ep.progress_percent ?? progressMap[ep.id]}
        />
      ))}
    </div>
  )
}

export function HomePage() {
  useDocumentTitle('Home')
  const navigate = useNavigate()
  const { user, isAdmin } = useAuth()

  const genresQuery = useQuery({
    queryKey: ['public-genres'],
    queryFn: fetchPublishedGenres,
  })

  const heroQuery = useQuery({
    queryKey: ['home-hero'],
    queryFn: fetchHeroAnime,
  })

  const continueQuery = useQuery({
    queryKey: ['home-continue-watching', user?.id],
    queryFn: () => fetchContinueWatching(user?.id),
    enabled: Boolean(user?.id),
  })

  const recommendedQuery = useQuery({
    queryKey: ['home-recommended', user?.id],
    queryFn: () => fetchRecommendedAnime(user?.id),
    enabled: Boolean(user?.id),
  })

  const trendingQuery = useQuery({
    queryKey: ['home-trending-anime'],
    queryFn: () => fetchTrendingAnime(8),
  })

  const recentQuery = useQuery({
    queryKey: ['home-recent-anime'],
    queryFn: () => fetchRecentAnime(8),
  })

  const progressQuery = useQuery({
    queryKey: ['user-episode-progress', user?.id],
    queryFn: () => fetchUserEpisodeProgressMap(user?.id),
    enabled: Boolean(user?.id),
  })

  const progressMap = progressQuery.data ?? {}

  const isLoading =
    heroQuery.isLoading || trendingQuery.isLoading || recentQuery.isLoading
  const isError =
    heroQuery.isError || trendingQuery.isError || recentQuery.isError

  const genres = genresQuery.data ?? []
  const hero = heroQuery.data
  const continueWatching = continueQuery.data ?? []
  const recommended = recommendedQuery.data ?? []
  const trending = trendingQuery.data ?? []
  const recent = recentQuery.data ?? []

  if (isError) {
    return (
      <ErrorState
        title="Could not load discovery feed"
        description="Check your connection and try again."
        onRetry={() => {
          void heroQuery.refetch()
          void trendingQuery.refetch()
          void recentQuery.refetch()
        }}
      />
    )
  }

  return (
    <div className="space-y-7">
      {/* Hero Banner */}
      {isLoading ? (
        <Skeleton className="h-56 w-full rounded-[20px] sm:h-72" />
      ) : hero ? (
        <GlassCard padding="none" className="relative overflow-hidden">
          <div className="relative min-h-[220px] sm:min-h-[280px] flex items-end">
            {(hero.banner_url || hero.thumbnail_url) && (
              <img
                src={hero.banner_url || hero.thumbnail_url || ''}
                alt={hero.title}
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-cream via-cream/75 to-cream/20"
            />
            <div className="relative z-10 max-w-2xl p-5 sm:p-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/20 px-3 py-1 text-xs font-bold text-ink backdrop-blur-sm">
                <Sparkles className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                Featured Series
              </span>
              <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
                {hero.title}
              </h1>
              {hero.description && (
                <p className="mt-2 line-clamp-2 text-sm text-ink-muted sm:text-base">
                  {hero.description}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2.5">
                <Link to={`/anime/${hero.slug}`}>
                  <Button leftIcon={<Play className="h-4 w-4 fill-current" aria-hidden="true" />}>
                    View Episodes
                  </Button>
                </Link>
                <Link to="/search">
                  <Button variant="secondary" rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}>
                    Browse Catalog
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </GlassCard>
      ) : (
        <EmptyState
          title="No published anime yet"
          description={
            isAdmin
              ? 'Publish an anime series and episodes in the Admin Panel to populate the home feed.'
              : 'New anime series will appear here once published.'
          }
          action={
            isAdmin ? (
              <Link to="/admin">
                <Button size="sm">Open Admin Panel</Button>
              </Link>
            ) : undefined
          }
        />
      )}

      {/* Genre Chips */}
      {genres.length > 0 && (
        <div
          role="region"
          aria-label="Browse by genre"
          className="flex gap-2 overflow-x-auto pb-1"
        >
          <Chip active onClick={() => navigate('/genres')}>
            All Genres
          </Chip>
          {genres.map((genre) => (
            <Chip
              key={genre.id}
              onClick={() => navigate(`/genre/${genre.slug}`)}
            >
              {genre.name}
            </Chip>
          ))}
        </div>
      )}

      {/* Continue Watching (hidden when empty) */}
      {continueWatching.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">Continue Watching</h2>
            <Link to="/history" className="text-xs font-semibold text-accent-text hover:underline">
              View history
            </Link>
          </div>
          {renderEpisodeGrid(continueWatching, progressMap)}
        </section>
      )}

      {/* Recommended from Favourite Genres (hidden when empty) */}
      {recommended.length > 0 && (
        <section className="space-y-3.5">
          <h2 className="text-lg font-extrabold text-ink">
            Recommended from Favourite Genres
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {recommended.map((anime) => (
              <AnimeCard key={anime.id} anime={anime} />
            ))}
          </div>
        </section>
      )}

      {/* Trending Anime by Views */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-ink">Trending Anime</h2>
          <Link
            to="/search?sort=most_viewed"
            className="text-xs font-semibold text-accent-text hover:underline"
          >
            See all
          </Link>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <VideoCardSkeleton key={i} />
            ))}
          </div>
        ) : trending.length === 0 ? (
          <EmptyState
            title="No trending anime yet"
            description="Published anime will appear here ordered by views."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {trending.map((anime) => (
              <AnimeCard key={anime.id} anime={anime} />
            ))}
          </div>
        )}
      </section>

      {/* Sponsored Placement */}
      <AdSlot variant="banner-728x90" />

      {/* Recently Added Anime */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-ink">Recently Added Anime</h2>
          <Link
            to="/search?sort=newest"
            className="text-xs font-semibold text-accent-text hover:underline"
          >
            See all
          </Link>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <VideoCardSkeleton key={i} />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <EmptyState
            title="No recent anime yet"
            description="Newly published anime series will show up here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {recent.map((anime) => (
              <AnimeCard
                key={anime.id}
                anime={anime}
                badge={`Added ${formatUploadAge(anime.created_at)}`}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
