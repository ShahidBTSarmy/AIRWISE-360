import type { IncomingMessage } from 'node:http'

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetEpochSeconds: number
}

export function getClientIpKey(
  req: IncomingMessage,
  trustProxy: boolean,
): string {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for']
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
      return forwarded.split(',')[0].trim()
    }
  }
  return req.socket.remoteAddress ?? 'unknown'
}

export class SlidingWindowRateLimiter {
  private readonly maxRequests: number
  private readonly windowMs: number
  private readonly buckets = new Map<string, number[]>()

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests
    this.windowMs = windowMs
  }

  check(clientKey: string, nowMs: number = Date.now()): RateLimitResult {
    const windowStart = nowMs - this.windowMs
    const existing = this.buckets.get(clientKey) ?? []
    const recent = existing.filter((ts) => ts > windowStart)

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? nowMs
      this.buckets.set(clientKey, recent)
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        resetEpochSeconds: Math.ceil((oldest + this.windowMs) / 1000),
      }
    }

    recent.push(nowMs)
    this.buckets.set(clientKey, recent)

    // Prune stale keys periodically to bound memory
    if (this.buckets.size > 1000) {
      for (const [key, timestamps] of this.buckets.entries()) {
        if (timestamps.every((ts) => ts <= windowStart)) {
          this.buckets.delete(key)
        }
      }
    }

    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - recent.length),
      resetEpochSeconds: Math.ceil((nowMs + this.windowMs) / 1000),
    }
  }
}
