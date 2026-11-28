import { z } from 'zod'
import { interpretUsAqi } from '../engine/aqi'
import type { UsAqiCategoryId } from '../types/airQuality'
import type { LocationSelection } from '../types/location'
import { fetchValidatedJson } from './httpClient'
import { FEATURED_CITIES } from './openMeteoGeocoding'

const WEATHER_ENDPOINT = 'https://api.open-meteo.com/v1/forecast'
const AIR_QUALITY_ENDPOINT = 'https://air-quality-api.open-meteo.com/v1/air-quality'

const weatherResponseSchema = z.object({
  current: z.object({
    time: z.string(),
    temperature_2m: z.number().nullable().optional(),
    relative_humidity_2m: z.number().nullable().optional(),
    wind_speed_10m: z.number().nullable().optional(),
    weather_code: z.number().nullable().optional(),
  }),
})

const fiveDayAqiSchema = z.object({
  hourly: z.object({
    time: z.array(z.string()),
    us_aqi: z.array(z.number().nullable()).optional(),
    pm2_5: z.array(z.number().nullable()).optional(),
  }),
})

const quickCityAqiSchema = z.object({
  current: z
    .object({
      us_aqi: z.number().nullable().optional(),
      pm2_5: z.number().nullable().optional(),
    })
    .optional(),
})

export interface WeatherSnapshot {
  temperatureC: number | null
  humidityPct: number | null
  windSpeedKmh: number | null
  weatherLabel: string
}

export interface DailyOutlookBar {
  dateIso: string
  dayLabel: string
  avgAqi: number | null
  maxAqi: number | null
  minAqi: number | null
  categoryId: UsAqiCategoryId
  categoryLabel: string
}

export interface CityComparisonItem {
  location: LocationSelection
  aqi: number | null
  pm25: number | null
  categoryId: UsAqiCategoryId
  categoryLabel: string
}

function describeWmoCode(code: number | null | undefined): string {
  if (code === null || code === undefined) return 'Observed'
  if (code === 0) return 'Clear Sky'
  if (code <= 3) return 'Partly Cloudy'
  if (code <= 48) return 'Fog / Haze'
  if (code <= 67) return 'Rain'
  if (code <= 77) return 'Snow'
  if (code <= 82) return 'Showers'
  return 'Stormy'
}

export async function fetchWeatherSnapshot(
  location: LocationSelection,
  options?: { signal?: AbortSignal },
): Promise<WeatherSnapshot> {
  const params = new URLSearchParams({
    latitude: location.latitude.toFixed(4),
    longitude: location.longitude.toFixed(4),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    timezone: 'auto',
  })

  const data = await fetchValidatedJson(
    `${WEATHER_ENDPOINT}?${params.toString()}`,
    (raw) => weatherResponseSchema.safeParse(raw),
    { signal: options?.signal },
  )

  return {
    temperatureC: data.current.temperature_2m ?? null,
    humidityPct: data.current.relative_humidity_2m ?? null,
    windSpeedKmh: data.current.wind_speed_10m ?? null,
    weatherLabel: describeWmoCode(data.current.weather_code),
  }
}

export async function fetchFiveDayOutlook(
  location: LocationSelection,
  options?: { signal?: AbortSignal },
): Promise<DailyOutlookBar[]> {
  const params = new URLSearchParams({
    latitude: location.latitude.toFixed(4),
    longitude: location.longitude.toFixed(4),
    hourly: 'us_aqi,pm2_5',
    forecast_days: '5',
    timezone: 'auto',
  })

  const data = await fetchValidatedJson(
    `${AIR_QUALITY_ENDPOINT}?${params.toString()}`,
    (raw) => fiveDayAqiSchema.safeParse(raw),
    { signal: options?.signal },
  )

  const byDay = new Map<string, number[]>()
  data.hourly.time.forEach((iso, idx) => {
    const dayKey = iso.slice(0, 10)
    const val = data.hourly.us_aqi?.[idx]
    if (!byDay.has(dayKey)) {
      byDay.set(dayKey, [])
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      byDay.get(dayKey)!.push(val)
    }
  })

  return Array.from(byDay.entries())
    .slice(0, 5)
    .map(([dateIso, values], index) => {
      const avgAqi =
        values.length > 0
          ? Math.round(values.reduce((s, v) => s + v, 0) / values.length)
          : null
      const maxAqi = values.length > 0 ? Math.round(Math.max(...values)) : null
      const minAqi = values.length > 0 ? Math.round(Math.min(...values)) : null
      const interp = interpretUsAqi(maxAqi ?? avgAqi)
      const parsed = new Date(`${dateIso}T12:00:00`)
      const dayLabel =
        index === 0
          ? 'Today'
          : Number.isNaN(parsed.getTime())
            ? dateIso
            : parsed.toLocaleDateString('en-US', { weekday: 'short' })

      return {
        dateIso,
        dayLabel,
        avgAqi,
        maxAqi,
        minAqi,
        categoryId: interp.categoryId,
        categoryLabel: interp.shortLabel,
      }
    })
}

export async function fetchCityComparisonSnapshots(options?: {
  signal?: AbortSignal
}): Promise<CityComparisonItem[]> {
  const results = await Promise.allSettled(
    FEATURED_CITIES.map(async (city) => {
      const params = new URLSearchParams({
        latitude: city.latitude.toFixed(4),
        longitude: city.longitude.toFixed(4),
        current: 'us_aqi,pm2_5',
        timezone: 'auto',
      })
      const data = await fetchValidatedJson(
        `${AIR_QUALITY_ENDPOINT}?${params.toString()}`,
        (raw) => quickCityAqiSchema.safeParse(raw),
        { signal: options?.signal },
      )
      const aqi = data.current?.us_aqi ?? null
      const pm25 = data.current?.pm2_5 ?? null
      const interp = interpretUsAqi(aqi)
      return {
        location: city,
        aqi,
        pm25,
        categoryId: interp.categoryId,
        categoryLabel: interp.shortLabel,
      } satisfies CityComparisonItem
    }),
  )

  return results.map((res, idx) => {
    if (res.status === 'fulfilled') {
      return res.value
    }
    const city = FEATURED_CITIES[idx]
    return {
      location: city,
      aqi: null,
      pm25: null,
      categoryId: 'unavailable',
      categoryLabel: 'Unavailable',
    }
  })
}
