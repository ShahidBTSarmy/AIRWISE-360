import {
  AIProviderError,
  type AIProvider,
  type StructuredGenerationRequest,
} from './AIProvider.ts'

export class GeminiProvider implements AIProvider {
  readonly name: string
  private readonly apiKey: string | null
  private readonly model: string

  constructor(options: { apiKey: string | null; model: string }) {
    this.apiKey = options.apiKey
    this.model = options.model
    this.name = `gemini:${options.model}`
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
        'Gemini API key is not configured.',
      )
    }

    const controller = new AbortController()
    const timer = globalThis.setTimeout(
      () => controller.abort(),
      request.timeoutMs,
    )
    const onParentAbort = () => controller.abort()
    request.signal?.addEventListener('abort', onParentAbort, { once: true })

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: request.systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: request.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.15,
            maxOutputTokens: request.maxOutputTokens,
            responseMimeType: 'application/json',
          },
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
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>
          }
        }>
      }

      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text
      if (!text) {
        throw new AIProviderError(
          'PROVIDER_INVALID_OUTPUT',
          'Gemini response did not contain JSON text.',
        )
      }

      try {
        return JSON.parse(text) as unknown
      } catch {
        throw new AIProviderError(
          'PROVIDER_INVALID_OUTPUT',
          'Gemini response text was not valid JSON.',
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
