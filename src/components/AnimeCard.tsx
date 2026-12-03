import { Film } from 'lucide-react'
import { Link } from 'react-router-dom'
import { openSmartlinkWithCooldown } from '../lib/adConfig'
import { formatCompactViews } from '../lib/formatters'
import type { AnimeWithStats } from '../services/discoveryService'
import { GlassCard } from './ui'

export interface AnimeCardProps {
  anime: AnimeWithStats
  badge?: string
}

export function AnimeCard({ anime, badge }: AnimeCardProps) {
  return (
    <Link
      to={`/anime/${anime.slug}`}
      onClick={() => openSmartlinkWithCooldown()}
      className="group block rounded-[18px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
    >
      <GlassCard hoverLift padding="none" className="overflow-hidden">
        <div className="relative aspect-video w-full overflow-hidden bg-ink/10">
          {anime.thumbnail_url || anime.banner_url ? (
            <img
              src={anime.banner_url || anime.thumbnail_url || ''}
              alt={anime.title}
              loading="lazy"
              className="h-full w-full object-cover glass-motion group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-ink-muted">
              <Film className="h-8 w-8" aria-hidden="true" />
            </div>
          )}
          {badge && (
            <span className="absolute top-2 left-2 rounded-lg bg-accent px-2 py-0.5 text-[11px] font-bold text-ink shadow-sm">
              {badge}
            </span>
          )}
          <span className="absolute bottom-2 right-2 rounded-lg bg-ink/80 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
            {anime.published_episode_count}{' '}
            {anime.published_episode_count === 1 ? 'ep' : 'eps'}
          </span>
        </div>

        <div className="p-3.5">
          <h3 className="line-clamp-1 text-sm font-bold text-ink group-hover:text-accent-text glass-motion">
            {anime.title}
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
            <span className="capitalize">{anime.status}</span>
            {anime.release_year && (
              <>
                <span aria-hidden="true">•</span>
                <span>{anime.release_year}</span>
              </>
            )}
            <span aria-hidden="true">•</span>
            <span>{formatCompactViews(anime.total_views)}</span>
          </p>
        </div>
      </GlassCard>
    </Link>
  )
}
