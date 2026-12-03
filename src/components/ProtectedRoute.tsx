import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { GlassCard, Skeleton } from './ui'
import { useAuth } from '../hooks/useAuth'

interface ProtectedRouteProps {
  children: ReactNode
  requireAdmin?: boolean
  requireContentManager?: boolean
}

export function ProtectedRoute({
  children,
  requireAdmin = false,
  requireContentManager = false,
}: ProtectedRouteProps) {
  const { user, isAdmin, canManageContent, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <GlassCard className="mx-auto max-w-md space-y-3 p-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </GlassCard>
    )
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/" replace />
  }

  if (requireContentManager && !canManageContent) {
    return <Navigate to="/" replace />
  }

  return <>{children}</>
}
