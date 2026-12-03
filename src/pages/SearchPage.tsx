import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Loader2, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimeCard } from '../components/AnimeCard'
import {
  Button,
  EmptyState,
  ErrorState,
  GlassCard,
  Input,
  Select,
  VideoCardSkeleton,
} from '../components/ui'
import { useDebounce } from '../hooks/useDebounce'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import {
  fetchPublishedGenres,
  fetchSearchFilterOptions,
  fetchSearchSuggestions,
  searchAnimeCatalog,
  type SearchSortOption,
} from '../services/discoveryService'

export function SearchPage() {
  useDocumentTitle('Search')
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const urlQuery = searchParams.get('q') ?? ''
  const genreSlug = searchParams.get('genre') ?? ''
  const year = searchParams.get('year') ?? ''
  const status = searchParams.get('status') ?? ''
  const language = searchParams.get('language') ?? ''
  const sort = (searchParams.get('sort') as SearchSortOption) || 'newest'

  const [inputValue, setInputValue] = useState(urlQuery)
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery)
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const debouncedInput = useDebounce(inputValue, 300)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  if (urlQuery !== prevUrlQuery) {
    setPrevUrlQuery(urlQuery)
    setInputValue(urlQuery)
  }

  // Sync debounced input -> URL
  useEffect(() => {
    const trimmed = debouncedInput.trim()
    if (trimmed === urlQuery) return
    const next = new URLSearchParams(searchParams)
    if (trimmed) {
      next.set('q', trimmed)
    } else {
      next.delete('q')
    }
    setSearchParams(next, { replace: true })
  }, [debouncedInput, searchParams, setSearchParams, urlQuery])

  const { data: genres = [] } = useQuery({
    queryKey: ['public-genres'],
    queryFn: fetchPublishedGenres,
  })

  const { data: filterOptions } = useQuery({
    queryKey: ['search-filter-options'],
    queryFn: fetchSearchFilterOptions,
  })

  const { data: suggestions = [] } = useQuery({
    queryKey: ['page-search-suggestions', debouncedInput],
    queryFn: () => fetchSearchSuggestions(debouncedInput),
    enabled: debouncedInput.trim().length > 0 && suggestionsOpen,
  })

  const {
    data,
    isLoading,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['search-catalog', urlQuery, genreSlug, year, status, language, sort],
    queryFn: ({ pageParam }) =>
      searchAnimeCatalog({
        query: urlQuery,
        genreSlug,
        year,
        status,
        language,
        sort,
        page: pageParam,
        pageSize: 12,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.hasMore ? allPages.length : undefined,
  })

  // Infinite scroll observer
  useEffect(() => {
    const target = sentinelRef.current
    if (!target || !hasNextPage) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage()
        }
      },
      { rootMargin: '200px' },
    )

    observer.observe(target)
    return () => observer.disconnect()
  }, [fetchNextPage, hasNextPage, isFetchingNextPage])

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }
    setSearchParams(next, { replace: true })
  }

  function clearFilters() {
    setInputValue('')
    setSearchParams({}, { replace: true })
  }

  const items = data?.pages.flatMap((p) => p.items) ?? []
  const hasActiveFilters = Boolean(
    urlQuery || genreSlug || year || status || language || sort !== 'newest',
  )

  return (
    <div className="space-y-6">
      <GlassCard className="space-y-4">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          Search & Discover
        </h1>

        <div className="relative">
          <Input
            placeholder="Search anime by title..."
            value={inputValue}
            onFocus={() => setSuggestionsOpen(true)}
            onBlur={() => window.setTimeout(() => setSuggestionsOpen(false), 150)}
            onChange={(e) => {
              setInputValue(e.target.value)
              setSuggestionsOpen(true)
            }}
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
            rightElement={
              inputValue ? (
                <button
                  type="button"
                  onClick={() => {
                    setInputValue('')
                    updateParam('q', '')
                  }}
                  aria-label="Clear search"
                  className="rounded-lg p-1 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : undefined
            }
          />

          {suggestionsOpen && suggestions.length > 0 && (
            <div className="absolute inset-x-0 top-11 z-30 rounded-[18px] glass-surface-strong p-1.5">
              {suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSuggestionsOpen(false)
                    navigate(`/anime/${item.slug}`)
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium text-ink hover:bg-ink/8 cursor-pointer"
                >
                  <span className="truncate">{item.title}</span>
                  {item.release_year && (
                    <span className="ml-2 text-xs text-ink-muted">
                      {item.release_year}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select
            label="Genre"
            value={genreSlug}
            onChange={(e) => updateParam('genre', e.target.value)}
            placeholder="All genres"
            options={genres.map((g) => ({ value: g.slug, label: g.name }))}
          />

          <Select
            label="Year"
            value={year}
            onChange={(e) => updateParam('year', e.target.value)}
            placeholder="All years"
            options={(filterOptions?.years ?? []).map((y) => ({
              value: String(y),
              label: String(y),
            }))}
          />

          <Select
            label="Status"
            value={status}
            onChange={(e) => updateParam('status', e.target.value)}
            placeholder="All statuses"
            options={[
              { value: 'ongoing', label: 'Ongoing' },
              { value: 'completed', label: 'Completed' },
            ]}
          />

          <Select
            label="Language"
            value={language}
            onChange={(e) => updateParam('language', e.target.value)}
            placeholder="All languages"
            options={(filterOptions?.languages ?? []).map((lang) => ({
              value: lang,
              label: lang,
            }))}
          />

          <Select
            label="Sort by"
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            options={[
              { value: 'newest', label: 'Newest' },
              { value: 'most_viewed', label: 'Most viewed' },
              { value: 'az', label: 'A to Z' },
            ]}
          />
        </div>

        {hasActiveFilters && (
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear all filters
            </Button>
          </div>
        )}
      </GlassCard>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <VideoCardSkeleton key={i} />
          ))}
        </div>
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching anime found"
          description="Try a different search term or clear some filters."
          action={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Reset filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((anime) => (
              <AnimeCard key={anime.id} anime={anime} />
            ))}
          </div>

          <div ref={sentinelRef} className="flex justify-center py-4">
            {isFetchingNextPage && (
              <span className="inline-flex items-center gap-2 text-sm text-ink-muted">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Loading more...
              </span>
            )}
            {!isFetchingNextPage && hasNextPage && (
              <Button variant="secondary" size="sm" onClick={() => void fetchNextPage()}>
                Load more
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
