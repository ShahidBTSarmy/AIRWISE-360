import { HelpCircle } from 'lucide-react'
import { useState } from 'react'
import type { PollutantReading } from '../types/airQuality'
import { Badge } from './Badge'

interface PollutantCardProps {
  reading: PollutantReading
}

const POLLUTANT_MAX_SCALE: Record<string, number> = {
  pm2_5: 150,
  pm10: 250,
  nitrogen_dioxide: 200,
  ozone: 180,
  sulphur_dioxide: 150,
  carbon_monoxide: 5000,
}

const POLLUTANT_EXPLAINER: Record<string, string> = {
  pm2_5: 'Fine particles (<2.5µm) that penetrate deep into lungs and bloodstream.',
  pm10: 'Inhalable coarse dust & smoke particles (<10µm) that irritate airways.',
  nitrogen_dioxide: 'Traffic & combustion gas that inflames airways and worsens asthma.',
  ozone: 'Ground-level photochemical oxidant that reduces lung capacity outdoors.',
  sulphur_dioxide: 'Industrial/fuel sulfur gas causing rapid throat and airway irritation.',
  carbon_monoxide: 'Colorless combustion gas reducing oxygen delivery in the body.',
}

export function PollutantCard({ reading }: PollutantCardProps) {
  const [showTip, setShowTip] = useState(false)

  const formattedValue =
    reading.value === null
      ? '—'
      : reading.value >= 100
        ? reading.value.toFixed(0)
        : reading.value.toFixed(1)

  const maxScale = POLLUTANT_MAX_SCALE[reading.key] ?? 150
  const fillPct =
    reading.value !== null
      ? Math.min(100, Math.max(6, Math.round((reading.value / maxScale) * 100)))
      : 0

  return (
    <article className="pollutant-mini-card" aria-label={reading.label}>
      <div className="pollutant-card-top">
        <span className="pollutant-formula">{reading.chemicalFormula}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <Badge variant={`aqi-${reading.categoryId}`}>
            {reading.subIndexUsAqi !== null
              ? `AQI ${reading.subIndexUsAqi}`
              : 'No Data'}
          </Badge>
          <button
            type="button"
            className="tooltip-trigger"
            aria-label={`Explain ${reading.label}`}
            aria-expanded={showTip}
            onClick={() => setShowTip((prev) => !prev)}
            title={POLLUTANT_EXPLAINER[reading.key] ?? reading.description}
          >
            <HelpCircle size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="pollutant-name">{reading.label}</div>

      <div className="pollutant-value-row">
        <span className="pollutant-value tabular-nums">{formattedValue}</span>
        <span className="pollutant-unit">
          {reading.value !== null ? reading.unit : 'Unavailable'}
        </span>
      </div>

      <div className="pollutant-bar-track" aria-hidden="true">
        <div
          className={`pollutant-bar-fill pollutant-bar--${reading.categoryId}`}
          style={{ width: `${fillPct}%` }}
        />
      </div>

      {showTip ? (
        <p className="pollutant-tooltip-box">
          {POLLUTANT_EXPLAINER[reading.key] ?? reading.description}
        </p>
      ) : null}
    </article>
  )
}
