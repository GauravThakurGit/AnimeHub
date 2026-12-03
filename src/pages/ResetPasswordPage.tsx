import { zodResolver } from '@hookform/resolvers/zod'
import { Lock } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Button, GlassCard, Input, useToast } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const resetSchema = z
  .object({
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(6, 'Confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

type ResetFormValues = z.infer<typeof resetSchema>

export function ResetPasswordPage() {
  useDocumentTitle('Set New Password')
  const navigate = useNavigate()
  const { updatePassword } = useAuth()
  const { showToast } = useToast()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetFormValues>({
    resolver: zodResolver(resetSchema),
  })

  async function onSubmit(values: ResetFormValues) {
    setFormError(null)
    try {
      await updatePassword(values.password)
      showToast('Password updated! You can now continue.', 'success')
      navigate('/', { replace: true })
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to update password.',
      )
    }
  }

  return (
    <div className="mx-auto max-w-md py-4">
      <GlassCard strong padding="lg">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          Choose a new password
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Enter your new password below.
        </p>

        {formError && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-300 bg-red-50/90 px-4 py-3 text-xs font-medium text-red-800"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 6 characters"
            leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
            error={errors.password?.message}
            {...register('password')}
          />

          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat new password"
            leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <Button type="submit" loading={isSubmitting} className="w-full">
            Update password
          </Button>
        </form>
      </GlassCard>
    </div>
  )
}
