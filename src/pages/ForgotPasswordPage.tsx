import { zodResolver } from '@hookform/resolvers/zod'
import { Mail } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { Button, GlassCard, Input, useToast } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address'),
})

type ForgotFormValues = z.infer<typeof forgotSchema>

export function ForgotPasswordPage() {
  useDocumentTitle('Forgot Password')
  const { sendPasswordReset } = useAuth()
  const { showToast } = useToast()
  const [sent, setSent] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
  })

  async function onSubmit(values: ForgotFormValues) {
    setFormError(null)
    try {
      await sendPasswordReset(values.email)
      setSent(true)
      showToast('Password reset link sent.', 'success')
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to send reset email.',
      )
    }
  }

  return (
    <div className="mx-auto max-w-md py-4">
      <GlassCard strong padding="lg">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          Reset password
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Enter your account email and we will send a password reset link.
        </p>

        {formError && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-300 bg-red-50/90 px-4 py-3 text-xs font-medium text-red-800"
          >
            {formError}
          </div>
        )}

        {sent ? (
          <div className="mt-5 space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 text-sm text-emerald-900">
            <p className="font-semibold">Check your inbox</p>
            <p className="text-xs">
              If an account exists for that email, a reset link is on its way.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
              error={errors.email?.message}
              {...register('email')}
            />
            <Button type="submit" loading={isSubmitting} className="w-full">
              Send reset link
            </Button>
          </form>
        )}

        <p className="mt-5 text-center text-xs text-ink-muted">
          Remembered your password?{' '}
          <Link to="/login" className="font-semibold text-accent-text hover:underline">
            Back to log in
          </Link>
        </p>
      </GlassCard>
    </div>
  )
}
