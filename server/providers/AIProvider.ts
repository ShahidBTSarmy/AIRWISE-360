export type AIProviderErrorCode =
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_TIMEOUT'
  | 'PROVIDER_HTTP_ERROR'
  | 'PROVIDER_INVALID_OUTPUT'

export class AIProviderError extends Error {
  readonly code: AIProviderErrorCode
  readonly status?: number

  constructor(code: AIProviderErrorCode, message: string, status?: number) {
    super(message)
    this.name = 'AIProviderError'
    this.code = code
    this.status = status
  }
}

export interface StructuredGenerationRequest {
  systemPrompt: string
  userPrompt: string
  maxOutputTokens: number
  timeoutMs: number
  signal?: AbortSignal
}

export interface AIProvider {
  readonly name: string
  isAvailable(): boolean
  generateStructured(request: StructuredGenerationRequest): Promise<unknown>
}
