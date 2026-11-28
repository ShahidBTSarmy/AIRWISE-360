import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import type { ServerConfig } from '../config.ts'
import {
  HttpApiError,
  handleRouteError,
  sendJson,
} from '../middleware/errorHandler.ts'
import {
  getClientIpKey,
  type SlidingWindowRateLimiter,
} from '../middleware/rateLimit.ts'
import { fetchNearbyGroundStations } from '../services/openAqService.ts'

const stationQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lon: z.coerce.number().finite().min(-180).max(180),
  radiusMeters: z.coerce
    .number()
    .int()
    .min(1000)
    .max(25000)
    .optional()
    .default(25000),
})

export async function handleNearbyStations(
  req: IncomingMessage,
  res: ServerResponse,
  deps: {
    config: ServerConfig
    rateLimiter: SlidingWindowRateLimiter
  },
): Promise<void> {
  try {
    const rate = deps.rateLimiter.check(
      getClientIpKey(req, deps.config.trustProxy),
    )
    const rateHeaders = {
      'X-RateLimit-Limit': String(rate.limit),
      'X-RateLimit-Remaining': String(rate.remaining),
      'X-RateLimit-Reset': String(rate.resetEpochSeconds),
    }

    if (!rate.allowed) {
      sendJson(
        res,
        429,
        {
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many station telemetry requests. Please retry shortly.',
          },
        },
        rateHeaders,
      )
      return
    }

    const requestUrl = new URL(req.url ?? '/api/stations/nearby', 'http://localhost')
    const parsed = stationQuerySchema.safeParse({
      lat: requestUrl.searchParams.get('lat'),
      lon: requestUrl.searchParams.get('lon'),
      radiusMeters: requestUrl.searchParams.get('radiusMeters') ?? undefined,
    })

    if (!parsed.success) {
      throw new HttpApiError(
        400,
        'INVALID_COORDINATES',
        'Valid lat (-90..90), lon (-180..180), and optional radiusMeters (1000..25000) are required.',
      )
    }

    const abortController = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort()
      }
    })

    const result = await fetchNearbyGroundStations({
      latitude: parsed.data.lat,
      longitude: parsed.data.lon,
      radiusMeters: parsed.data.radiusMeters,
      apiKey: deps.config.openAqApiKey,
      timeoutMs: deps.config.aiTimeoutMs,
      signal: abortController.signal,
    })

    sendJson(res, 200, result, rateHeaders)
  } catch (error) {
    handleRouteError(res, error)
  }
}
