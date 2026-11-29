import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadServerConfig, type ServerConfig } from './config.ts'
import { sendJson } from './middleware/errorHandler.ts'
import { SlidingWindowRateLimiter } from './middleware/rateLimit.ts'
import type { AIProvider } from './providers/AIProvider.ts'
import { createAIProvider } from './providers/providerFactory.ts'
import { handleAssistantRespond } from './routes/assistant.ts'
import { handleNearbyStations } from './routes/stations.ts'

export interface AppDependencies {
  config?: ServerConfig
  provider?: AIProvider | null
  rateLimiter?: SlidingWindowRateLimiter
  stationsRateLimiter?: SlidingWindowRateLimiter
}

function applyCorsHeaders(
  req: IncomingMessage,
  res: ServerResponse,
  allowedOrigins: string[],
): boolean {
  const origin = req.headers.origin
  if (!origin) {
    return true
  }
  const host = req.headers.host
  const isSameHost =
    Boolean(host) &&
    (origin === `https://${host}` || origin === `http://${host}`)
  const isAllowed =
    isSameHost ||
    allowedOrigins.includes('*') ||
    allowedOrigins.includes(origin)
  if (!isAllowed) {
    return false
  }
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  return true
}

export function createServerHandler(deps?: AppDependencies) {
  const config = deps?.config ?? loadServerConfig()
  const provider =
    deps?.provider !== undefined ? deps.provider : createAIProvider(config)
  const assistantRateLimiter =
    deps?.rateLimiter ??
    new SlidingWindowRateLimiter(config.rateLimitMax, config.rateLimitWindowMs)
  const stationsRateLimiter =
    deps?.stationsRateLimiter ??
    new SlidingWindowRateLimiter(
      Math.max(config.rateLimitMax * 2, 40),
      config.rateLimitWindowMs,
    )

  return async function handleRequest(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const corsOk = applyCorsHeaders(req, res, config.allowedOrigins)
    if (!corsOk) {
      sendJson(res, 403, {
        error: {
          code: 'CORS_FORBIDDEN',
          message: 'Origin is not permitted by CORS policy.',
        },
      })
      return
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    const urlPath = (req.url ?? '/').split('?')[0]

    if (req.method === 'GET' && urlPath === '/api/health') {
      sendJson(res, 200, {
        status: 'ok',
        aiProviderConfigured: Boolean(provider && provider.isAvailable()),
        providerName: provider && provider.isAvailable() ? provider.name : null,
        selectedProvider: config.aiProvider,
        stationProviderConfigured: Boolean(config.openAqApiKey),
      })
      return
    }

    if (req.method === 'GET' && urlPath === '/api/stations/nearby') {
      await handleNearbyStations(req, res, {
        config,
        rateLimiter: stationsRateLimiter,
      })
      return
    }

    if (req.method === 'POST' && urlPath === '/api/assistant/respond') {
      await handleAssistantRespond(req, res, {
        config,
        provider,
        rateLimiter: assistantRateLimiter,
      })
      return
    }

    sendJson(res, 404, {
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found.',
      },
    })
  }
}
