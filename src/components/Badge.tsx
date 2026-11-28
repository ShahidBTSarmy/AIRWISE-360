import type { ReactNode } from 'react'
import type { UsAqiCategoryId } from '../types/airQuality'
import type { SafetySeverity } from '../types/safety'

type BadgeVariant =
  | 'neutral'
  | 'teal'
  | `aqi-${UsAqiCategoryId}`
  | `severity-${SafetySeverity}`

interface BadgeProps {
  variant?: BadgeVariant
  children: ReactNode
}

export function Badge({ variant = 'neutral', children }: BadgeProps) {
  return <span className={`badge badge--${variant}`}>{children}</span>
}
