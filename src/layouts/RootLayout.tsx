import { useQuery } from '@tanstack/react-query'
import {
  Bell,
  Bookmark,
  Compass,
  History,
  Home,
  LogOut,
  Menu,
  Play,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Avatar, useToast } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDebounce } from '../hooks/useDebounce'
import { fetchSearchSuggestions } from '../services/discoveryService'

const BASE_SIDEBAR_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/genres', label: 'Genres', icon: Compass, end: false },
  { to: '/history', label: 'History', icon: History, end: false },
  { to: '/watchlist', label: 'Watchlist', icon: Bookmark, end: false },
  { to: '/profile', label: 'Profile', icon: User, end: false },
]

export function RootLayout() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { user, profile, canManageContent, signOut } = useAuth()

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)

  const debouncedQuery = useDebounce(searchQuery, 250)

  const { data: suggestions = [] } = useQuery({
    queryKey: ['navbar-search-suggestions', debouncedQuery],
    queryFn: () => fetchSearchSuggestions(debouncedQuery),
    enabled: debouncedQuery.trim().length > 0,
  })

  const sidebarItems = canManageContent
    ? [...BASE_SIDEBAR_ITEMS, { to: '/admin', label: 'Admin', icon: ShieldCheck, end: false }]
    : BASE_SIDEBAR_ITEMS

  const displayName =
    profile?.display_name || user?.email?.split('@')[0] || 'Guest Viewer'

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false)
        setAvatarMenuOpen(false)
        setMobileSearchOpen(false)
        setSuggestionsOpen(false)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  function handleMenuClick() {
    if (window.innerWidth < 768) {
      setMobileDrawerOpen((prev) => !prev)
    } else {
      setSidebarCollapsed((prev) => !prev)
    }
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = searchQuery.trim()
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search')
    setMobileSearchOpen(false)
    setSuggestionsOpen(false)
  }

  function handleSuggestionClick(slug: string) {
    setSuggestionsOpen(false)
    setMobileSearchOpen(false)
    navigate(`/anime/${slug}`)
  }

  async function handleLogout() {
    setAvatarMenuOpen(false)
    try {
      await signOut()
      showToast('Logged out successfully.', 'success')
      navigate('/')
    } catch {
      showToast('Failed to log out.', 'error')
    }
  }

  return (
    <div className="relative min-h-screen bg-cream text-ink">
      {/* Ambient soft blurred peach and lavender blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-peach-blob blur-[90px] sm:h-[420px] sm:w-[420px]" />
        <div className="absolute -right-24 top-1/4 h-80 w-80 rounded-full bg-lavender-blob blur-[95px] sm:h-[460px] sm:w-[460px]" />
        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-peach-blob opacity-65 blur-[100px]" />
      </div>

      {/* Sticky Glass Navbar */}
      <header className="sticky top-0 z-30 border-b border-glass-border glass-surface-strong">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-2 px-3 sm:px-5">
          {mobileSearchOpen ? (
            <form
              onSubmit={handleSearchSubmit}
              className="relative flex w-full items-center gap-2 sm:hidden"
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSuggestionsOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setSuggestionsOpen(true)
                  }}
                  placeholder="Search anime..."
                  autoFocus
                  aria-label="Search anime"
                  className="h-10 w-full rounded-full glass-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted/75"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen(false)
                  setSuggestionsOpen(false)
                }}
                aria-label="Close search"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full glass-surface text-ink hover:bg-white/80 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              {suggestionsOpen && suggestions.length > 0 && (
                <div className="absolute left-0 right-12 top-12 z-40 rounded-[18px] glass-surface-strong p-1.5">
                  {suggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSuggestionClick(item.slug)}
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
            </form>
          ) : (
            <>
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleMenuClick}
                  aria-label="Toggle navigation menu"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-ink hover:bg-ink/8 glass-motion cursor-pointer"
                >
                  <Menu className="h-5 w-5" aria-hidden="true" />
                </button>

                <Link
                  to="/"
                  className="flex items-center gap-2 rounded-xl px-1.5 py-1 text-lg font-extrabold tracking-tight text-ink"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-[12px] bg-accent text-ink shadow-sm">
                    <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
                  </span>
                  <span>
                    Ani<span className="text-accent-text">Glass</span>
                  </span>
                </Link>
              </div>

              <form
                onSubmit={handleSearchSubmit}
                className="relative hidden flex-1 justify-center px-2 sm:flex"
              >
                <div className="relative w-full max-w-md lg:max-w-xl">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSuggestionsOpen(true)}
                    onBlur={() => {
                      window.setTimeout(() => setSuggestionsOpen(false), 150)
                    }}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      setSuggestionsOpen(true)
                    }}
                    placeholder="Search anime, genres, or episodes..."
                    aria-label="Search anime"
                    className="h-10 w-full rounded-full glass-surface pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted/75 glass-motion focus:bg-white/85"
                  />

                  {suggestionsOpen && suggestions.length > 0 && (
                    <div className="absolute inset-x-0 top-12 z-40 rounded-[18px] glass-surface-strong p-1.5">
                      {suggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleSuggestionClick(item.slug)}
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
              </form>

              <div className="relative flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen(true)}
                  aria-label="Open search"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-ink hover:bg-ink/8 glass-motion sm:hidden cursor-pointer"
                >
                  <Search className="h-5 w-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    showToast('No new episode notifications yet.', 'info')
                  }
                  aria-label="Notifications"
                  className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink hover:bg-ink/8 glass-motion cursor-pointer"
                >
                  <Bell className="h-5 w-5" aria-hidden="true" />
                  <span
                    aria-hidden="true"
                    className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-accent"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setAvatarMenuOpen((prev) => !prev)}
                  aria-expanded={avatarMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Open account menu"
                  className="rounded-full p-0.5 hover:bg-ink/6 glass-motion cursor-pointer"
                >
                  <Avatar
                    src={profile?.avatar_url}
                    name={displayName}
                    size="sm"
                  />
                </button>

                {avatarMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-12 z-40 w-56 rounded-[18px] glass-surface-strong p-2"
                  >
                    {user ? (
                      <>
                        <div className="border-b border-ink/10 px-3 py-2 mb-1">
                          <p className="truncate text-sm font-bold text-ink">
                            {displayName}
                          </p>
                          <p className="truncate text-xs text-ink-muted">
                            {user.email}
                          </p>
                        </div>
                        <Link
                          role="menuitem"
                          to="/profile"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="block rounded-xl px-3 py-2 text-sm font-medium text-ink hover:bg-ink/8"
                        >
                          Profile
                        </Link>
                        {canManageContent && (
                          <Link
                            role="menuitem"
                            to="/admin"
                            onClick={() => setAvatarMenuOpen(false)}
                            className="block rounded-xl px-3 py-2 text-sm font-semibold text-accent-text hover:bg-accent/10"
                          >
                            Admin Panel
                          </Link>
                        )}
                        <button
                          role="menuitem"
                          type="button"
                          onClick={handleLogout}
                          className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <LogOut className="h-4 w-4" aria-hidden="true" />
                          Log out
                        </button>
                      </>
                    ) : (
                      <>
                        <Link
                          role="menuitem"
                          to="/login"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="block rounded-xl px-3 py-2 text-sm font-medium text-ink hover:bg-ink/8"
                        >
                          Log in
                        </Link>
                        <Link
                          role="menuitem"
                          to="/signup"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="block rounded-xl px-3 py-2 text-sm font-semibold text-accent-text hover:bg-accent/10"
                        >
                          Sign up
                        </Link>
                      </>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {/* Mobile Drawer Sidebar */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation drawer"
        >
          <div
            className="fixed inset-0 bg-ink/25 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-64 flex-col glass-surface-strong p-4">
            <div className="flex items-center justify-between pb-4 border-b border-glass-border">
              <span className="text-base font-extrabold text-ink">
                Ani<span className="text-accent-text">Glass</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation drawer"
                className="rounded-xl p-1.5 text-ink-muted hover:bg-ink/8 hover:text-ink cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Drawer navigation" className="mt-4 flex flex-col gap-1.5">
              {sidebarItems.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileDrawerOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-[16px] px-3.5 py-2.5 text-sm font-semibold glass-motion ${
                      isActive
                        ? 'bg-accent text-ink shadow-sm'
                        : 'text-ink hover:bg-white/70'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Shell */}
      <div className="relative z-10 mx-auto flex max-w-[1600px]">
        <aside
          aria-label="Sidebar navigation"
          className={`hidden md:flex shrink-0 flex-col gap-1.5 sticky top-16 h-[calc(100vh-4rem)] p-3 glass-motion ${
            sidebarCollapsed ? 'w-[76px]' : 'w-56'
          }`}
        >
          {sidebarItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={sidebarCollapsed ? label : undefined}
              className={({ isActive }) =>
                `flex items-center rounded-[16px] py-2.5 text-sm font-semibold glass-motion ${
                  sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
                } ${
                  isActive
                    ? 'bg-accent text-ink shadow-[0_6px_18px_rgba(232,137,90,0.28)]'
                    : 'text-ink hover:glass-surface'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </aside>

        <main className="min-w-0 flex-1 px-3 py-5 pb-24 sm:px-5 md:py-6 md:pb-10">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-glass-border glass-surface-strong md:hidden"
      >
        <div className="grid grid-cols-5 px-1 py-1.5">
          {BASE_SIDEBAR_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold glass-motion ${
                  isActive ? 'text-accent-text' : 'text-ink-muted hover:text-ink'
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
