import {
  buildPollutantReadings,
  interpretUsAqi,
} from '../../src/engine/aqi.ts'
import { evaluateHouseholdFromSummary } from '../../src/engine/safetyRules.ts'
import type { PollutantKey } from '../../src/types/airQuality.ts'
import type {
  AllowedContextReferences,
  AssistantRequestPayload,
} from '../../src/types/assistant.ts'
import type { SafetySeverity } from '../../src/types/safety.ts'

const SEVERITY_RANK: Record<SafetySeverity, number> = {
  info: 0,
  caution: 1,
  warning: 2,
  alert: 3,
}

export class TamperedSafetyContextError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TamperedSafetyContextError'
  }
}

function collectCanonicalIds(report: AssistantRequestPayload['householdReport']) {
  const ruleIds = new Set<string>()
  const actionIds = new Set<string>()

  for (const alert of report.forecastAlerts) {
    for (const id of alert.ruleIds) {
      ruleIds.add(id)
    }
  }
  for (const member of report.memberAssessments) {
    for (const rule of member.triggeredRules) {
      ruleIds.add(rule.ruleId)
    }
  }
  for (const indoor of report.indoorIntelligence) {
    ruleIds.add(indoor.ruleId)
  }
  for (const action of report.dailyActionPlan) {
    actionIds.add(action.id)
    for (const id of action.triggeredRuleIds) {
      ruleIds.add(id)
    }
  }

  return { ruleIds, actionIds }
}

/**
 * Treats frontend-submitted householdReport as untrusted: recomputes the authoritative
 * HouseholdIntelligenceReport on the server from environmentalContext + selectedProfileIds,
 * rejects tampered downgrades / unverified rule or action IDs, and returns the server-verified report.
 */
function sanitizePlaceLabel(value: string): string {
  return value.replace(/[<>]/g, '').replace(/[\r\n]+/g, ' ').trim()
}

export function verifyAndRecomputeRequest(
  request: AssistantRequestPayload,
): AssistantRequestPayload {
  const { environmentalContext, householdReport: clientReport } = request
  const sanitizedEnvironmentalContext = {
    ...environmentalContext,
    locationName: sanitizePlaceLabel(environmentalContext.locationName),
    locationRegion: sanitizePlaceLabel(environmentalContext.locationRegion),
  }

  const valueMap: Partial<Record<PollutantKey, number | null>> = {}
  const unitMap: Partial<Record<PollutantKey, string>> = {}
  for (const p of environmentalContext.pollutants) {
    valueMap[p.key] = p.value
    unitMap[p.key] = p.unit
  }

  const serverPollutants = buildPollutantReadings(valueMap, unitMap)
  const serverInterpretation = interpretUsAqi(
    environmentalContext.currentUsAqi,
    environmentalContext.aqiSource === 'reported'
      ? []
      : serverPollutants.map((p) => p.subIndexUsAqi),
  )

  const serverReport = evaluateHouseholdFromSummary({
    selectedProfileIds: clientReport.selectedProfileIds,
    interpretation: serverInterpretation,
    pollutants: serverPollutants,
    forecastSummary: environmentalContext.forecastSummary,
    isStale: environmentalContext.isStale,
  })

  if (
    SEVERITY_RANK[clientReport.overallSeverity] <
    SEVERITY_RANK[serverReport.overallSeverity]
  ) {
    throw new TamperedSafetyContextError(
      'Submitted household severity is weaker than deterministic environmental safety rules.',
    )
  }

  const clientVent = clientReport.indoorIntelligence.find(
    (r) => r.topic === 'ventilation_timing',
  )
  const serverVent = serverReport.indoorIntelligence.find(
    (r) => r.topic === 'ventilation_timing',
  )
  if (
    clientVent?.status === 'recommended' &&
    serverVent?.status !== 'recommended'
  ) {
    throw new TamperedSafetyContextError(
      'Submitted ventilation recommendation contradicts deterministic safety gates.',
    )
  }

  const serverIds = collectCanonicalIds(serverReport)
  const clientIds = collectCanonicalIds(clientReport)

  for (const ruleId of clientIds.ruleIds) {
    if (!serverIds.ruleIds.has(ruleId)) {
      throw new TamperedSafetyContextError(
        `Submitted safety rule "${ruleId}" is not authorized by deterministic rules for this context.`,
      )
    }
  }

  for (const actionId of clientIds.actionIds) {
    if (!serverIds.actionIds.has(actionId)) {
      throw new TamperedSafetyContextError(
        `Submitted daily action "${actionId}" is not authorized by deterministic rules for this context.`,
      )
    }
  }

  return {
    ...request,
    environmentalContext: sanitizedEnvironmentalContext,
    householdReport: serverReport,
  }
}

export function extractAllowedReferences(
  request: AssistantRequestPayload,
): AllowedContextReferences {
  const { environmentalContext, householdReport } = request
  const evidenceCatalog: AllowedContextReferences['evidenceCatalog'] = []
  const allowedEvidenceIds = new Set<string>()
  const allowedRuleIds = new Set<string>()
  const allowedActionIds = new Set<string>()

  const pushEvidence = (
    evidenceId: string,
    ruleId: string | null,
    summary: string,
  ) => {
    if (allowedEvidenceIds.has(evidenceId)) {
      return
    }
    allowedEvidenceIds.add(evidenceId)
    if (ruleId) {
      allowedRuleIds.add(ruleId)
    }
    evidenceCatalog.push({ evidenceId, ruleId, summary })
  }

  pushEvidence(
    'ev-current-aqi',
    null,
    environmentalContext.currentUsAqi !== null
      ? `Current modeled US AQI in ${environmentalContext.locationName} is ${environmentalContext.currentUsAqi} (${environmentalContext.aqiCategoryLabel}, source: ${environmentalContext.aqiSource}) at ${environmentalContext.observationTimestamp ?? 'unavailable timestamp'} ${environmentalContext.timezoneAbbreviation}.`
      : `Current US AQI in ${environmentalContext.locationName} is unavailable (missing) at ${environmentalContext.observationTimestamp ?? 'unavailable timestamp'} ${environmentalContext.timezoneAbbreviation}.`,
  )

  pushEvidence(
    'ev-provenance',
    null,
    `Data source is ${environmentalContext.provider} (${environmentalContext.sourceType} — gridded atmospheric model, not a direct ground station). Stale: ${environmentalContext.isStale ? 'yes' : 'no'}.`,
  )

  if (environmentalContext.dominantPollutantLabel) {
    pushEvidence(
      'ev-dominant-pollutant',
      null,
      `Dominant pollutant by instantaneous sub-index: ${environmentalContext.dominantPollutantLabel}.`,
    )
  }

  for (const pollutant of environmentalContext.pollutants) {
    pushEvidence(
      `ev-pollutant-${pollutant.key}`,
      null,
      pollutant.value !== null
        ? `${pollutant.shortLabel}: ${pollutant.value} ${pollutant.unit} (category: ${pollutant.categoryId})`
        : `${pollutant.shortLabel}: unavailable (null)`,
    )
  }

  if (environmentalContext.forecastSummary.cleanestWindow) {
    const win = environmentalContext.forecastSummary.cleanestWindow
    pushEvidence(
      'ev-clean-window',
      'FORECAST-CLEAN-WINDOW',
      `Cleanest 3-hour window: ${win.startTime} to ${win.endTime}, avg US AQI ${win.averageAqi} (min ${win.minAqi}).`,
    )
  }

  if (environmentalContext.forecastSummary.peakPollutionHour) {
    const peak = environmentalContext.forecastSummary.peakPollutionHour
    pushEvidence(
      'ev-peak-hour',
      null,
      `Peak 24h forecast hour: ${peak.time} at US AQI ${peak.usAqi}.`,
    )
  }

  for (const alert of householdReport.forecastAlerts) {
    for (const rId of alert.ruleIds) {
      allowedRuleIds.add(rId)
    }
    pushEvidence(
      `ev-alert-${alert.id}`,
      alert.ruleIds[0] ?? null,
      `${alert.title} (${alert.severity}, ${alert.timeWindow}): ${alert.supportingMeasurements.join('; ')}`,
    )
  }

  for (const member of householdReport.memberAssessments) {
    for (const rule of member.triggeredRules) {
      allowedRuleIds.add(rule.ruleId)
    }
    pushEvidence(
      `ev-member-${member.profileId}`,
      member.triggeredRules[0]?.ruleId ?? null,
      `${member.profileLabel} severity is ${member.overallSeverity}: ${member.summaryHeadline}`,
    )
  }

  for (const indoor of householdReport.indoorIntelligence) {
    allowedRuleIds.add(indoor.ruleId)
    pushEvidence(
      `ev-indoor-${indoor.id}`,
      indoor.ruleId,
      `${indoor.title} (${indoor.status}): ${indoor.supportingMeasurement}`,
    )
  }

  for (const action of householdReport.dailyActionPlan) {
    allowedActionIds.add(action.id)
    for (const rId of action.triggeredRuleIds) {
      allowedRuleIds.add(rId)
    }
    pushEvidence(
      `ev-action-${action.id}`,
      action.triggeredRuleIds[0] ?? null,
      `${action.title} [${action.priority}] (${action.recommendedTime})`,
    )
  }

  return {
    evidenceCatalog,
    allowedEvidenceIds,
    allowedRuleIds,
    allowedActionIds,
    selectedProfileIds: householdReport.selectedProfileIds,
  }
}
