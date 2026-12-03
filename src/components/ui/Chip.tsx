import type { ButtonHTMLAttributes, ReactNode } from 'react'

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
  icon?: ReactNode
}

export function Chip({
  active = false,
  icon,
  children,
  className = '',
  type = 'button',
  ...props
}: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold glass-motion cursor-pointer ${
        active
          ? 'bg-accent text-ink shadow-[0_4px_14px_rgba(232,137,90,0.3)] border border-transparent'
          : 'glass-surface text-ink hover:bg-white/80'
      } ${className}`}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </button>
  )
}
