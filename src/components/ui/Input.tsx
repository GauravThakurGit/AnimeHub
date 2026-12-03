import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  hint?: string
  leftIcon?: ReactNode
  rightElement?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, leftIcon, rightElement, id, className = '', ...props },
  ref,
) {
  const generatedId = useId()
  const inputId = id ?? generatedId

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-ink">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3.5 text-ink-muted">
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          className={`h-10 w-full rounded-[16px] glass-surface px-3.5 text-sm text-ink placeholder:text-ink-muted/75 glass-motion focus:bg-white/80 ${
            leftIcon ? 'pl-10' : ''
          } ${rightElement ? 'pr-10' : ''} ${
            error ? 'border-red-400 focus:outline-red-500' : ''
          } ${className}`}
          {...props}
        />
        {rightElement && (
          <span className="absolute right-2.5 flex items-center">{rightElement}</span>
        )}
      </div>
      {error && <p className="text-xs font-medium text-red-700">{error}</p>}
      {!error && hint && <p className="text-xs text-ink-muted">{hint}</p>}
    </div>
  )
})
