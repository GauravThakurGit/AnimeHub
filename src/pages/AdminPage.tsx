import {
  Film,
  LayoutDashboard,
  MessageSquare,
  ShieldCheck,
  Tag,
  Tv,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { AdminAnimeTab } from '../components/admin/AdminAnimeTab'
import { AdminCommentsTab } from '../components/admin/AdminCommentsTab'
import { AdminDashboardTab } from '../components/admin/AdminDashboardTab'
import { AdminEpisodesTab } from '../components/admin/AdminEpisodesTab'
import { AdminGenresTab } from '../components/admin/AdminGenresTab'
import { AdminUsersTab } from '../components/admin/AdminUsersTab'
import { Chip, GlassCard } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

type AdminTab = 'dashboard' | 'anime' | 'episodes' | 'genres' | 'comments' | 'users'

const BASE_TABS: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'anime', label: 'Anime', icon: Tv },
  { id: 'episodes', label: 'Episodes', icon: Film },
  { id: 'genres', label: 'Genres', icon: Tag },
  { id: 'comments', label: 'Comments', icon: MessageSquare },
]

export function AdminPage() {
  useDocumentTitle('Admin Panel')
  const { isAdmin, isSubAdmin } = useAuth()
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard')

  const tabs = isAdmin
    ? [...BASE_TABS, { id: 'users' as const, label: 'Users & Roles', icon: Users }]
    : BASE_TABS

  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-ink">
            <ShieldCheck className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
            <span>{isSubAdmin ? 'Sub-Admin Studio' : 'Admin Studio'}</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink">
            Content & Moderation
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Upload only videos you own, have a license for, or that are public domain.
          </p>
        </div>
      </GlassCard>

      <div role="tablist" aria-label="Admin sections" className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <Chip
            key={id}
            role="tab"
            aria-selected={activeTab === id}
            active={activeTab === id}
            icon={<Icon className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => setActiveTab(id)}
          >
            {label}
          </Chip>
        ))}
      </div>

      {activeTab === 'dashboard' && <AdminDashboardTab />}
      {activeTab === 'anime' && <AdminAnimeTab />}
      {activeTab === 'episodes' && <AdminEpisodesTab />}
      {activeTab === 'genres' && <AdminGenresTab />}
      {activeTab === 'comments' && <AdminCommentsTab />}
      {activeTab === 'users' && isAdmin && <AdminUsersTab />}
    </div>
  )
}
