import { AlertCircle, AlertTriangle, Info } from 'lucide-react'
import type { ReactNode } from 'react'

interface StatusBannerProps {
  tone: 'info' | 'warning' | 'error'
  title: string
  message: string
  action?: ReactNode
}

export function StatusBanner({
  tone,
  title,
  message,
  action,
}: StatusBannerProps) {
  const Icon =
    tone === 'error'
      ? AlertCircle
      : tone === 'warning'
        ? AlertTriangle
        : Info

  return (
    <div
      className={`status-banner status-banner--${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <div className="status-banner-body">
        <Icon size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>{title}</strong>
          <div>{message}</div>
        </div>
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  )
}
