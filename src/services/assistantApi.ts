import { z } from 'zod'
import type {
  AssistantRequestPayload,
  AssistantResponsePayload,
} from '../types/assistant'
import { EnvironmentalApiError } from './httpClient'

const assistantResponseSchema = z.object({
  headline: z.string().min(1),
  answer: z.string().min(1),
  evidence: z.array(
    z.object({
      evidenceId: z.string().min(1),
      ruleId: z.string().nullable(),
      explanation: z.string().min(1),
    }),
  ),
  actionIds: z.array(z.string()),
  limitations: z.array(z.string()),
  generatedAt: z.string().min(1),
  responseSource: z.enum(['ai', 'deterministic_fallback']),
  fallbackReason: z.string().optional(),
  providerName: z.string().nullable().optional(),
})

export async function fetchAssistantResponse(
  payload: AssistantRequestPayload,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<AssistantResponsePayload> {
  const timeoutMs = options?.timeoutMs ?? 14000
  const controller = new AbortController()
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs)

  const parentSignal = options?.signal
  const onParentAbort = () => controller.abort()
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort()
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true })
    }
  }

  try {
    const response = await fetch('/api/assistant/respond', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    if (!response.ok) {
      let serverMessage = `Advisor backend returned HTTP ${response.status}.`
      try {
        const errBody = (await response.json()) as {
          error?: { message?: string }
        }
        if (errBody.error?.message) {
          serverMessage = errBody.error.message
        }
      } catch {
        // Ignore non-JSON error body
      }
      throw new EnvironmentalApiError(
        'HTTP_ERROR',
        serverMessage,
        response.status,
      )
    }

    const rawJson: unknown = await response.json()
    const parsed = assistantResponseSchema.safeParse(rawJson)
    if (!parsed.success) {
      throw new EnvironmentalApiError(
        'VALIDATION_ERROR',
        'Advisor response failed schema validation.',
      )
    }

    return parsed.data
  } catch (error) {
    if (error instanceof EnvironmentalApiError) {
      throw error
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      if (parentSignal?.aborted) {
        throw error
      }
      throw new EnvironmentalApiError(
        'TIMEOUT_ERROR',
        'Advisor request timed out. Please retry.',
      )
    }
    throw new EnvironmentalApiError(
      'NETWORK_ERROR',
      'Unable to reach the AIRWISE Intelligence backend.',
    )
  } finally {
    globalThis.clearTimeout(timer)
    parentSignal?.removeEventListener('abort', onParentAbort)
  }
}
