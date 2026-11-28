import type { GeocodingLocation, LocationSelection } from '../types/location'
import { fetchValidatedJson } from './httpClient'
import { geocodingResponseSchema } from './schemas'

const GEOCODING_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search'

export const FEATURED_CITIES: LocationSelection[] = [
  {
    id: 'preset-bengaluru',
    name: 'Bengaluru',
    subtitle: 'Karnataka, India',
    latitude: 12.9719,
    longitude: 77.5937,
    timezone: 'Asia/Kolkata',
    countryCode: 'IN',
    isPreset: true,
  },
  {
    id: 'preset-delhi',
    name: 'New Delhi',
    subtitle: 'Delhi, India',
    latitude: 28.6139,
    longitude: 77.209,
    timezone: 'Asia/Kolkata',
    countryCode: 'IN',
    isPreset: true,
  },
  {
    id: 'preset-london',
    name: 'London',
    subtitle: 'England, United Kingdom',
    latitude: 51.5085,
    longitude: -0.1257,
    timezone: 'Europe/London',
    countryCode: 'GB',
    isPreset: true,
  },
  {
    id: 'preset-singapore',
    name: 'Singapore',
    subtitle: 'Singapore',
    latitude: 1.2897,
    longitude: 103.8501,
    timezone: 'Asia/Singapore',
    countryCode: 'SG',
    isPreset: true,
  },
  {
    id: 'preset-san-francisco',
    name: 'San Francisco',
    subtitle: 'California, United States',
    latitude: 37.7749,
    longitude: -122.4194,
    timezone: 'America/Los_Angeles',
    countryCode: 'US',
    isPreset: true,
  },
]

export function toLocationSelection(loc: GeocodingLocation): LocationSelection {
  const parts = [loc.admin1, loc.country].filter(
    (part): part is string => Boolean(part && part.trim().length > 0),
  )
  return {
    id: `geo-${loc.id}`,
    name: loc.name,
    subtitle: parts.join(', '),
    latitude: loc.latitude,
    longitude: loc.longitude,
    timezone: loc.timezone,
    countryCode: loc.countryCode,
  }
}

export async function searchCities(
  query: string,
  options?: { count?: number; signal?: AbortSignal },
): Promise<GeocodingLocation[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) {
    return []
  }

  const params = new URLSearchParams({
    name: trimmed,
    count: String(options?.count ?? 8),
    language: 'en',
    format: 'json',
  })

  const data = await fetchValidatedJson(
    `${GEOCODING_ENDPOINT}?${params.toString()}`,
    (raw) => geocodingResponseSchema.safeParse(raw),
    { signal: options?.signal },
  )

  return data.results.map((item) => ({
    id: item.id,
    name: item.name,
    latitude: item.latitude,
    longitude: item.longitude,
    country: item.country,
    countryCode: item.country_code,
    admin1: item.admin1,
    admin2: item.admin2,
    timezone: item.timezone,
    elevation: item.elevation,
    population: item.population,
  }))
}
