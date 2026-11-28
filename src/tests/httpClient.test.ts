import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { EnvironmentalApiError, fetchValidatedJson } from '../services/httpClient'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('httpClient fetchValidatedJson', () => {
  const sampleSchema = z.object({ ok: z.boolean() })

  it('throws HTTP_ERROR on non-OK HTTP status', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Not found', { status: 404, statusText: 'Not Found' }),
    )

    await expect(
      fetchValidatedJson('https://example.test/api', (raw) =>
        sampleSchema.safeParse(raw),
      ),
    ).rejects.toMatchObject({
      name: 'EnvironmentalApiError',
      code: 'HTTP_ERROR',
      status: 404,
    })
  })

  it('throws VALIDATION_ERROR when JSON payload fails Zod schema', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: 'invalid' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await expect(
      fetchValidatedJson('https://example.test/api', (raw) =>
        sampleSchema.safeParse(raw),
      ),
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    })
  })

  it('throws NETWORK_ERROR when fetch rejects with a network failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new Error('Failed to fetch'),
    )

    await expect(
      fetchValidatedJson('https://example.test/api', (raw) =>
        sampleSchema.safeParse(raw),
      ),
    ).rejects.toBeInstanceOf(EnvironmentalApiError)
  })
})
