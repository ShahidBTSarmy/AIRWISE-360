import type { ServerResponse } from 'node:http'

export class HttpApiError extends Error {
  readonly statusCode: number
  readonly code: string

  constructor(statusCode: number, code: string, message: string) {
    super(message)
    this.name = 'HttpApiError'
    this.statusCode = statusCode
    this.code = code
  }
}

export function sendJson(
  res: ServerResponse,
  statusCode: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): void {
  const payload = JSON.stringify(body)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end(payload)
}

export function handleRouteError(res: ServerResponse, error: unknown): void {
  if (error instanceof HttpApiError) {
    sendJson(res, error.statusCode, {
      error: {
        code: error.code,
        message: error.message,
      },
    })
    return
  }

  // Never leak internal stack traces or secrets
  sendJson(res, 500, {
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred while processing the request.',
    },
  })
}
