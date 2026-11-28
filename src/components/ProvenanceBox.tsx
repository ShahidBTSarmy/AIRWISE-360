import { Cloud, DatabaseZap } from 'lucide-react'
import type { DataProvenance } from '../types/provenance'
import { Badge } from './Badge'

interface ProvenanceBoxProps {
  provenance: DataProvenance
}

export function ProvenanceBox({ provenance }: ProvenanceBoxProps) {
  const sourceLabel =
    provenance.sourceType === 'atmospheric_model_forecast'
      ? 'Atmospheric Model (Not Ground Station)'
      : 'Monitoring Station'

  return (
    <div className="provenance-box" aria-label="Data provenance and timestamps">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}>
          <Cloud size={15} aria-hidden="true" />
          {provenance.provider}
        </span>
        <Badge variant="teal">
          <DatabaseZap size={12} aria-hidden="true" />
          {sourceLabel}
        </Badge>
      </div>

      <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
        {provenance.modelResolutionNote}
      </p>

      <div className="provenance-grid">
        <div>
          <span className="meta-item-label">Model Timestamp: </span>
          <span className="tabular-nums">
            {provenance.observationTimestamp ?? 'Unavailable'}{' '}
            {provenance.timezoneAbbreviation}
          </span>
        </div>
        <div>
          <span className="meta-item-label">Fetched (UTC): </span>
          <span className="tabular-nums">
            {provenance.fetchedAt.replace('T', ' ').slice(0, 19)}Z
          </span>
        </div>
        <div>
          <span className="meta-item-label">Grid Coordinates: </span>
          <span className="tabular-nums">
            {provenance.gridLatitude.toFixed(3)}, {provenance.gridLongitude.toFixed(3)}
            {provenance.elevationMeters !== null
              ? ` (${Math.round(provenance.elevationMeters)} m)`
              : ''}
          </span>
        </div>
      </div>
    </div>
  )
}
