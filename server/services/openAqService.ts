import { z } from 'zod'
import type {
  GroundMonitoringStation,
  GroundStationMeasurement,
  NearbyStationsResponse,
} from '../../src/types/station.ts'

const OPENAQ_BASE_URL = 'https://api.openaq.org/v3'

const openAqLocationSchema = z.object({
  id: z.number(),
  name: z.string().min(1),
  locality: z.string().nullable().optional(),
  country: z
    .object({
      code: z.string().optional(),
      name: z.string().optional(),
    })
    .nullable()
    .optional(),
  owner: z.object({ name: z.string().optional() }).nullable().optional(),
  provider: z.object({ name: z.string().optional() }).nullable().optional(),
  coordinates: z.object({
    latitude: z.number(),
    longitude: z.number(),
  }),
  sensors: z
    .array(
      z.object({
        id: z.number(),
        parameter: z.object({
          name: z.string(),
          units: z.string(),
          displayName: z.string().optional(),
        }),
      }),
    )
    .optional()
    .default([]),
})

const openAqLocationsResponseSchema = z.object({
  results: z.array(openAqLocationSchema).optional().default([]),
})

const openAqLatestItemSchema = z.object({
  sensorsId: z.number(),
  value: z.number().finite(),
  datetime: z
    .object({
      utc: z.string().optional(),
      local: z.string().optional(),
    })
    .optional(),
})

const openAqLatestResponseSchema = z.object({
  results: z.array(openAqLatestItemSchema).optional().default([]),
})

function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const earthRadiusKm = 6371
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Number((earthRadiusKm * c).toFixed(1))
}

async function fetchOpenAqJson<T>(
  url: string,
  apiKey: string,
  parse: (raw: unknown) => { success: true; data: T } | { success: false },
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController()
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs)
  const onParentAbort = () => controller.abort()
  signal?.addEventListener('abort', onParentAbort, { once: true })

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-API-Key': apiKey,
      },
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`OpenAQ HTTP ${response.status}`)
    }

    const raw: unknown = await response.json()
    const parsed = parse(raw)
    if (!parsed.success) {
      throw new Error('OpenAQ schema validation failed')
    }
    return parsed.data
  } finally {
    globalThis.clearTimeout(timer)
    signal?.removeEventListener('abort', onParentAbort)
  }
}

export async function fetchNearbyGroundStations(params: {
  latitude: number
  longitude: number
  radiusMeters: number
  apiKey: string | null
  timeoutMs?: number
  signal?: AbortSignal
}): Promise<NearbyStationsResponse> {
  const radiusKm = Math.round(params.radiusMeters / 1000)
  const fetchedAt = new Date().toISOString()

  if (!params.apiKey) {
    return {
      status: 'unconfigured',
      provider: 'OpenAQ v3',
      radiusKm,
      message:
        'Official ground-station overlay requires a server-side OPENAQ_API_KEY. Modeled CAMS forecasts remain active.',
      stations: [],
      fetchedAt,
    }
  }

  const timeoutMs = params.timeoutMs ?? 8000
  const locationsUrl = `${OPENAQ_BASE_URL}/locations?coordinates=${params.latitude.toFixed(4)},${params.longitude.toFixed(4)}&radius=${params.radiusMeters}&limit=4`

  try {
    const locationsData = await fetchOpenAqJson(
      locationsUrl,
      params.apiKey,
      (raw) => openAqLocationsResponseSchema.safeParse(raw),
      timeoutMs,
      params.signal,
    )

    if (locationsData.results.length === 0) {
      return {
        status: 'no_nearby_stations',
        provider: 'OpenAQ v3',
        radiusKm,
        message: `No official ground monitoring stations reported within ${radiusKm} km.`,
        stations: [],
        fetchedAt,
      }
    }

    const stations: GroundMonitoringStation[] = await Promise.all(
      locationsData.results.slice(0, 3).map(async (loc) => {
        const sensorMap = new Map(loc.sensors.map((s) => [s.id, s.parameter]))
        let measurements: GroundStationMeasurement[]

        try {
          const latestData = await fetchOpenAqJson(
            `${OPENAQ_BASE_URL}/locations/${loc.id}/latest`,
            params.apiKey!,
            (raw) => openAqLatestResponseSchema.safeParse(raw),
            timeoutMs,
            params.signal,
          )
          measurements = latestData.results
            .map((entry): GroundStationMeasurement | null => {
              const param = sensorMap.get(entry.sensorsId)
              if (!param) {
                return null
              }
              return {
                parameter: param.name,
                displayName: param.displayName ?? param.name.toUpperCase(),
                value: entry.value,
                unit: param.units,
                measuredAtUtc: entry.datetime?.utc ?? null,
                measuredAtLocal: entry.datetime?.local ?? null,
              }
            })
            .filter((item): item is GroundStationMeasurement => item !== null)
            .slice(0, 6)
        } catch {
          measurements = []
        }

        return {
          id: loc.id,
          name: loc.name,
          locality: loc.locality ?? null,
          countryName: loc.country?.name ?? null,
          providerName: loc.provider?.name ?? null,
          ownerName: loc.owner?.name ?? null,
          distanceKm: haversineDistanceKm(
            params.latitude,
            params.longitude,
            loc.coordinates.latitude,
            loc.coordinates.longitude,
          ),
          measurements,
        }
      }),
    )

    stations.sort((a, b) => a.distanceKm - b.distanceKm)

    return {
      status: 'available',
      provider: 'OpenAQ v3',
      radiusKm,
      message: `Found ${stations.length} official ground station${stations.length === 1 ? '' : 's'} within ${radiusKm} km.`,
      stations,
      fetchedAt,
    }
  } catch {
    return {
      status: 'upstream_error',
      provider: 'OpenAQ v3',
      radiusKm,
      message:
        'Unable to retrieve official ground-station telemetry right now; modeled forecasts remain active.',
      stations: [],
      fetchedAt,
    }
  }
}
