import { z } from 'zod'
import type { NearbyStationsResponse } from '../types/station'
import { fetchValidatedJson } from './httpClient'

const nearbyStationsSchema = z.object({
  status: z.enum([
    'available',
    'no_nearby_stations',
    'unconfigured',
    'upstream_error',
  ]),
  provider: z.string(),
  radiusKm: z.number(),
  message: z.string(),
  stations: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      locality: z.string().nullable(),
      countryName: z.string().nullable(),
      providerName: z.string().nullable(),
      ownerName: z.string().nullable(),
      distanceKm: z.number(),
      measurements: z.array(
        z.object({
          parameter: z.string(),
          displayName: z.string(),
          value: z.number(),
          unit: z.string(),
          measuredAtUtc: z.string().nullable(),
          measuredAtLocal: z.string().nullable(),
        }),
      ),
    }),
  ),
  fetchedAt: z.string(),
})

export async function fetchNearbyStations(
  latitude: number,
  longitude: number,
  options?: { radiusMeters?: number; signal?: AbortSignal },
): Promise<NearbyStationsResponse> {
  const params = new URLSearchParams({
    lat: latitude.toFixed(4),
    lon: longitude.toFixed(4),
    radiusMeters: String(options?.radiusMeters ?? 25000),
  })

  return fetchValidatedJson(
    `/api/stations/nearby?${params.toString()}`,
    (raw) => nearbyStationsSchema.safeParse(raw),
    { signal: options?.signal },
  )
}
