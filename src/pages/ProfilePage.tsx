import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, Check, Lock, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AvatarCropModal } from '../components/AvatarCropModal'
import {
  Avatar,
  Button,
  Chip,
  ErrorState,
  GlassCard,
  Input,
  Modal,
  Skeleton,
  useToast,
} from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { fetchPublishedGenres } from '../services/discoveryService'
import {
  deleteOwnAccount,
  fetchFavoriteGenreIds,
  removeOldProfileImage,
  saveProfileSettings,
  uploadUserImage,
  validateProfileImage,
} from '../services/profileService'
import type { AccentColor } from '../types/database'

const ACCENT_OPTIONS: { id: AccentColor; label: string; swatch: string }[] = [
  { id: 'peach', label: 'Peach', swatch: '#E8895A' },
  { id: 'lavender', label: 'Lavender', swatch: '#B8A4E3' },
  { id: 'mint', label: 'Mint', swatch: '#7CC5A2' },
  { id: 'sky', label: 'Sky', swatch: '#7AB8E5' },
  { id: 'rose', label: 'Rose', swatch: '#E58BA5' },
]

export function ProfilePage() {
  useDocumentTitle('Profile & Settings')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { user, profile, refreshProfile, updatePassword, signOut } = useAuth()

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [accentColor, setAccentColor] = useState<AccentColor>(
    profile?.accent_color ?? 'peach',
  )
  const [autoplay, setAutoplay] = useState(profile?.autoplay ?? true)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    profile?.avatar_url ?? null,
  )
  const [bannerUrl, setBannerUrl] = useState<string | null>(
    profile?.banner_url ?? null,
  )
  const [selectedGenres, setSelectedGenres] = useState<string[]>([])
  const [genresInitialized, setGenresInitialized] = useState(false)

  const [cropFile, setCropFile] = useState<File | null>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [uploadingBanner, setUploadingBanner] = useState(false)

  // Password change state
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)

  // Delete account modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)

  // Sync form state when profile loads
  const [syncedProfileId, setSyncedProfileId] = useState<string | null>(null)
  if (profile && profile.id !== syncedProfileId) {
    setSyncedProfileId(profile.id)
    setDisplayName(profile.display_name)
    setBio(profile.bio)
    setAccentColor(profile.accent_color)
    setAutoplay(profile.autoplay)
    setAvatarUrl(profile.avatar_url)
    setBannerUrl(profile.banner_url)
  }

  // Live preview of selected accent color
  useEffect(() => {
    document.documentElement.dataset.accent = accentColor
  }, [accentColor])

  const genresQuery = useQuery({
    queryKey: ['public-genres'],
    queryFn: fetchPublishedGenres,
  })

  const favGenresQuery = useQuery({
    queryKey: ['user-favorite-genres', user?.id],
    queryFn: () => fetchFavoriteGenreIds(user!.id),
    enabled: Boolean(user?.id),
  })

  if (favGenresQuery.data && !genresInitialized) {
    setGenresInitialized(true)
    setSelectedGenres(favGenresQuery.data)
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      saveProfileSettings({
        userId: user!.id,
        displayName,
        bio,
        accentColor,
        autoplay,
        avatarUrl,
        bannerUrl,
        favoriteGenreIds: selectedGenres,
      }),
    onSuccess: async () => {
      await refreshProfile()
      void queryClient.invalidateQueries({ queryKey: ['user-favorite-genres', user?.id] })
      void queryClient.invalidateQueries({ queryKey: ['home-recommended', user?.id] })
      showToast('Profile settings saved.', 'success')
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Failed to save profile.', 'error')
    },
  })

  async function handleAvatarCropped(
    blob: Blob,
    extension: string,
    contentType: string,
  ) {
    if (!user) return
    setCropFile(null)
    setUploadingAvatar(true)
    const previousUrl = avatarUrl
    try {
      const nextUrl = await uploadUserImage({
        bucket: 'avatars',
        userId: user.id,
        blob,
        extension,
        contentType,
      })
      setAvatarUrl(nextUrl)
      await saveProfileSettings({
        userId: user.id,
        displayName: displayName || profile?.display_name || 'Viewer',
        bio,
        accentColor,
        autoplay,
        avatarUrl: nextUrl,
        bannerUrl,
        favoriteGenreIds: selectedGenres,
      })
      await removeOldProfileImage('avatars', previousUrl)
      await refreshProfile()
      showToast('Avatar updated.', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Avatar upload failed.', 'error')
    } finally {
      setUploadingAvatar(false)
    }
  }

  async function handleBannerUpload(file: File | null) {
    if (!file || !user) return
    const validationErr = validateProfileImage(file)
    if (validationErr) {
      showToast(validationErr, 'error')
      return
    }
    setUploadingBanner(true)
    const previousUrl = bannerUrl
    try {
      const ext = file.name.split('.').pop() || 'jpg'
      const nextUrl = await uploadUserImage({
        bucket: 'banners',
        userId: user.id,
        blob: file,
        extension: ext,
        contentType: file.type,
      })
      setBannerUrl(nextUrl)
      await saveProfileSettings({
        userId: user.id,
        displayName: displayName || profile?.display_name || 'Viewer',
        bio,
        accentColor,
        autoplay,
        avatarUrl,
        bannerUrl: nextUrl,
        favoriteGenreIds: selectedGenres,
      })
      await removeOldProfileImage('banners', previousUrl)
      await refreshProfile()
      showToast('Banner updated.', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Banner upload failed.', 'error')
    } finally {
      setUploadingBanner(false)
    }
  }

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault()
    if (newPassword.length < 6) {
      showToast('Password must be at least 6 characters.', 'error')
      return
    }
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match.', 'error')
      return
    }
    setPasswordSaving(true)
    try {
      await updatePassword(newPassword)
      setNewPassword('')
      setConfirmPassword('')
      showToast('Password updated.', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update password.', 'error')
    } finally {
      setPasswordSaving(false)
    }
  }

  async function handleDeleteAccount() {
    if (deleteConfirmText !== 'DELETE') return
    setDeletingAccount(true)
    try {
      await deleteOwnAccount()
      await signOut()
      showToast('Your account has been deleted.', 'info')
      navigate('/', { replace: true })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete account.', 'error')
    } finally {
      setDeletingAccount(false)
    }
  }

  if (!profile) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (genresQuery.isError) {
    return <ErrorState onRetry={() => genresQuery.refetch()} />
  }

  const providers = (user?.app_metadata?.providers as string[] | undefined) ?? []
  const hasEmailProvider =
    providers.includes('email') ||
    Boolean(user?.identities?.some((i) => i.provider === 'email'))

  const genres = genresQuery.data ?? []

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Banner & Avatar Header */}
      <GlassCard padding="none" className="overflow-hidden">
        <div className="relative h-36 w-full bg-gradient-to-r from-peach-blob to-lavender-blob sm:h-48">
          {bannerUrl && (
            <img
              src={bannerUrl}
              alt="Profile banner"
              className="h-full w-full object-cover"
            />
          )}
          <label className="absolute right-3 bottom-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full glass-surface-strong px-3 py-1.5 text-xs font-semibold text-ink hover:bg-white/90">
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{uploadingBanner ? 'Uploading...' : 'Change Banner'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadingBanner}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null
                e.target.value = ''
                void handleBannerUpload(file)
              }}
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end">
          <div className="relative -mt-14 w-fit shrink-0 sm:-mt-16">
            <Avatar src={avatarUrl} name={displayName} size="xl" />
            <label className="absolute -right-1 -bottom-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-accent text-ink shadow-md hover:bg-accent-hover">
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Change avatar</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingAvatar}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  e.target.value = ''
                  if (!file) return
                  const err = validateProfileImage(file)
                  if (err) {
                    showToast(err, 'error')
                    return
                  }
                  setCropFile(file)
                }}
              />
            </label>
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold text-ink sm:text-2xl">
              {displayName || 'Viewer'}
            </h1>
            <p className="truncate text-xs text-ink-muted">{user?.email}</p>
          </div>
        </div>
      </GlassCard>

      {/* Profile Settings Form */}
      <GlassCard>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            saveMutation.mutate()
          }}
          className="space-y-5"
        >
          <h2 className="text-lg font-extrabold text-ink">Profile Preferences</h2>

          <Input
            label={`Display name (${displayName.length}/40)`}
            maxLength={40}
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />

          <div>
            <label className="block text-sm font-medium text-ink mb-1.5">
              Bio ({bio.length}/160)
            </label>
            <textarea
              rows={3}
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell others what anime you enjoy..."
              className="w-full rounded-[16px] glass-surface p-3 text-sm text-ink placeholder:text-ink-muted/75"
            />
          </div>

          {/* Accent Colour */}
          <div>
            <p className="text-sm font-medium text-ink mb-2">Accent colour</p>
            <div className="flex flex-wrap gap-2.5">
              {ACCENT_OPTIONS.map((option) => {
                const selected = accentColor === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setAccentColor(option.id)}
                    aria-pressed={selected}
                    className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold glass-motion cursor-pointer ${
                      selected
                        ? 'glass-surface-strong ring-2 ring-ink'
                        : 'glass-surface hover:bg-white/80'
                    }`}
                  >
                    <span
                      className="flex h-4 w-4 items-center justify-center rounded-full text-ink"
                      style={{ backgroundColor: option.swatch }}
                    >
                      {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                    </span>
                    <span className="text-ink">{option.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Favourite Genres */}
          {genres.length > 0 && (
            <div>
              <p className="text-sm font-medium text-ink mb-2">
                Favourite genres (personalizes your Home recommendations)
              </p>
              <div className="flex flex-wrap gap-2">
                {genres.map((g) => {
                  const active = selectedGenres.includes(g.id)
                  return (
                    <Chip
                      key={g.id}
                      active={active}
                      onClick={() =>
                        setSelectedGenres((prev) =>
                          active ? prev.filter((id) => id !== g.id) : [...prev, g.id],
                        )
                      }
                    >
                      {g.name}
                    </Chip>
                  )
                })}
              </div>
            </div>
          )}

          {/* Autoplay Toggle */}
          <label className="flex items-center justify-between gap-4 rounded-2xl bg-white/45 px-4 py-3 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-ink">Autoplay next episode</p>
              <p className="text-xs text-ink-muted">
                Automatically start the 5-second countdown when an episode ends.
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoplay}
              onChange={(e) => setAutoplay(e.target.checked)}
              className="h-5 w-5 accent-[var(--color-accent)]"
            />
          </label>

          <div className="flex justify-end">
            <Button type="submit" loading={saveMutation.isPending}>
              Save Profile
            </Button>
          </div>
        </form>
      </GlassCard>

      {/* Account Security */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <GlassCard className="space-y-4">
          <h2 className="text-base font-extrabold text-ink">Change Password</h2>
          {!hasEmailProvider ? (
            <p className="text-sm text-ink-muted">
              Your account signs in with Google. Password management is handled through
              your Google Account settings.
            </p>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-3">
              <Input
                label="New password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              />
              <Input
                label="Confirm password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              />
              <Button type="submit" variant="secondary" loading={passwordSaving}>
                Update Password
              </Button>
            </form>
          )}
        </GlassCard>

        <GlassCard className="space-y-4 border-red-200/80">
          <h2 className="text-base font-extrabold text-red-900">Danger Zone</h2>
          <p className="text-sm text-ink-muted">
            Permanently delete your account, profile, watch history, watchlist, and
            uploaded avatar/banner files.
          </p>
          <Button
            variant="danger"
            onClick={() => {
              setDeleteConfirmText('')
              setDeleteModalOpen(true)
            }}
            leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
          >
            Delete Account
          </Button>
        </GlassCard>
      </div>

      {/* Avatar Crop Modal */}
      <AvatarCropModal
        file={cropFile}
        onCancel={() => setCropFile(null)}
        onConfirm={(blob, ext, type) => void handleAvatarCropped(blob, ext, type)}
      />

      {/* Delete Account Confirmation Modal */}
      <Modal
        open={deleteModalOpen}
        onClose={() => !deletingAccount && setDeleteModalOpen(false)}
        title="Delete Your Account?"
        description="This action cannot be undone. Type DELETE to confirm."
        size="sm"
      >
        <div className="space-y-4">
          <Input
            label="Type DELETE to confirm"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="DELETE"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setDeleteModalOpen(false)}
              disabled={deletingAccount}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleteConfirmText !== 'DELETE'}
              loading={deletingAccount}
              onClick={() => void handleDeleteAccount()}
            >
              Permanently Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
