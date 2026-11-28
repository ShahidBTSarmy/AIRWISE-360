import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { HourlyAirQualityPoint } from '../types/airQuality'

interface HourlyForecastChartProps {
  hourly: HourlyAirQualityPoint[]
}

function formatHourLabel(isoTime: string): string {
  const timePart = isoTime.split('T')[1]
  if (!timePart) {
    return isoTime
  }
  return timePart.slice(0, 5)
}

export function HourlyForecastChart({ hourly }: HourlyForecastChartProps) {
  const chartData = hourly.slice(0, 24).map((point) => ({
    ...point,
    hourLabel: formatHourLabel(point.time),
  }))

  const validValues = chartData
    .map((d) => d.usAqi)
    .filter((v): v is number => v !== null && Number.isFinite(v))

  if (validValues.length === 0) {
    return (
      <div
        style={{
          padding: '28px',
          textAlign: 'center',
          color: 'var(--text-secondary)',
          background: 'var(--surface-tint)',
          borderRadius: 'var(--radius-md)',
          border: '1px dashed var(--border-strong)',
        }}
      >
        Hourly US AQI forecast values are unavailable for this location.
      </div>
    )
  }

  const minVal = Math.min(...validValues)
  const maxVal = Math.max(...validValues)
  const pad = Math.max(12, Math.round((maxVal - minVal) * 0.25))
  const yMin = Math.max(0, Math.floor((minVal - pad) / 10) * 10)
  const yMax = Math.ceil((maxVal + pad) / 10) * 10

  return (
    <div
      className="chart-container"
      role="img"
      aria-label="24-hour modeled US AQI forecast chart"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 14, left: 2, bottom: 0 }}>
          <defs>
            <linearGradient id="airwiseAqiFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.22)" vertical={false} />
          {yMax >= 100 && yMin <= 100 ? (
            <ReferenceLine y={100} stroke="#f59e0b" strokeDasharray="4 4" />
          ) : null}
          {yMax >= 150 && yMin <= 150 ? (
            <ReferenceLine y={150} stroke="#ef4444" strokeDasharray="4 4" />
          ) : null}
          <XAxis
            dataKey="hourLabel"
            tick={{ fontSize: 11, fill: '#64748b' }}
            tickLine={false}
            axisLine={{ stroke: 'rgba(100,116,139,0.25)' }}
            interval="preserveStartEnd"
            minTickGap={28}
          />
          <YAxis
            domain={[yMin, yMax]}
            tick={{ fontSize: 11, fill: '#64748b' }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--surface-elevated)',
              borderColor: 'var(--border-strong)',
              borderRadius: '12px',
              fontSize: '0.82rem',
              color: 'var(--text-primary)',
            }}
            formatter={(value, name) => {
              if (value === null || value === undefined) {
                return ['Unavailable', String(name)]
              }
              if (name === 'usAqi') {
                return [`${value} (Modeled US AQI)`, 'US AQI']
              }
              return [`${value} µg/m³`, String(name)]
            }}
            labelFormatter={(label) => `Forecast Hour: ${String(label)}`}
          />
          <Area
            type="monotone"
            dataKey="usAqi"
            stroke="#0d9488"
            strokeWidth={2.6}
            fill="url(#airwiseAqiFill)"
            connectNulls={false}
            activeDot={{ r: 5, fill: '#0d9488', stroke: '#fff', strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
