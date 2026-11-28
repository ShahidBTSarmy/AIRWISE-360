import type {
  AllowedContextReferences,
  AssistantEvidenceItem,
  AssistantRequestPayload,
  AssistantResponsePayload,
} from '../../src/types/assistant.ts'
import { AIProviderError } from '../providers/AIProvider.ts'
import { aiStructuredDraftSchema } from '../schemas/assistant.ts'

function hasUnsafeContradictionOrFabrication(
  answerText: string,
  request: AssistantRequestPayload,
): string | null {
  const lower = answerText.toLowerCase()
  const { environmentalContext, householdReport } = request

  // Never allow AI to dismiss an active warning/alert as completely safe
  if (
    (householdReport.overallSeverity === 'alert' ||
      householdReport.overallSeverity === 'warning') &&
    /(completely safe|zero risk|no health risk|no risk at all|safe for everyone outdoors without)/i.test(
      lower,
    )
  ) {
    return 'AI output contradicted elevated deterministic household risk.'
  }

  // Never allow AI to claim current US AQI is a concrete number when currentUsAqi is null
  if (
    environmentalContext.currentUsAqi === null &&
    /current\s+(?:us\s+)?aqi\s+(?:is|of|at)\s+\d+/i.test(lower)
  ) {
    return 'AI output fabricated a numeric current AQI when currentUsAqi is null.'
  }

  // Never allow AI to claim measurements come from official ground stations
  if (
    /(official ground station|epa ground monitor measurement|direct sensor reading at your street)/i.test(
      lower,
    )
  ) {
    return 'AI output misrepresented atmospheric forecast model data as ground-station telemetry.'
  }

  // Never allow AI to fabricate numeric PM2.5 when pm2_5 is null/absent
  const pm25Reading = environmentalContext.pollutants.find(
    (p) => p.key === 'pm2_5',
  )
  if (
    (!pm25Reading || pm25Reading.value === null) &&
    /(?:current\s+)?pm\s*2\.?5\s+(?:is|of|at|=)\s+\d+/i.test(lower)
  ) {
    return 'AI output fabricated a numeric PM2.5 reading when pm2_5 is unavailable.'
  }

  // Never allow AI to recommend opening windows when ventilation gate is not recommended
  const ventRec = householdReport.indoorIntelligence.find(
    (r) => r.topic === 'ventilation_timing',
  )
  if (
    ventRec &&
    ventRec.status !== 'recommended' &&
    /\b(?:you can|it is safe to|safe to|go ahead and|feel free to|we recommend)\s+open(?:ing)?\s+(?:all\s+|your\s+|the\s+)?windows?\b/i.test(
      lower,
    )
  ) {
    return 'AI output recommended opening windows while deterministic ventilation gates disallow it.'
  }

  return null
}

export function validateAndSanitizeAIResponse(
  rawOutput: unknown,
  request: AssistantRequestPayload,
  refs: AllowedContextReferences,
  providerName: string,
): AssistantResponsePayload {
  const parsed = aiStructuredDraftSchema.safeParse(rawOutput)
  if (!parsed.success) {
    throw new AIProviderError(
      'PROVIDER_INVALID_OUTPUT',
      'AI response failed structured output schema validation.',
    )
  }

  const draft = parsed.data
  const contradictionReason = hasUnsafeContradictionOrFabrication(
    `${draft.headline} ${draft.answer}`,
    request,
  )
  if (contradictionReason) {
    throw new AIProviderError('PROVIDER_INVALID_OUTPUT', contradictionReason)
  }

  // Strictly filter evidenceIds and ruleIds against supplied allowlists
  const sanitizedEvidence: AssistantEvidenceItem[] = []
  const seenEvidence = new Set<string>()
  for (const item of draft.evidence) {
    if (!refs.allowedEvidenceIds.has(item.evidenceId)) {
      continue
    }
    if (seenEvidence.has(item.evidenceId)) {
      continue
    }
    if (item.ruleId !== null && !refs.allowedRuleIds.has(item.ruleId)) {
      continue
    }
    seenEvidence.add(item.evidenceId)
    sanitizedEvidence.push({
      evidenceId: item.evidenceId,
      ruleId: item.ruleId,
      explanation: item.explanation,
    })
  }

  if (sanitizedEvidence.length === 0) {
    throw new AIProviderError(
      'PROVIDER_INVALID_OUTPUT',
      'AI response contained no valid evidence references from supplied context.',
    )
  }

  // Strictly filter actionIds against supplied action plan
  const sanitizedActionIds = Array.from(
    new Set(
      draft.actionIds.filter((id) => refs.allowedActionIds.has(id)),
    ),
  )

  const limitations = Array.from(
    new Set([
      ...draft.limitations,
      `Source: ${request.environmentalContext.provider} (gridded atmospheric forecast, not a local ground station).`,
      'Informational environmental guidance only — not a medical diagnosis or exposure guarantee.',
    ]),
  ).slice(0, 5)

  return {
    headline: draft.headline,
    answer: draft.answer,
    evidence: sanitizedEvidence,
    actionIds: sanitizedActionIds,
    limitations,
    generatedAt: new Date().toISOString(),
    responseSource: 'ai',
    providerName,
  }
}
