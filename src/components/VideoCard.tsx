import { Film, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { GlassCard } from './ui/GlassCard'

export interface VideoCardProps {
  episodeId: string
  title: string
  seriesTitle: string
  thumbnailUrl: string | null
  duration: string
  viewsLabel: string
  uploadAge: string
  progressPercent?: number
}

export function VideoCard({
  episodeId,
  title,
  seriesTitle,
  thumbnailUrl,
  duration,
  viewsLabel,
  uploadAge,
  progressPercent,
}: VideoCardProps) {
  return (
    <Link
      to={`/watch/${episodeId}`}
      className="group block rounded-[18px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
    >
      <GlassCard hoverLift padding="none" className="overflow-hidden">
        <div className="relative aspect-video w-full overflow-hidden bg-ink/10">
          {thumbnailUrl ? (
            <img
              src={thumbnailUrl}
              alt={title}
              loading="lazy"
              className="h-full w-full object-cover glass-motion group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-ink-muted">
              <Film className="h-8 w-8" aria-hidden="true" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/0 opacity-0 glass-motion group-hover:bg-ink/20 group-hover:opacity-100">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-accent-text shadow-md">
              <Play className="h-5 w-5 fill-current ml-0.5" aria-hidden="true" />
            </span>
          </div>
          <span className="absolute bottom-2 right-2 rounded-lg bg-ink/80 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
            {duration}
          </span>
          {typeof progressPercent === 'number' && progressPercent > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/35">
              <div
                className="h-full bg-[#E85A3C]"
                style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
              />
            </div>
          )}
        </div>

        <div className="p-3.5">
          <h3 className="line-clamp-2 text-sm font-bold leading-snug text-ink group-hover:text-accent-text glass-motion">
            {title}
          </h3>
          <p className="mt-1 truncate text-xs font-medium text-ink-muted">
            {seriesTitle}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
            <span>{viewsLabel}</span>
            <span aria-hidden="true">•</span>
            <span>{uploadAge}</span>
          </p>
        </div>
      </GlassCard>
    </Link>
  )
}
