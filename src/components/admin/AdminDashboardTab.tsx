import { useQuery } from '@tanstack/react-query'
import { Eye, Film, Tv, Users } from 'lucide-react'
import { EmptyState, ErrorState, GlassCard, Skeleton } from '../ui'
import { formatDuration } from '../../lib/uploadConfig'
import { fetchAdminDashboardStats } from '../../services/adminService'

export function AdminDashboardTab() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-dashboard-stats'],
    queryFn: fetchAdminDashboardStats,
  })

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <GlassCard key={i} className="space-y-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-16" />
            </GlassCard>
          ))}
        </div>
        <GlassCard className="space-y-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </GlassCard>
      </div>
    )
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Could not load admin stats"
        description="Verify your admin role and database migration."
        onRetry={() => refetch()}
      />
    )
  }

  const statCards = [
    { label: 'Total Anime', value: data.total_anime, icon: Tv },
    { label: 'Total Episodes', value: data.total_episodes, icon: Film },
    { label: 'Total Views', value: data.total_views.toLocaleString(), icon: Eye },
    { label: 'Total Users', value: data.total_users, icon: Users },
  ]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map(({ label, value, icon: Icon }) => (
          <GlassCard key={label} className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                {label}
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-ink">{value}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/15 text-accent-text">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
          </GlassCard>
        ))}
      </div>

      <GlassCard>
        <h2 className="text-base font-bold text-ink">Recent Uploads</h2>
        {data.recent_uploads.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No uploads yet"
              description="Upload your first episode in the Episodes tab."
            />
          </div>
        ) : (
          <div className="mt-4 divide-y divide-ink/10">
            {data.recent_uploads.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">
                    {item.anime_title} — S{item.season_number}E{item.episode_number}: {item.title}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {formatDuration(item.duration_seconds)} • {item.views.toLocaleString()} views •{' '}
                    {new Date(item.created_at).toLocaleDateString()}
                  </p>
                </div>
                <span
                  className={`inline-flex w-fit shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    item.is_published
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-ink/10 text-ink-muted'
                  }`}
                >
                  {item.is_published ? 'Published' : 'Draft'}
                </span>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  )
}
