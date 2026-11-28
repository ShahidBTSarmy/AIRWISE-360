import type { ServerConfig } from '../config.ts'
import type { AIProvider } from './AIProvider.ts'
import { GeminiProvider } from './geminiProvider.ts'
import { OpenAICompatibleProvider } from './openAiCompatibleProvider.ts'

export function createAIProvider(config: ServerConfig): AIProvider | null {
  if (config.aiProvider === 'gemini') {
    const provider = new GeminiProvider({
      apiKey: config.geminiApiKey,
      model: config.geminiModel,
    })
    return provider.isAvailable() ? provider : null
  }

  if (config.aiProvider === 'openai') {
    const provider = new OpenAICompatibleProvider({
      apiKey: config.openAiApiKey,
      model: config.openAiModel,
      baseUrl: config.openAiBaseUrl,
    })
    return provider.isAvailable() ? provider : null
  }

  return null
}
