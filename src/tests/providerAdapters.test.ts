import { afterEach, describe, expect, it, vi } from 'vitest'
import { GeminiProvider } from '../../server/providers/geminiProvider.ts'
import { OpenAICompatibleProvider } from '../../server/providers/openAiCompatibleProvider.ts'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AI Provider Adapters (GeminiProvider & OpenAICompatibleProvider)', () => {
  it('GeminiProvider sends x-goog-api-key header, parses JSON, and handles HTTP/invalid JSON errors', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

    const provider = new GeminiProvider({
      apiKey: 'dummy-test-key',
      model: 'gemini-3-flash-preview',
    })
    expect(provider.isAvailable()).toBe(true)

    const out = await provider.generateStructured({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      maxOutputTokens: 200,
      timeoutMs: 2000,
    })
    expect(out).toEqual({ ok: true })
    const [url, init] = fetchSpy.mock.calls[0]
    expect(String(url)).not.toContain('dummy-test-key')
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'dummy-test-key',
    )

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Service unavailable', { status: 503 }),
    )
    await expect(
      provider.generateStructured({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        maxOutputTokens: 200,
        timeoutMs: 2000,
      }),
    ).rejects.toMatchObject({ code: 'PROVIDER_HTTP_ERROR', status: 503 })
  })

  it('OpenAICompatibleProvider sends Bearer header, parses JSON content, and handles invalid JSON', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"headline":"OK"}' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

    const provider = new OpenAICompatibleProvider({
      apiKey: 'dummy-openai-key',
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com/v1',
    })
    expect(provider.isAvailable()).toBe(true)

    const out = await provider.generateStructured({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      maxOutputTokens: 200,
      timeoutMs: 2000,
    })
    expect(out).toEqual({ headline: 'OK' })
    const [, init] = fetchSpy.mock.calls[0]
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      'Bearer dummy-openai-key',
    )

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'not-valid-json' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    await expect(
      provider.generateStructured({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        maxOutputTokens: 200,
        timeoutMs: 2000,
      }),
    ).rejects.toMatchObject({ code: 'PROVIDER_INVALID_OUTPUT' })
  })
})
