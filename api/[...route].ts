import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServerHandler } from '../server/app.ts'

const handler = createServerHandler()

export default async function vercelHandler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  await handler(req, res)
}
