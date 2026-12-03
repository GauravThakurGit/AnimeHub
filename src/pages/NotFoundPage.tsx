import { Compass, Home } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { GlassCard } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('404 — Page Not Found')
  const location = useLocation()

  return (
    <GlassCard className="mx-auto flex max-w-lg flex-col items-center justify-center p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/15 text-accent-text">
        <Compass className="h-7 w-7" aria-hidden="true" />
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-accent-text">
        404 Error
      </p>
      <h1 className="mt-1 text-2xl font-bold text-ink">Page not found</h1>
      <p className="mt-2 text-sm text-ink-muted">
        No route matches <span className="font-mono text-ink">{location.pathname}</span>.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 rounded-[16px] bg-accent px-4 py-2.5 text-sm font-semibold text-ink shadow-[0_6px_20px_rgba(232,137,90,0.32)] glass-motion hover:bg-accent-hover"
      >
        <Home className="h-4 w-4" aria-hidden="true" />
        Back to Home
      </Link>
    </GlassCard>
  )
}
