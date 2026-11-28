import { RadioTower } from 'lucide-react'
import { Badge } from '../../components/Badge'
import { Card } from '../../components/Card'
import type { NearbyStationsResponse } from '../../types/station'

interface GroundStationComparisonProps {
  data: NearbyStationsResponse | undefined
  isLoading: boolean
  isError: boolean
}

export function GroundStationComparison({
  data,
  isLoading,
  isError,
}: GroundStationComparisonProps) {
  if (!isLoading && !isError && data?.status === 'unconfigured') {
    return (
      <aside className="station-compact-strip" aria-label="Ground station telemetry status">
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.42rem',
            fontWeight: 700,
            color: 'var(--midnight-800)',
          }}
        >
          <RadioTower size={14} aria-hidden="true" />
          Ground-Station Overlay (OpenAQ v3)
        </span>
        <span style={{ flex: '1 1 260px' }}>{data.message}</span>
        <Badge variant="neutral">Inactive</Badge>
      </aside>
    )
  }

  return (
    <Card>
      <div className="card-header">
        <div>
          <div className="section-kicker">Station Telemetry</div>
          <h2
            className="card-title"
            style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}
          >
            <RadioTower size={18} color="var(--ocean-600)" aria-hidden="true" />
            Ground-Station Overlay
          </h2>
          <p className="card-subtitle">
            Physical monitoring station readings via OpenAQ v3 — distinct from
            gridded atmospheric forecasts.
          </p>
        </div>
        <Badge variant={data?.status === 'available' ? 'teal' : 'neutral'}>
          {isLoading
            ? 'Checking…'
            : data?.status === 'available'
              ? `${data.stations.length} Nearby`
              : isError
                ? 'Unavailable'
                : 'No Stations'}
        </Badge>
      </div>

      {isLoading ? (
        <div className="skeleton" style={{ height: 52, width: '100%' }} />
      ) : isError ? (
        <p className="card-subtitle">
          Unable to check ground-station telemetry; modeled forecasts above
          remain active.
        </p>
      ) : !data ? null : data.status === 'available' ? (
        <div className="station-grid">
          {data.stations.map((station) => (
            <article key={station.id} className="station-card">
              <div className="rule-item-header">
                <strong style={{ fontSize: '0.92rem', color: 'var(--midnight-800)' }}>
                  {station.name}
                </strong>
                <span className="meta-tag tabular-nums">
                  {station.distanceKm} km away
                </span>
              </div>
              <p className="pollutant-desc">
                {[station.locality, station.providerName ?? station.ownerName]
                  .filter(Boolean)
                  .join(' · ') || 'Official ground monitoring location'}
              </p>
              {station.measurements.length === 0 ? (
                <p className="pollutant-desc">
                  No recent sensor measurements reported.
                </p>
              ) : (
                <div className="alert-meta-tags">
                  {station.measurements.map((m) => (
                    <span
                      key={`${station.id}-${m.parameter}`}
                      className="meta-tag tabular-nums"
                    >
                      {m.displayName}: {m.value} {m.unit}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="card-subtitle">{data.message}</p>
      )}
    </Card>
  )
}
