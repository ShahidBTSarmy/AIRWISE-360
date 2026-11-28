export type ConfiguredProviderId = 'none' | 'gemini' | 'openai'

export interface ServerConfig {
  port: number
  allowedOrigins: string[]
  trustProxy: boolean
  aiProvider: ConfiguredProviderId
  geminiApiKey: string | null
  geminiModel: string
  openAiApiKey: string | null
  openAiModel: string
  openAiBaseUrl: string
  openAqApiKey: string | null
  aiTimeoutMs: number
  aiMaxOutputTokens: number
  rateLimitMax: number
  rateLimitWindowMs: number
  maxBodyBytes: number
}

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min = 1,
  max = 10_000_000,
): number {
  if (!raw) {
    return fallback
  }
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback
  }
  return parsed
}

function parseProviderId(raw: string | undefined): ConfiguredProviderId {
  const normalized = (raw ?? 'none').trim().toLowerCase()
  if (normalized === 'gemini' || normalized === 'openai') {
    return normalized
  }
  return 'none'
}

export function loadServerConfig(
  env: Record<string, string | undefined> = process.env,
): ServerConfig {
  const originsRaw =
    env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173'
  const allowedOrigins = originsRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)

  const geminiApiKey = env.GEMINI_API_KEY?.trim() || null
  const openAiApiKey = env.OPENAI_API_KEY?.trim() || null
  const openAqApiKey = env.OPENAQ_API_KEY?.trim() || null

  return {
    port: parsePositiveInt(env.PORT, 8787, 1, 65535),
    allowedOrigins,
    trustProxy: (env.TRUST_PROXY ?? 'false').trim().toLowerCase() === 'true',
    aiProvider: parseProviderId(env.AI_PROVIDER),
    geminiApiKey,
    geminiModel: env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash',
    openAiApiKey,
    openAiModel: env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
    openAiBaseUrl: (
      env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1'
    ).replace(/\/+$/, ''),
    openAqApiKey,
    aiTimeoutMs: parsePositiveInt(env.AI_TIMEOUT_MS, 10_000, 500, 60_000),
    aiMaxOutputTokens: parsePositiveInt(env.AI_MAX_OUTPUT_TOKENS, 900, 100, 4096),
    rateLimitMax: parsePositiveInt(env.RATE_LIMIT_MAX, 20, 1, 1000),
    rateLimitWindowMs: parsePositiveInt(
      env.RATE_LIMIT_WINDOW_MS,
      60_000,
      1000,
      3_600_000,
    ),
    maxBodyBytes: parsePositiveInt(env.MAX_BODY_BYTES, 65_536, 1024, 1_048_576),
  }
}
