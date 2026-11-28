export type ApiErrorCode =
  | 'NETWORK_ERROR'
  | 'HTTP_ERROR'
  | 'VALIDATION_ERROR'
  | 'TIMEOUT_ERROR'

export class EnvironmentalApiError extends Error {
  readonly code: ApiErrorCode
  readonly status?: number

  constructor(code: ApiErrorCode, message: string, status?: number) {
    super(message)
    this.name = 'EnvironmentalApiError'
    this.code = code
    this.status = status
  }
}

export async function fetchValidatedJson<T>(
  url: string,
  parse: (raw: unknown) => { success: true; data: T } | { success: false; error: unknown },
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 12000
  const controller = new AbortController()
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs)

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
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new EnvironmentalApiError(
        'HTTP_ERROR',
        `Environmental service returned HTTP ${response.status} (${response.statusText || 'Request failed'}).`,
        response.status,
      )
    }

    const rawJson: unknown = await response.json()
    const parsed = parse(rawJson)
    if (!parsed.success) {
      throw new EnvironmentalApiError(
        'VALIDATION_ERROR',
        'Environmental API response failed schema validation.',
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
        'Request to environmental service timed out. Please retry.',
      )
    }
    throw new EnvironmentalApiError(
      'NETWORK_ERROR',
      error instanceof Error
        ? `Unable to reach environmental service: ${error.message}`
        : 'Unable to reach environmental service.',
    )
  } finally {
    globalThis.clearTimeout(timeoutId)
    parentSignal?.removeEventListener('abort', onParentAbort)
  }
}
