import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, Mail } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Button, GlassCard, Input, useToast } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export function LoginPage() {
  useDocumentTitle('Log In')
  const navigate = useNavigate()
  const location = useLocation()
  const { signInWithEmail, signInWithGoogle } = useAuth()
  const { showToast } = useToast()
  const [formError, setFormError] = useState<string | null>(null)
  const [googleLoading, setGoogleLoading] = useState(false)

  const redirectTo =
    (location.state as { from?: string } | null)?.from ?? '/'

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  })

  async function onSubmit(values: LoginFormValues) {
    setFormError(null)
    try {
      await signInWithEmail(values.email, values.password)
      showToast('Welcome back!', 'success')
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to sign in. Please try again.',
      )
    }
  }

  async function handleGoogleLogin() {
    setFormError(null)
    setGoogleLoading(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Google sign-in failed.',
      )
      setGoogleLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-md py-4">
      <GlassCard strong padding="lg">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          Welcome back
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Log in to continue watching and sync your watchlist.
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
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
            error={errors.email?.message}
            {...register('email')}
          />

          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
            error={errors.password?.message}
            {...register('password')}
          />

          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-accent-text hover:underline"
            >
              Forgot password?
            </Link>
          </div>

          <Button type="submit" loading={isSubmitting} className="w-full">
            Log in
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-ink/10" />
          <span className="text-xs font-medium text-ink-muted">or</span>
          <div className="h-px flex-1 bg-ink/10" />
        </div>

        <Button
          variant="secondary"
          onClick={handleGoogleLogin}
          loading={googleLoading}
          className="w-full"
        >
          Continue with Google
        </Button>

        <p className="mt-5 text-center text-xs text-ink-muted">
          New to AniGlass?{' '}
          <Link to="/signup" className="font-semibold text-accent-text hover:underline">
            Create an account
          </Link>
        </p>
      </GlassCard>
    </div>
  )
}
