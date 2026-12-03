import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Edit2, Eye, EyeOff, Plus, Search, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { slugify } from '../../lib/uploadConfig'
import {
  deleteAnimeAndFiles,
  fetchAdminAnimeList,
  fetchGenres,
  saveAnime,
  toggleAnimePublish,
  type AdminAnimeRow,
} from '../../services/adminService'
import {
  extractStoragePathFromPublicUrl,
  removeStorageFiles,
  uploadPosterImage,
  validateImageFile,
} from '../../services/tusUploadService'
import type { AnimeStatus } from '../../types/database'
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  GlassCard,
  Input,
  Modal,
  Select,
  Skeleton,
  useToast,
} from '../ui'

export function AdminAnimeTab() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingAnime, setEditingAnime] = useState<AdminAnimeRow | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminAnimeRow | null>(null)

  // Form state
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [description, setDescription] = useState('')
  const [releaseYear, setReleaseYear] = useState(() => String(new Date().getFullYear()))
  const [language, setLanguage] = useState('Japanese')
  const [status, setStatus] = useState<AnimeStatus>('ongoing')
  const [isPublished, setIsPublished] = useState(false)
  const [selectedGenres, setSelectedGenres] = useState<string[]>([])
  const [posterFile, setPosterFile] = useState<File | null>(null)
  const [bannerFile, setBannerFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  const { data: animeList = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-anime'],
    queryFn: fetchAdminAnimeList,
  })

  const { data: genres = [] } = useQuery({
    queryKey: ['admin-genres'],
    queryFn: fetchGenres,
  })

  const publishMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: boolean }) =>
      toggleAnimePublish(id, next),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-anime'] })
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      showToast('Publish status updated.', 'success')
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (anime: AdminAnimeRow) => deleteAnimeAndFiles(anime),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-anime'] })
      queryClient.invalidateQueries({ queryKey: ['admin-episodes'] })
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      showToast('Anime and associated files deleted.', 'success')
      setDeleteTarget(null)
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error')
    },
  })

  function openCreateModal() {
    setEditingAnime(null)
    setTitle('')
    setSlug('')
    setDescription('')
    setReleaseYear(String(new Date().getFullYear()))
    setLanguage('Japanese')
    setStatus('ongoing')
    setIsPublished(false)
    setSelectedGenres([])
    setPosterFile(null)
    setBannerFile(null)
    setModalOpen(true)
  }

  function openEditModal(anime: AdminAnimeRow) {
    setEditingAnime(anime)
    setTitle(anime.title)
    setSlug(anime.slug)
    setDescription(anime.description)
    setReleaseYear(anime.release_year ? String(anime.release_year) : '')
    setLanguage(anime.language)
    setStatus(anime.status)
    setIsPublished(anime.is_published)
    setSelectedGenres(anime.genre_ids)
    setPosterFile(null)
    setBannerFile(null)
    setModalOpen(true)
  }

  function toggleGenre(genreId: string) {
    setSelectedGenres((prev) =>
      prev.includes(genreId) ? prev.filter((g) => g !== genreId) : [...prev, genreId],
    )
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) {
      showToast('Title is required.', 'error')
      return
    }

    if (posterFile) {
      const err = validateImageFile(posterFile)
      if (err) {
        showToast(err, 'error')
        return
      }
    }
    if (bannerFile) {
      const err = validateImageFile(bannerFile)
      if (err) {
        showToast(err, 'error')
        return
      }
    }

    setSaving(true)
    const uploadedPaths: string[] = []

    try {
      const baseSlug = slugify(slug || title) || `anime-${Date.now()}`
      let thumbnailUrl = editingAnime?.thumbnail_url ?? null
      let bannerUrl = editingAnime?.banner_url ?? null

      if (posterFile) {
        const ext = posterFile.name.split('.').pop() || 'jpg'
        const uploaded = await uploadPosterImage(
          posterFile,
          `anime/${baseSlug}-poster-${Date.now()}.${ext}`,
        )
        uploadedPaths.push(uploaded.objectPath)
        thumbnailUrl = uploaded.publicUrl
      }

      if (bannerFile) {
        const ext = bannerFile.name.split('.').pop() || 'jpg'
        const uploaded = await uploadPosterImage(
          bannerFile,
          `anime/${baseSlug}-banner-${Date.now()}.${ext}`,
        )
        uploadedPaths.push(uploaded.objectPath)
        bannerUrl = uploaded.publicUrl
      }

      await saveAnime({
        id: editingAnime?.id,
        title: title.trim(),
        slug: baseSlug,
        description: description.trim(),
        thumbnail_url: thumbnailUrl,
        banner_url: bannerUrl,
        release_year: releaseYear ? Number(releaseYear) : null,
        language: language.trim() || 'Japanese',
        status,
        is_published: isPublished,
        genre_ids: selectedGenres,
      })

      // Clean up replaced old images after DB save succeeds
      if (posterFile && editingAnime?.thumbnail_url) {
        await removeStorageFiles('posters', [
          extractStoragePathFromPublicUrl(editingAnime.thumbnail_url, 'posters'),
        ])
      }
      if (bannerFile && editingAnime?.banner_url) {
        await removeStorageFiles('posters', [
          extractStoragePathFromPublicUrl(editingAnime.banner_url, 'posters'),
        ])
      }

      queryClient.invalidateQueries({ queryKey: ['admin-anime'] })
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      showToast(editingAnime ? 'Anime updated.' : 'Anime created.', 'success')
      setModalOpen(false)
    } catch (err) {
      await removeStorageFiles('posters', uploadedPaths)
      showToast(err instanceof Error ? err.message : 'Failed to save anime.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const filtered = animeList.filter((a) =>
    a.title.toLowerCase().includes(search.trim().toLowerCase()),
  )

  if (isLoading) {
    return (
      <GlassCard className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </GlassCard>
    )
  }

  if (isError) {
    return <ErrorState onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <Input
            placeholder="Search anime..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
        <Button
          onClick={openCreateModal}
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
        >
          Add Anime
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No anime found"
          description="Add a new anime series or adjust your search."
        />
      ) : (
        <GlassCard padding="none" className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink/10 text-xs uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-3">Series</th>
                <th className="px-4 py-3 hidden sm:table-cell">Year</th>
                <th className="px-4 py-3 hidden md:table-cell">Status</th>
                <th className="px-4 py-3">Visibility</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {filtered.map((anime) => (
                <tr key={anime.id} className="hover:bg-white/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {anime.thumbnail_url ? (
                        <img
                          src={anime.thumbnail_url}
                          alt={anime.title}
                          className="h-12 w-9 rounded-lg object-cover shrink-0 bg-ink/10"
                        />
                      ) : (
                        <div className="h-12 w-9 rounded-lg bg-ink/10 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-ink truncate max-w-[180px] sm:max-w-xs">
                          {anime.title}
                        </p>
                        <p className="text-xs text-ink-muted font-mono truncate">
                          /{anime.slug}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell text-ink-muted">
                    {anime.release_year ?? '—'}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell capitalize text-ink-muted">
                    {anime.status}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        publishMutation.mutate({
                          id: anime.id,
                          next: !anime.is_published,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        anime.is_published
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-ink/10 text-ink-muted'
                      }`}
                    >
                      {anime.is_published ? (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Published
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Draft
                        </>
                      )}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditModal(anime)}
                        aria-label={`Edit ${anime.title}`}
                      >
                        <Edit2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(anime)}
                        aria-label={`Delete ${anime.title}`}
                        className="text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingAnime ? 'Edit Anime' : 'Add Anime'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (!editingAnime) setSlug(slugify(e.target.value))
              }}
              required
            />
            <Input
              label="Slug"
              value={slug}
              onChange={(e) => setSlug(slugify(e.target.value))}
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1.5">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-[16px] glass-surface p-3 text-sm text-ink"
              placeholder="Synopsis..."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Release year"
              type="number"
              value={releaseYear}
              onChange={(e) => setReleaseYear(e.target.value)}
            />
            <Input
              label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as AnimeStatus)}
              options={[
                { value: 'ongoing', label: 'Ongoing' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
          </div>

          {genres.length > 0 && (
            <div>
              <p className="text-sm font-medium text-ink mb-2">Genres</p>
              <div className="flex flex-wrap gap-2">
                {genres.map((g) => (
                  <Chip
                    key={g.id}
                    active={selectedGenres.includes(g.id)}
                    onClick={() => toggleGenre(g.id)}
                  >
                    {g.name}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-ink mb-1">
                Poster (JPG/PNG/WebP, max 5 MB)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setPosterFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-ink-muted file:mr-3 file:rounded-xl file:border-0 file:bg-accent/20 file:px-3 file:py-1.5 file:font-semibold file:text-ink"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink mb-1">
                Banner (JPG/PNG/WebP, max 5 MB)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setBannerFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-ink-muted file:mr-3 file:rounded-xl file:border-0 file:bg-accent/20 file:px-3 file:py-1.5 file:font-semibold file:text-ink"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4 accent-[#E8895A]"
            />
            Publish immediately
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingAnime ? 'Save Changes' : 'Create Anime'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleteMutation.isPending && setDeleteTarget(null)}
        title="Delete Anime?"
        description="This deletes the anime, all its episodes, and all stored video/poster files permanently."
        size="sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            variant="secondary"
            onClick={() => setDeleteTarget(null)}
            disabled={deleteMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleteMutation.isPending}
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
          >
            Delete Everything
          </Button>
        </div>
      </Modal>
    </div>
  )
}
