import {
  Activity,
  AlertTriangle,
  CalendarDays,
  Clock,
  Leaf,
  Minus,
  Table2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Badge } from '../../components/Badge'
import { analyzeHourlyForecast } from '../../engine/forecastAnalysis'
import type { DailyOutlookBar } from '../../hooks/useWeatherAndOutlook'
import type { HourlyAirQualityPoint } from '../../types/airQuality'

const HourlyForecastChart = lazy(() =>
  import('../../components/HourlyForecastChart').then((mod) => ({
    default: mod.HourlyForecastChart,
  })),
)

interface ForecastTimelinePanelProps {
  hourly: HourlyAirQualityPoint[]
  timezoneAbbreviation: string
  baselineAqi?: number | null
  fiveDayOutlook?: DailyOutlookBar[]
}

function formatShortTime(isoTime: string): string {
  const parts = isoTime.split('T')
  return parts[1] ? parts[1].slice(0, 5) : isoTime
}

function formatCellValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '—'
  }
  return value.toFixed(1)
}

const TREND_LABEL: Record<
  'improving' | 'worsening' | 'steady' | 'insufficient_data',
  string
> = {
  improving: 'Improving next 12h',
  worsening: 'Worsening next 12h',
  steady: 'Steady trajectory',
  insufficient_data: 'Insufficient data',
}

function TrendIcon({
  dir,
}: {
  dir: 'improving' | 'worsening' | 'steady' | 'insufficient_data'
}) {
  if (dir === 'improving') return <TrendingDown size={13} aria-hidden="true" />
  if (dir === 'worsening') return <TrendingUp size={13} aria-hidden="true" />
  return <Minus size={13} aria-hidden="true" />
}

export function ForecastTimelinePanel({
  hourly,
  timezoneAbbreviation,
  baselineAqi,
  fiveDayOutlook = [],
}: ForecastTimelinePanelProps) {
  const [showTable, setShowTable] = useState(false)
  const summary = useMemo(
    () => analyzeHourlyForecast(hourly, 3, baselineAqi),
    [hourly, baselineAqi],
  )

  return (
    <section className="bento-frame bento-forecast" aria-label="24-hour and 5-day air quality forecast">
      <div className="bento-section-head">
        <div>
          <span className="micro-sticker">
            <Clock size={12} aria-hidden="true" />
            24-HOUR &amp; 5-DAY OUTLOOK
          </span>
          <h2 className="bento-title-light">Exposure Forecast Timeline</h2>
          <p className="bento-subtitle-light">
            Hourly US AQI ({timezoneAbbreviation}) and 5-day outlook to spot cleaner outdoor windows.
          </p>
        </div>

        <div className="bento-badge-cluster">
          <Badge variant="teal">
            <TrendIcon dir={summary.trendDirection} />
            {TREND_LABEL[summary.trendDirection]}
          </Badge>
          <button
            type="button"
            className="btn btn--secondary"
            aria-expanded={showTable}
            onClick={() => setShowTable((prev) => !prev)}
          >
            <Table2 size={14} aria-hidden="true" />
            {showTable ? 'Hide Table' : 'Show Table'}
          </button>
        </div>
      </div>

      <div className="bento-cutout-card">
        <div className="forecast-summary-strip">
          <div className="summary-pill">
            <div className="meta-item-label">
              <Leaf size={12} aria-hidden="true" /> Cleanest Window
            </div>
            <div className="meta-item-value tabular-nums">
              {summary.cleanestWindow
                ? `${formatShortTime(summary.cleanestWindow.startTime)}–${formatShortTime(summary.cleanestWindow.endTime)} (Avg ${summary.cleanestWindow.averageAqi})`
                : 'Unavailable'}
            </div>
          </div>
          <div className="summary-pill">
            <div className="meta-item-label">
              <AlertTriangle size={12} aria-hidden="true" /> Peak Hour
            </div>
            <div className="meta-item-value tabular-nums">
              {summary.peakPollutionHour
                ? `${formatShortTime(summary.peakPollutionHour.time)} (AQI ${summary.peakPollutionHour.usAqi})`
                : 'Unavailable'}
            </div>
          </div>
          <div className="summary-pill">
            <div className="meta-item-label">
              <Activity size={12} aria-hidden="true" /> 6h / 24h Max AQI
            </div>
            <div className="meta-item-value tabular-nums">
              {summary.next6hMaxAqi !== null ? `${summary.next6hMaxAqi}` : '—'} /{' '}
              {summary.next24hMaxAqi !== null ? `${summary.next24hMaxAqi}` : '—'}
            </div>
          </div>
          <div className="summary-pill">
            <div className="meta-item-label">PM₂.₅ Trend · Coverage</div>
            <div className="meta-item-value tabular-nums">
              {summary.pm25TrendDirection.replace('_', ' ')} ·{' '}
              {summary.availableHoursCount}/{summary.totalHoursCount}h
            </div>
          </div>
        </div>

        <Suspense
          fallback={
            <div className="skeleton" style={{ height: 240, width: '100%' }} />
          }
        >
          <HourlyForecastChart hourly={hourly} />
        </Suspense>

        {/* 5-Day Color-Coded Outlook Bars */}
        {fiveDayOutlook.length > 0 ? (
          <div className="five-day-section" aria-label="5-day AQI outlook">
            <div className="subsection-title" style={{ marginBottom: '12px' }}>
              <CalendarDays size={15} aria-hidden="true" />
              5-Day Air Quality Outlook (Daily Peak AQI)
            </div>
            <div className="five-day-grid">
              {fiveDayOutlook.map((day) => {
                const barHeightPct =
                  day.maxAqi !== null
                    ? Math.min(100, Math.max(18, Math.round((day.maxAqi / 300) * 100)))
                    : 15
                return (
                  <div key={day.dateIso} className="five-day-card">
                    <span className="five-day-label">{day.dayLabel}</span>
                    <div className="five-day-bar-track" aria-hidden="true">
                      <div
                        className={`five-day-bar-fill pollutant-bar--${day.categoryId}`}
                        style={{ height: `${barHeightPct}%` }}
                      />
                    </div>
                    <span className="five-day-aqi tabular-nums">
                      {day.maxAqi !== null ? day.maxAqi : '—'}
                    </span>
                    <span className={`badge badge--aqi-${day.categoryId}`}>
                      {day.categoryLabel}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        ) : null}

        {showTable ? (
          <div className="hourly-table-wrap">
            <table className="aqi-table" aria-label="24-hour modeled air quality table">
              <thead>
                <tr>
                  <th>Time ({timezoneAbbreviation})</th>
                  <th>US AQI</th>
                  <th>PM₂.₅ (µg/m³)</th>
                  <th>PM₁₀ (µg/m³)</th>
                  <th>O₃ (µg/m³)</th>
                  <th>NO₂ (µg/m³)</th>
                </tr>
              </thead>
              <tbody>
                {hourly.slice(0, 24).map((point) => (
                  <tr key={point.time} className="tabular-nums">
                    <td>{formatShortTime(point.time)}</td>
                    <td>{point.usAqi !== null ? Math.round(point.usAqi) : '—'}</td>
                    <td>{formatCellValue(point.pm2_5)}</td>
                    <td>{formatCellValue(point.pm10)}</td>
                    <td>{formatCellValue(point.ozone)}</td>
                    <td>{formatCellValue(point.nitrogen_dioxide)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </section>
  )
}
