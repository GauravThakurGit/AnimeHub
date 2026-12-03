import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { AnimeCard } from '../components/AnimeCard'
import {
  Button,
  EmptyState,
  ErrorState,
  GlassCard,
  Skeleton,
  VideoCardSkeleton,
} from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { fetchGenreDetail } from '../services/discoveryService'

export function GenreDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>()

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['genre-detail', slug],
    queryFn: () => fetchGenreDetail(slug),
    enabled: Boolean(slug),
  })

  useDocumentTitle(data?.genre?.name ?? 'Genre')

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full" />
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

  if (!data?.genre) {
    return (
      <EmptyState
        title="Genre not found"
        description="This genre does not exist."
        action={
          <Link to="/genres">
            <Button variant="secondary" size="sm">
              Browse all genres
            </Button>
          </Link>
        }
      />
    )
  }

  return (
    <div className="space-y-6">
      <GlassCard>
        <Link
          to="/genres"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-text hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All Genres
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink">
          {data.genre.name}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          {data.anime.length}{' '}
          {data.anime.length === 1 ? 'published series' : 'published series'}
        </p>
      </GlassCard>

      {data.anime.length === 0 ? (
        <EmptyState
          title={`No ${data.genre.name} anime yet`}
          description="Published series in this genre will appear here."
          action={
            <Link to="/genres">
              <Button variant="secondary" size="sm">
                Explore other genres
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.anime.map((anime) => (
            <AnimeCard key={anime.id} anime={anime} />
          ))}
        </div>
      )}
    </div>
  )
}
