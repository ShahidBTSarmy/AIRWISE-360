import type {
  AssistantRequestPayload,
  AssistantResponsePayload,
} from '../../src/types/assistant.ts'
import type { ServerConfig } from '../config.ts'
import { buildGroundedPrompts } from '../prompts/grounding.ts'
import { AIProviderError, type AIProvider } from '../providers/AIProvider.ts'
import {
  extractAllowedReferences,
  verifyAndRecomputeRequest,
} from './contextValidator.ts'
import { buildDeterministicFallbackResponse } from './deterministicFallback.ts'
import { validateAndSanitizeAIResponse } from './responseValidator.ts'

export interface AssistantServiceDeps {
  config: ServerConfig
  provider: AIProvider | null
}

export async function generateAssistantResponse(
  request: AssistantRequestPayload,
  deps: AssistantServiceDeps,
  signal?: AbortSignal,
): Promise<AssistantResponsePayload> {
  const verifiedRequest = verifyAndRecomputeRequest(request)
  const refs = extractAllowedReferences(verifiedRequest)

  if (!deps.provider || !deps.provider.isAvailable()) {
    return buildDeterministicFallbackResponse(
      verifiedRequest,
      refs,
      'No external AI provider credentials are configured on the server.',
    )
  }

  const { systemPrompt, userPrompt } = buildGroundedPrompts(
    verifiedRequest,
    refs,
  )

  try {
    const rawOutput = await deps.provider.generateStructured({
      systemPrompt,
      userPrompt,
      maxOutputTokens: deps.config.aiMaxOutputTokens,
      timeoutMs: deps.config.aiTimeoutMs,
      signal,
    })

    return validateAndSanitizeAIResponse(
      rawOutput,
      verifiedRequest,
      refs,
      deps.provider.name,
    )
  } catch (error) {
    const reason =
      error instanceof AIProviderError
        ? error.message
        : 'AI provider failed unexpectedly.'
    return buildDeterministicFallbackResponse(verifiedRequest, refs, reason)
  }
}
