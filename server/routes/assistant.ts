import type { IncomingMessage, ServerResponse } from 'node:http'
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
import type { AIProvider } from '../providers/AIProvider.ts'
import { assistantRequestSchema } from '../schemas/assistant.ts'
import { generateAssistantResponse } from '../services/assistantService.ts'
import { TamperedSafetyContextError } from '../services/contextValidator.ts'

async function readJsonBodyWithLimit(
  req: IncomingMessage,
  maxBytes: number,
): Promise<unknown> {
  const contentLengthHeader = req.headers['content-length']
  if (contentLengthHeader) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10)
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new HttpApiError(
        413,
        'PAYLOAD_TOO_LARGE',
        `Request payload exceeds the ${maxBytes}-byte limit.`,
      )
    }
  }

  const chunks: Buffer[] = []
  let totalBytes = 0

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    totalBytes += buf.length
    if (totalBytes > maxBytes) {
      throw new HttpApiError(
        413,
        'PAYLOAD_TOO_LARGE',
        `Request payload exceeds the ${maxBytes}-byte limit.`,
      )
    }
    chunks.push(buf)
  }

  const rawText = Buffer.concat(chunks).toString('utf8').trim()
  if (rawText.length === 0) {
    throw new HttpApiError(400, 'EMPTY_BODY', 'Request body is required.')
  }

  try {
    return JSON.parse(rawText) as unknown
  } catch {
    throw new HttpApiError(400, 'INVALID_JSON', 'Request body must be valid JSON.')
  }
}

export async function handleAssistantRespond(
  req: IncomingMessage,
  res: ServerResponse,
  deps: {
    config: ServerConfig
    provider: AIProvider | null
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
            message: 'Too many assistant requests. Please wait and retry shortly.',
          },
        },
        rateHeaders,
      )
      return
    }

    const rawBody = await readJsonBodyWithLimit(req, deps.config.maxBodyBytes)
    const parsed = assistantRequestSchema.safeParse(rawBody)
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]
      throw new HttpApiError(
        400,
        'INVALID_REQUEST',
        firstIssue
          ? `${firstIssue.path.join('.') || 'request'}: ${firstIssue.message}`
          : 'Request payload failed validation.',
      )
    }

    const abortController = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort()
      }
    })

    try {
      const result = await generateAssistantResponse(
        parsed.data,
        { config: deps.config, provider: deps.provider },
        abortController.signal,
      )
      sendJson(res, 200, result, rateHeaders)
    } catch (err) {
      if (err instanceof TamperedSafetyContextError) {
        throw new HttpApiError(400, 'TAMPERED_SAFETY_CONTEXT', err.message)
      }
      throw err
    }
  } catch (error) {
    handleRouteError(res, error)
  }
}
