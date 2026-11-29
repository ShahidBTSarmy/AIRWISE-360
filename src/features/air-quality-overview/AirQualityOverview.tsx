import {
  ChevronDown,
  ChevronUp,
  Clock,
  CloudSun,
  Droplets,
  RefreshCw,
  Thermometer,
  Wind,
} from 'lucide-react'
import { useState } from 'react'
import { PollutantCard } from '../../components/PollutantCard'
import { ProvenanceBox } from '../../components/ProvenanceBox'
import { RadialAqiGauge } from '../../components/RadialAqiGauge'
import { StatusBanner } from '../../components/StatusBanner'
import type { WeatherSnapshot } from '../../hooks/useWeatherAndOutlook'
import type { AirQualitySnapshot } from '../../types/airQuality'

interface AirQualityOverviewProps {
  snapshot: AirQualitySnapshot
  weather?: WeatherSnapshot
  isRefreshing: boolean
  onRefresh: () => void
}

export function AirQualityOverview({
  snapshot,
  weather,
  isRefreshing,
  onRefresh,
}: AirQualityOverviewProps) {
  const { current, provenance, location } = snapshot
  const { interpretation, dominantPollutant, pollutants } = current
  const pm25 = pollutants.find((p) => p.key === 'pm2_5')
  const pm10 = pollutants.find((p) => p.key === 'pm10')
  const [showProvenance, setShowProvenance] = useState(false)

  const updatedLabel = provenance.observationTimestamp
    ? `${provenance.observationTimestamp.replace('T', ' ')} ${provenance.timezoneAbbreviation}`
    : 'Timestamp unavailable'

  return (
    <section
      className={`bento-frame bento-hero aqi-frame--${interpretation.categoryId}`}
      aria-label={`Current air quality for ${location.name}`}
    >
      {provenance.isStale ? (
        <div style={{ marginBottom: '16px' }}>
          <StatusBanner
            tone="warning"
            title="Stale Model Observation Detected"
            message={
              provenance.staleAgeMinutes !== null
                ? `The latest atmospheric model timestamp is ${provenance.staleAgeMinutes} minutes old. Refresh before making high-sensitivity decisions.`
                : 'The observation timestamp could not be verified as current.'
            }
            action={
              <button
                type="button"
                className="btn btn--secondary"
                onClick={onRefresh}
                disabled={isRefreshing}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Refresh
              </button>
            }
          />
        </div>
      ) : null}

      {/* Top metadata bar inside dark Bento frame (Ref 2 micro-tag style) */}
      <div className="bento-hero-meta-bar">
        <span className="micro-sticker">
          <span className="live-dot" aria-hidden="true" />
          LIVE · {location.name.toUpperCase()}
        </span>
        <span className="micro-sticker tabular-nums">
          <Clock size={12} aria-hidden="true" />
          Updated {updatedLabel}
        </span>
        <button
          type="button"
          className="circle-action-btn"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh air quality readings"
          title="Refresh air quality readings"
        >
          <RefreshCw
            size={15}
            className={isRefreshing ? 'spin-icon' : ''}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Main 2-column Bento Cutout Layout (Ref 1 + Ref 2 fusion) */}
      <div className="bento-hero-grid">
        <div className="bento-hero-gauge-col">
          <RadialAqiGauge
            aqi={interpretation.aqi}
            categoryId={interpretation.categoryId}
            label={interpretation.label}
            dominantPollutant={dominantPollutant}
            pm25={pm25}
            pm10={pm10}
          />
        </div>

        <div className="bento-cutout-card" aria-live="polite">
          <div className="cutout-kicker">3-Second Safety Verdict</div>
          <h2 className="cutout-headline">{interpretation.healthImplication}</h2>

          {interpretation.source === 'derived_from_pollutants' ? (
            <p className="cutout-note">
              Composite US AQI was unavailable and deterministically derived from
              the highest pollutant sub-index.
            </p>
          ) : null}

          {/* Weather Strip */}
          <div className="weather-strip" aria-label="Current local weather">
            <div className="weather-chip">
              <Thermometer size={15} aria-hidden="true" />
              <span className="tabular-nums">
                {weather?.temperatureC !== null && weather?.temperatureC !== undefined
                  ? `${Math.round(weather.temperatureC)}°C`
                  : '—°C'}
              </span>
              <span className="weather-chip-label">Temp</span>
            </div>
            <div className="weather-chip">
              <Droplets size={15} aria-hidden="true" />
              <span className="tabular-nums">
                {weather?.humidityPct !== null && weather?.humidityPct !== undefined
                  ? `${Math.round(weather.humidityPct)}%`
                  : '—%'}
              </span>
              <span className="weather-chip-label">Humidity</span>
            </div>
            <div className="weather-chip">
              <Wind size={15} aria-hidden="true" />
              <span className="tabular-nums">
                {weather?.windSpeedKmh !== null && weather?.windSpeedKmh !== undefined
                  ? `${Math.round(weather.windSpeedKmh)} km/h`
                  : '— km/h'}
              </span>
              <span className="weather-chip-label">Wind</span>
            </div>
            <div className="weather-chip">
              <CloudSun size={15} aria-hidden="true" />
              <span>{weather?.weatherLabel ?? 'Observed'}</span>
            </div>
          </div>

          {/* 6 Pollutant Mini-Cards with Progress Bars & Tooltips */}
          <div className="pollutant-mini-grid">
            {pollutants.map((reading) => (
              <PollutantCard key={reading.key} reading={reading} />
            ))}
          </div>

          {/* Collapsible Provenance Drawer */}
          <div className="provenance-toggle-row">
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => setShowProvenance((prev) => !prev)}
              aria-expanded={showProvenance}
            >
              {showProvenance ? (
                <>
                  <ChevronUp size={14} aria-hidden="true" /> Hide Model Provenance
                </>
              ) : (
                <>
                  <ChevronDown size={14} aria-hidden="true" /> Model Provenance (Open-Meteo CAMS)
                </>
              )}
            </button>
          </div>

          {showProvenance ? <ProvenanceBox provenance={provenance} /> : null}
        </div>
      </div>
    </section>
  )
}
