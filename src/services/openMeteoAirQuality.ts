import {
  buildPollutantReadings,
  findDominantPollutant,
  interpretUsAqi,
} from '../engine/aqi'
import type {
  AirQualitySnapshot,
  HourlyAirQualityPoint,
  PollutantKey,
} from '../types/airQuality'
import type { LocationSelection } from '../types/location'
import { fetchValidatedJson } from './httpClient'
import {
  airQualityResponseSchema,
  type ValidatedAirQualityResponse,
} from './schemas'

const AIR_QUALITY_ENDPOINT = 'https://air-quality-api.open-meteo.com/v1/air-quality'
const STALE_THRESHOLD_MINUTES = 90

const REQUESTED_VARIABLES = [
  'us_aqi',
  'pm2_5',
  'pm10',
  'nitrogen_dioxide',
  'ozone',
  'sulphur_dioxide',
  'carbon_monoxide',
].join(',')

export function parseOpenMeteoLocalTimeToUtcMs(
  localIsoTime: string,
  utcOffsetSeconds: number,
): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    localIsoTime.trim(),
  )
  if (!match) {
    const fallback = Date.parse(localIsoTime)
    return Number.isFinite(fallback) ? fallback : null
  }
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6] ?? '0')
  const asUtcMs = Date.UTC(year, month, day, hour, minute, second)
  return asUtcMs - utcOffsetSeconds * 1000
}

export function normalizeAirQualityResponse(
  raw: ValidatedAirQualityResponse,
  location: LocationSelection,
  nowMs: number = Date.now(),
): AirQualitySnapshot {
  const units: Partial<Record<PollutantKey, string>> = {
    pm2_5: raw.current_units.pm2_5 ?? raw.hourly_units.pm2_5 ?? 'µg/m³',
    pm10: raw.current_units.pm10 ?? raw.hourly_units.pm10 ?? 'µg/m³',
    nitrogen_dioxide:
      raw.current_units.nitrogen_dioxide ??
      raw.hourly_units.nitrogen_dioxide ??
      'µg/m³',
    ozone: raw.current_units.ozone ?? raw.hourly_units.ozone ?? 'µg/m³',
    sulphur_dioxide:
      raw.current_units.sulphur_dioxide ??
      raw.hourly_units.sulphur_dioxide ??
      'µg/m³',
    carbon_monoxide:
      raw.current_units.carbon_monoxide ??
      raw.hourly_units.carbon_monoxide ??
      'µg/m³',
  }

  const allHourly: HourlyAirQualityPoint[] = raw.hourly.time.map((time, idx) => ({
    time,
    usAqi: raw.hourly.us_aqi?.[idx] ?? null,
    pm2_5: raw.hourly.pm2_5?.[idx] ?? null,
    pm10: raw.hourly.pm10?.[idx] ?? null,
    nitrogen_dioxide: raw.hourly.nitrogen_dioxide?.[idx] ?? null,
    ozone: raw.hourly.ozone?.[idx] ?? null,
    sulphur_dioxide: raw.hourly.sulphur_dioxide?.[idx] ?? null,
    carbon_monoxide: raw.hourly.carbon_monoxide?.[idx] ?? null,
  }))

  // Align forecast list from current observation timestamp onward when available
  const currentTime = raw.current?.time ?? allHourly[0]?.time ?? null
  let upcomingHourly: HourlyAirQualityPoint[]
  if (raw.current?.time) {
    const startIdx = allHourly.findIndex((p) => p.time >= raw.current!.time)
    if (startIdx >= 0) {
      upcomingHourly = allHourly.slice(startIdx, startIdx + 24)
    } else {
      upcomingHourly = allHourly.slice(0, 24)
    }
  } else {
    upcomingHourly = allHourly.slice(0, 24)
  }

  const currentValues: Partial<Record<PollutantKey, number | null>> = {
    pm2_5: raw.current?.pm2_5 ?? null,
    pm10: raw.current?.pm10 ?? null,
    nitrogen_dioxide: raw.current?.nitrogen_dioxide ?? null,
    ozone: raw.current?.ozone ?? null,
    sulphur_dioxide: raw.current?.sulphur_dioxide ?? null,
    carbon_monoxide: raw.current?.carbon_monoxide ?? null,
  }

  const pollutants = buildPollutantReadings(currentValues, units)
  const dominantPollutant = findDominantPollutant(pollutants)
  const reportedUsAqi = raw.current?.us_aqi ?? null
  const interpretation = interpretUsAqi(
    reportedUsAqi,
    pollutants.map((p) => p.subIndexUsAqi),
  )

  const observationUtcMs = currentTime
    ? parseOpenMeteoLocalTimeToUtcMs(currentTime, raw.utc_offset_seconds)
    : null
  const staleAgeMinutes =
    observationUtcMs !== null
      ? Math.max(0, Math.round((nowMs - observationUtcMs) / 60000))
      : null
  const isStale =
    staleAgeMinutes === null || staleAgeMinutes > STALE_THRESHOLD_MINUTES

  return {
    location,
    current: {
      time: currentTime,
      reportedUsAqi,
      interpretation,
      pollutants,
      dominantPollutant,
    },
    hourly: upcomingHourly,
    provenance: {
      provider:
        'Open-Meteo Air Quality API (CAMS Atmospheric Composition Model)',
      sourceType: 'atmospheric_model_forecast',
      modelResolutionNote:
        'Gridded atmospheric model forecast (~11–40 km resolution). Values represent modeled regional air quality rather than a direct local ground monitoring station.',
      observationTimestamp: currentTime,
      fetchedAt: new Date(nowMs).toISOString(),
      timezone: raw.timezone,
      timezoneAbbreviation: raw.timezone_abbreviation,
      gridLatitude: raw.latitude,
      gridLongitude: raw.longitude,
      elevationMeters: raw.elevation ?? null,
      isStale,
      staleAgeMinutes,
    },
  }
}

export async function fetchAirQualitySnapshot(
  location: LocationSelection,
  options?: { signal?: AbortSignal },
): Promise<AirQualitySnapshot> {
  const params = new URLSearchParams({
    latitude: location.latitude.toFixed(4),
    longitude: location.longitude.toFixed(4),
    current: REQUESTED_VARIABLES,
    hourly: REQUESTED_VARIABLES,
    forecast_days: '2',
    timezone: 'auto',
  })

  const validated = await fetchValidatedJson(
    `${AIR_QUALITY_ENDPOINT}?${params.toString()}`,
    (raw) => airQualityResponseSchema.safeParse(raw),
    { signal: options?.signal },
  )

  return normalizeAirQualityResponse(validated, location)
}
