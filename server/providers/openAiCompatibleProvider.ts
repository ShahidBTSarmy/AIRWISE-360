import {
  AIProviderError,
  type AIProvider,
  type StructuredGenerationRequest,
} from './AIProvider.ts'

export class OpenAICompatibleProvider implements AIProvider {
  readonly name: string
  private readonly apiKey: string | null
  private readonly model: string
  private readonly baseUrl: string

  constructor(options: {
    apiKey: string | null
    model: string
    baseUrl: string
  }) {
    this.apiKey = options.apiKey
    this.model = options.model
    this.baseUrl = options.baseUrl.replace(/\/+$/, '')
    this.name = `openai:${options.model}`
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0)
  }

  async generateStructured(
    request: StructuredGenerationRequest,
  ): Promise<unknown> {
    if (!this.apiKey) {
      throw new AIProviderError(
        'PROVIDER_UNAVAILABLE',
        'OpenAI-compatible API key is not configured.',
      )
    }

    const controller = new AbortController()
    const timer = globalThis.setTimeout(
      () => controller.abort(),
      request.timeoutMs,
    )
    const onParentAbort = () => controller.abort()
    request.signal?.addEventListener('abort', onParentAbort, { once: true })

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          temperature: 0.15,
          max_tokens: request.maxOutputTokens,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: request.systemPrompt },
            { role: 'user', content: request.userPrompt },
          ],
        }),
      })

      if (!response.ok) {
        throw new AIProviderError(
          'PROVIDER_HTTP_ERROR',
          `AI provider returned HTTP ${response.status}.`,
          response.status,
        )
      }

      const payload = (await response.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null
          }
        }>
      }

      const content = payload.choices?.[0]?.message?.content
      if (!content) {
        throw new AIProviderError(
          'PROVIDER_INVALID_OUTPUT',
          'OpenAI-compatible response did not contain structured JSON content.',
        )
      }

      try {
        return JSON.parse(content) as unknown
      } catch {
        throw new AIProviderError(
          'PROVIDER_INVALID_OUTPUT',
          'OpenAI-compatible response content was not valid JSON.',
        )
      }
    } catch (error) {
      if (error instanceof AIProviderError) {
        throw error
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new AIProviderError(
          'PROVIDER_TIMEOUT',
          'AI provider request timed out.',
        )
      }
      throw new AIProviderError(
        'PROVIDER_HTTP_ERROR',
        'AI provider network request failed.',
      )
    } finally {
      globalThis.clearTimeout(timer)
      request.signal?.removeEventListener('abort', onParentAbort)
    }
  }
}
