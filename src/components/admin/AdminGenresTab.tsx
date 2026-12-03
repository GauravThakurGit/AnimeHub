import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Edit2, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  createGenre,
  deleteGenre,
  fetchGenres,
  renameGenre,
} from '../../services/adminService'
import type { Genre } from '../../types/database'
import {
  Button,
  EmptyState,
  ErrorState,
  GlassCard,
  Input,
  Modal,
  Skeleton,
  useToast,
} from '../ui'

export function AdminGenresTab() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState<Genre | null>(null)
  const [editName, setEditName] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Genre | null>(null)

  const { data: genres = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-genres'],
    queryFn: fetchGenres,
  })

  const createMutation = useMutation({
    mutationFn: (name: string) => createGenre(name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-genres'] })
      setNewName('')
      showToast('Genre added.', 'success')
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Failed to add genre.', 'error')
    },
  })

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => renameGenre(id, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-genres'] })
      setEditing(null)
      showToast('Genre renamed.', 'success')
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Failed to rename genre.', 'error')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteGenre(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-genres'] })
      setDeleteTarget(null)
      showToast('Genre deleted.', 'success')
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Failed to delete genre.', 'error')
    },
  })

  function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (!newName.trim()) return
    createMutation.mutate(newName)
  }

  function handleRename(event: FormEvent) {
    event.preventDefault()
    if (!editing || !editName.trim()) return
    renameMutation.mutate({ id: editing.id, name: editName })
  }

  if (isLoading) {
    return (
      <GlassCard className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-12 w-full" />
      </GlassCard>
    )
  }

  if (isError) {
    return <ErrorState onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-4">
      <GlassCard>
        <form onSubmit={handleCreate} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 max-w-sm">
            <Input
              label="New genre"
              placeholder="e.g. Action"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
          </div>
          <Button
            type="submit"
            loading={createMutation.isPending}
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            Add Genre
          </Button>
        </form>
      </GlassCard>

      {genres.length === 0 ? (
        <EmptyState
          title="No genres yet"
          description="Add genres above so you can tag anime series."
        />
      ) : (
        <GlassCard padding="none" className="divide-y divide-ink/10">
          {genres.map((genre) => (
            <div
              key={genre.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div>
                <p className="text-sm font-bold text-ink">{genre.name}</p>
                <p className="text-xs font-mono text-ink-muted">/{genre.slug}</p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditing(genre)
                    setEditName(genre.name)
                  }}
                  aria-label={`Rename ${genre.name}`}
                >
                  <Edit2 className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeleteTarget(genre)}
                  aria-label={`Delete ${genre.name}`}
                  className="text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}
        </GlassCard>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Rename Genre"
        size="sm"
      >
        <form onSubmit={handleRename} className="space-y-4">
          <Input
            label="Genre name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={renameMutation.isPending}>
              Save
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Genre?"
        description={`Remove "${deleteTarget?.name}" from all anime?`}
        size="sm"
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleteMutation.isPending}
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  )
}
