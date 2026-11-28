import { describe, expect, it } from 'vitest'
import {
  normalizeAirQualityResponse,
  parseOpenMeteoLocalTimeToUtcMs,
} from '../services/openMeteoAirQuality'
import {
  airQualityResponseSchema,
  geocodingResponseSchema,
} from '../services/schemas'
import type { LocationSelection } from '../types/location'

const SAMPLE_LOCATION: LocationSelection = {
  id: 'preset-bengaluru',
  name: 'Bengaluru',
  subtitle: 'Karnataka, India',
  latitude: 12.9719,
  longitude: 77.5937,
}

describe('Open-Meteo Zod Validation & Provenance Normalization', () => {
  it('validates geocoding response even when results array is omitted', () => {
    const parsed = geocodingResponseSchema.safeParse({
      generationtime_ms: 0.41,
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.results).toEqual([])
    }
  })

  it('rejects malformed air quality responses lacking hourly timestamps', () => {
    const parsed = airQualityResponseSchema.safeParse({
      latitude: 12.97,
      longitude: 77.59,
      hourly: {
        time: [],
      },
    })
    expect(parsed.success).toBe(false)
  })

  it('preserves null pollutant values without coercing to zero and tags model provenance', () => {
    const raw = airQualityResponseSchema.parse({
      latitude: 12.975,
      longitude: 77.6,
      elevation: 912,
      utc_offset_seconds: 19800,
      timezone: 'Asia/Kolkata',
      timezone_abbreviation: 'IST',
      current_units: {
        pm2_5: 'µg/m³',
        pm10: 'µg/m³',
        nitrogen_dioxide: 'µg/m³',
        ozone: 'µg/m³',
        sulphur_dioxide: 'µg/m³',
        carbon_monoxide: 'µg/m³',
      },
      current: {
        time: '2026-11-27T22:00',
        us_aqi: 78,
        pm2_5: 22.4,
        pm10: 41.2,
        nitrogen_dioxide: null,
        ozone: 64.0,
        sulphur_dioxide: null,
        carbon_monoxide: 420.0,
      },
      hourly_units: {
        pm2_5: 'µg/m³',
      },
      hourly: {
        time: ['2026-11-27T22:00', '2026-11-27T23:00'],
        us_aqi: [78, null],
        pm2_5: [22.4, 21.0],
        pm10: [41.2, null],
        nitrogen_dioxide: [null, null],
        ozone: [64.0, 58.0],
        sulphur_dioxide: [null, null],
        carbon_monoxide: [420.0, 400.0],
      },
    })

    const nowMs =
      parseOpenMeteoLocalTimeToUtcMs('2026-11-27T22:30', 19800) ?? Date.now()
    const snapshot = normalizeAirQualityResponse(raw, SAMPLE_LOCATION, nowMs)

    expect(snapshot.provenance.sourceType).toBe('atmospheric_model_forecast')
    expect(snapshot.provenance.isStale).toBe(false)
    expect(snapshot.provenance.staleAgeMinutes).toBe(30)

    const no2 = snapshot.current.pollutants.find(
      (p) => p.key === 'nitrogen_dioxide',
    )
    expect(no2?.value).toBeNull()
    expect(snapshot.hourly[1].usAqi).toBeNull()
  })

  it('flags observation as stale when timestamp exceeds 90 minutes old', () => {
    const raw = airQualityResponseSchema.parse({
      latitude: 51.5,
      longitude: -0.12,
      utc_offset_seconds: 0,
      timezone: 'Europe/London',
      timezone_abbreviation: 'GMT',
      current: {
        time: '2026-11-27T10:00',
        us_aqi: 34,
        pm2_5: 6.2,
      },
      hourly: {
        time: ['2026-11-27T10:00'],
        us_aqi: [34],
      },
    })

    const nowMs = Date.UTC(2026, 10, 27, 12, 30)
    const snapshot = normalizeAirQualityResponse(raw, SAMPLE_LOCATION, nowMs)
    expect(snapshot.provenance.isStale).toBe(true)
    expect(snapshot.provenance.staleAgeMinutes).toBe(150)
  })
})
