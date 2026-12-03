import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, Mail, User } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Button, GlassCard, Input, useToast } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const signupSchema = z
  .object({
    displayName: z.string().min(2, 'Display name must be at least 2 characters').max(50),
    email: z.string().email('Enter a valid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(6, 'Confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

type SignupFormValues = z.infer<typeof signupSchema>

export function SignupPage() {
  useDocumentTitle('Sign Up')
  const navigate = useNavigate()
  const { signUpWithEmail, signInWithGoogle } = useAuth()
  const { showToast } = useToast()
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmationSent, setConfirmationSent] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
  })

  async function onSubmit(values: SignupFormValues) {
    setFormError(null)
    try {
      const { needsEmailConfirmation } = await signUpWithEmail(
        values.email,
        values.password,
        values.displayName,
      )
      if (needsEmailConfirmation) {
        setConfirmationSent(true)
        showToast('Check your email to confirm your account.', 'info')
      } else {
        showToast('Account created!', 'success')
        navigate('/', { replace: true })
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to create account.',
      )
    }
  }

  async function handleGoogleSignup() {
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
          Create your account
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Save your watchlist, track watch history, and join episode discussions.
        </p>

        {formError && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-300 bg-red-50/90 px-4 py-3 text-xs font-medium text-red-800"
          >
            {formError}
          </div>
        )}

        {confirmationSent ? (
          <div className="mt-5 space-y-4 rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 text-sm text-emerald-900">
            <p className="font-semibold">Confirmation email sent</p>
            <p className="text-xs">
              Open the verification link in your inbox, then log in to your account.
            </p>
            <Link
              to="/login"
              className="inline-block text-xs font-semibold text-accent-text hover:underline"
            >
              Go to login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
            <Input
              label="Display name"
              type="text"
              autoComplete="name"
              placeholder="Sora"
              leftIcon={<User className="h-4 w-4" aria-hidden="true" />}
              error={errors.displayName?.message}
              {...register('displayName')}
            />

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
              autoComplete="new-password"
              placeholder="At least 6 characters"
              leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              error={errors.password?.message}
              {...register('password')}
            />

            <Input
              label="Confirm password"
              type="password"
              autoComplete="new-password"
              placeholder="Repeat password"
              leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />

            <Button type="submit" loading={isSubmitting} className="w-full">
              Sign up
            </Button>
          </form>
        )}

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-ink/10" />
          <span className="text-xs font-medium text-ink-muted">or</span>
          <div className="h-px flex-1 bg-ink/10" />
        </div>

        <Button
          variant="secondary"
          onClick={handleGoogleSignup}
          loading={googleLoading}
          className="w-full"
        >
          Continue with Google
        </Button>

        <p className="mt-5 text-center text-xs text-ink-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-accent-text hover:underline">
            Log in
          </Link>
        </p>
      </GlassCard>
    </div>
  )
}
