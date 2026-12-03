import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, Shield, Users } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useDebounce } from '../../hooks/useDebounce'
import { fetchAdminUsers, setUserRole } from '../../services/adminService'
import type { UserRoleType } from '../../types/database'
import {
  EmptyState,
  ErrorState,
  GlassCard,
  Input,
  Select,
  Skeleton,
  useToast,
} from '../ui'

const ROLE_BADGE: Record<UserRoleType, { label: string; classes: string }> = {
  admin: { label: 'Admin', classes: 'bg-accent/25 text-ink' },
  sub_admin: { label: 'Sub-Admin', classes: 'bg-emerald-100 text-emerald-900' },
  user: { label: 'User', classes: 'bg-ink/10 text-ink-muted' },
}

export function AdminUsersTab() {
  const queryClient = useQueryClient()
  const { user: currentUser } = useAuth()
  const { showToast } = useToast()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 250)

  const usersQuery = useQuery({
    queryKey: ['admin-users', debouncedSearch],
    queryFn: () => fetchAdminUsers(debouncedSearch),
  })

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRoleType }) =>
      setUserRole(userId, role),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      showToast(`Role updated to ${ROLE_BADGE[vars.role].label}.`, 'success')
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Failed to update role.', 'error')
    },
  })

  if (usersQuery.isLoading) {
    return (
      <GlassCard className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </GlassCard>
    )
  }

  if (usersQuery.isError) {
    return (
      <ErrorState
        title="Could not load users"
        description="Only full admins can manage user roles."
        onRetry={() => usersQuery.refetch()}
      />
    )
  }

  const users = usersQuery.data ?? []

  return (
    <div className="space-y-4">
      <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
            <Shield className="h-4 w-4 text-accent-text" aria-hidden="true" />
            <span>Roles & Permissions</span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            <strong>Sub-Admin</strong> can upload, edit, publish, and delete anime/episodes.{' '}
            <strong>Admin</strong> also manages user roles.
          </p>
        </div>

        <div className="w-full sm:max-w-xs">
          <Input
            placeholder="Search by email or name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      </GlassCard>

      {users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title="No matching users"
          description="Try another email or display name."
        />
      ) : (
        <GlassCard padding="none" className="divide-y divide-ink/10">
          {users.map((row) => {
            const isSelf = row.user_id === currentUser?.id
            const badge = ROLE_BADGE[row.role]

            return (
              <div
                key={row.user_id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-ink">
                      {row.display_name}
                      {isSelf ? ' (You)' : ''}
                    </p>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="truncate text-xs text-ink-muted">
                    {row.email} • Joined {new Date(row.created_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="w-full sm:w-56 shrink-0">
                  <Select
                    aria-label={`Role for ${row.email}`}
                    value={row.role}
                    disabled={roleMutation.isPending}
                    onChange={(e) =>
                      roleMutation.mutate({
                        userId: row.user_id,
                        role: e.target.value as UserRoleType,
                      })
                    }
                    options={[
                      { value: 'user', label: 'User (Viewer)' },
                      { value: 'sub_admin', label: 'Sub-Admin (Upload / Delete)' },
                      { value: 'admin', label: 'Admin (Full Access)' },
                    ]}
                  />
                </div>
              </div>
            )
          })}
        </GlassCard>
      )}
    </div>
  )
}
