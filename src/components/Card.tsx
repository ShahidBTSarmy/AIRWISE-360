import type { ReactNode } from 'react'

interface CardProps {
  children: ReactNode
  tinted?: boolean
  className?: string
}

export function Card({ children, tinted = false, className = '' }: CardProps) {
  return (
    <section
      className={`surface-card ${tinted ? 'surface-card--tinted' : ''} ${className}`.trim()}
    >
      {children}
    </section>
  )
}
