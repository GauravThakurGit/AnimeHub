export interface SkeletonProps {
  className?: string
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[16px] bg-ink/10 ${className}`}
    />
  )
}

export function VideoCardSkeleton() {
  return (
    <div className="rounded-[18px] glass-surface p-3 space-y-3" aria-hidden="true">
      <Skeleton className="aspect-video w-full rounded-[14px]" />
      <div className="space-y-2 px-1">
        <Skeleton className="h-4 w-4/5 rounded-lg" />
        <Skeleton className="h-3 w-3/5 rounded-lg" />
      </div>
    </div>
  )
}
