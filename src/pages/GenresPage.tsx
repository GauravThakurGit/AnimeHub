import { useQuery } from '@tanstack/react-query'
import { Compass, Tag } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, GlassCard, Skeleton } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { fetchPublishedGenres } from '../services/discoveryService'

export function GenresPage() {
  useDocumentTitle('Genres')

  const { data: genres = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['public-genres'],
    queryFn: fetchPublishedGenres,
  })

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
    )
  }

  if (isError) {
    return <ErrorState onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-6">
      <GlassCard>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-ink">
          <Compass className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
          <span>Browse Categories</span>
        </div>
        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-ink">
          Genres
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Explore published anime series by genre.
        </p>
      </GlassCard>

      {genres.length === 0 ? (
        <EmptyState
          title="No genres available"
          description="Genres will appear here once added."
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {genres.map((genre) => (
            <Link
              key={genre.id}
              to={`/genre/${genre.slug}`}
              className="group rounded-[18px]"
            >
              <GlassCard hoverLift className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-text">
                  <Tag className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink group-hover:text-accent-text glass-motion">
                    {genre.name}
                  </p>
                  <p className="truncate text-xs text-ink-muted">/{genre.slug}</p>
                </div>
              </GlassCard>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
