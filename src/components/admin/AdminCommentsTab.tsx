import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageSquare, Trash2 } from 'lucide-react'
import { useState } from 'react'
import {
  deleteAdminComment,
  fetchAdminComments,
  type AdminCommentRow,
} from '../../services/adminService'
import {
  Button,
  EmptyState,
  ErrorState,
  GlassCard,
  Modal,
  Skeleton,
  useToast,
} from '../ui'

export function AdminCommentsTab() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [deleteTarget, setDeleteTarget] = useState<AdminCommentRow | null>(null)

  const { data: comments = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-comments'],
    queryFn: fetchAdminComments,
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAdminComment(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-comments'] })
      setDeleteTarget(null)
      showToast('Comment deleted.', 'success')
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error')
    },
  })

  if (isLoading) {
    return (
      <GlassCard className="space-y-3">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </GlassCard>
    )
  }

  if (isError) {
    return <ErrorState onRetry={() => refetch()} />
  }

  if (comments.length === 0) {
    return (
      <EmptyState
        icon={<MessageSquare className="h-6 w-6" aria-hidden="true" />}
        title="No comments to moderate"
        description="User comments on episodes will appear here."
      />
    )
  }

  return (
    <div className="space-y-3">
      <GlassCard padding="none" className="divide-y divide-ink/10">
        {comments.map((comment) => (
          <div
            key={comment.id}
            className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold text-ink-muted">
                {comment.anime_title ?? 'Anime'} — {comment.episode_title ?? 'Episode'} •{' '}
                {new Date(comment.created_at).toLocaleString()}
              </p>
              <p className="text-sm text-ink break-words">{comment.body}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteTarget(comment)}
              aria-label="Delete comment"
              className="shrink-0 self-end text-red-700 hover:bg-red-50 sm:self-start"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ))}
      </GlassCard>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Comment?"
        description="This permanently removes the comment."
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
