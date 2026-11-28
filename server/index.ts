import { createServer } from 'node:http'
import { createServerHandler } from './app.ts'
import { loadServerConfig } from './config.ts'
import { createAIProvider } from './providers/providerFactory.ts'

const config = loadServerConfig()
const provider = createAIProvider(config)
const handler = createServerHandler({ config, provider })

const server = createServer((req, res) => {
  void handler(req, res)
})

server.listen(config.port, () => {
  const providerStatus = provider
    ? `configured (${provider.name})`
    : 'unconfigured (deterministic fallback active)'
  console.log(
    `AIRWISE 360 backend listening on http://localhost:${config.port} | AI provider: ${providerStatus}`,
  )
})
