import type { HTMLAttributes, ReactNode } from 'react'

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  hoverLift?: boolean
  padding?: 'none' | 'sm' | 'md' | 'lg'
  strong?: boolean
}

const PADDING_CLASSES: Record<NonNullable<GlassCardProps['padding']>, string> = {
  none: '',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6 sm:p-8',
}

export function GlassCard({
  children,
  hoverLift = false,
  padding = 'md',
  strong = false,
  className = '',
  ...props
}: GlassCardProps) {
  return (
    <div
      className={`rounded-[18px] glass-motion ${
        strong ? 'glass-surface-strong' : 'glass-surface'
      } ${hoverLift ? 'glass-card-lift' : ''} ${PADDING_CLASSES[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}
