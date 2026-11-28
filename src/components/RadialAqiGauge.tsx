import {
  AlertOctagon,
  AlertTriangle,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PollutantReading, UsAqiCategoryId } from '../types/airQuality'

interface RadialAqiGaugeProps {
  aqi: number | null
  categoryId: UsAqiCategoryId
  label: string
  dominantPollutant: PollutantReading | null
  pm25: PollutantReading | undefined
  pm10: PollutantReading | undefined
}

const CATEGORY_COLOR: Record<UsAqiCategoryId, string> = {
  good: '#22c55e',
  moderate: '#eab308',
  sensitive: '#f97316',
  unhealthy: '#ef4444',
  very_unhealthy: '#a855f7',
  hazardous: '#ec4899',
  unavailable: '#64748b',
}

function CategoryIcon({ categoryId }: { categoryId: UsAqiCategoryId }) {
  switch (categoryId) {
    case 'good':
      return <ShieldCheck size={15} aria-hidden="true" />
    case 'moderate':
    case 'sensitive':
      return <AlertTriangle size={15} aria-hidden="true" />
    case 'unhealthy':
      return <ShieldAlert size={15} aria-hidden="true" />
    case 'very_unhealthy':
    case 'hazardous':
      return <AlertOctagon size={15} aria-hidden="true" />
    default:
      return <HelpCircle size={15} aria-hidden="true" />
  }
}

export function RadialAqiGauge({
  aqi,
  categoryId,
  label,
  dominantPollutant,
  pm25,
  pm10,
}: RadialAqiGaugeProps) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const [displayAqi, setDisplayAqi] = useState<number>(aqi ?? 0)

  useEffect(() => {
    if (aqi === null || prefersReduced) {
      return
    }

    let frame = 0
    const startVal = 0
    const duration = 450
    const startTime = performance.now()

    const tick = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(1, elapsed / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplayAqi(Math.round(startVal + (aqi - startVal) * eased))
      if (progress < 1) {
        frame = requestAnimationFrame(tick)
      }
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [aqi, prefersReduced])

  const radius = 84
  const circumference = 2 * Math.PI * radius
  const clampedRatio = aqi !== null ? Math.min(1, Math.max(0.04, aqi / 350)) : 0
  const strokeDashoffset = circumference * (1 - clampedRatio * 0.78)
  const strokeColor = CATEGORY_COLOR[categoryId]

  return (
    <div
      className="orbital-gauge-wrap"
      aria-label={`US AQI ${aqi ?? 'unavailable'}, ${label}`}
    >
      <div className="orbital-ring-outer" aria-hidden="true" />

      <svg
        className="radial-gauge-svg"
        viewBox="0 0 210 210"
        role="img"
        aria-hidden="true"
      >
        {/* Dotted orbital track */}
        <circle
          cx="105"
          cy="105"
          r="97"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1.5"
          strokeDasharray="3 6"
        />
        {/* Base arc */}
        <circle
          cx="105"
          cy="105"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={`${circumference * 0.78} ${circumference}`}
          transform="rotate(130 105 105)"
        />
        {/* Active AQI sweep */}
        <circle
          cx="105"
          cy="105"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          transform="rotate(130 105 105)"
          style={{
            transition: 'stroke-dashoffset 550ms cubic-bezier(0.16, 1, 0.3, 1), stroke 300ms ease',
            filter: `drop-shadow(0 0 8px ${strokeColor}66)`,
          }}
        />
      </svg>

      <div className="radial-gauge-center">
        <span className="radial-gauge-kicker">US AQI</span>
        <span className="radial-gauge-number tabular-nums">
          {aqi !== null ? (prefersReduced ? aqi : displayAqi) : '—'}
        </span>
        <span className={`badge badge--aqi-${categoryId}`}>
          <CategoryIcon categoryId={categoryId} />
          {label}
        </span>
      </div>

      {/* Orbital sticker nodes (Ref 2 inspired) */}
      <div className="orbital-stickers">
        <span className="orbital-sticker tabular-nums">
          <strong>Lead</strong> {dominantPollutant ? dominantPollutant.shortLabel : '—'}
        </span>
        <span className="orbital-sticker tabular-nums">
          <strong>PM₂.₅</strong>{' '}
          {pm25 && pm25.value !== null ? `${pm25.value.toFixed(0)}` : '—'}
        </span>
        <span className="orbital-sticker tabular-nums">
          <strong>PM₁₀</strong>{' '}
          {pm10 && pm10.value !== null ? `${pm10.value.toFixed(0)}` : '—'}
        </span>
      </div>
    </div>
  )
}
