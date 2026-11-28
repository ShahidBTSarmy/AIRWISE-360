import type {
  AllowedContextReferences,
  AssistantEvidenceItem,
  AssistantRequestPayload,
  AssistantResponsePayload,
} from '../../src/types/assistant.ts'

const FALLBACK_NOTICE =
  'AI unavailable — showing verified AIRWISE recommendations.'

const AIR_QUALITY_TOPIC_PATTERN =
  /\b(air|aqi|pm2\.?5|pm10|ozone|o3|no2|so2|co|pollut|smoke|haze|smog|window|ventilat|hepa|filter|mask|respirator|n95|ffp2|outdoor|outside|indoor|inside|play|exercise|run|walk|commute|spike|forecast|morning|evening|afternoon|tomorrow|today|family|child|children|elderly|asthma|respiratory|worker|athlete|clean|cooking|action|briefing|protect|risk|why|what|which|when|how)\b/i

function formatTimeShort(iso: string): string {
  const parts = iso.split('T')
  return parts[1] ? parts[1].slice(0, 5) : iso
}

function buildBaseLimitations(request: AssistantRequestPayload): string[] {
  const { environmentalContext, householdReport } = request
  const list: string[] = [
    FALLBACK_NOTICE,
    `Atmospheric model forecast (${environmentalContext.sourceType}), not an official ground monitoring station.`,
  ]
  if (environmentalContext.currentUsAqi === null) {
    list.push('Current composite US AQI is unavailable in this observation.')
  }
  const missingSpecies = environmentalContext.pollutants
    .filter((p) => p.value === null)
    .map((p) => p.shortLabel)
  if (missingSpecies.length > 0) {
    list.push(`Unavailable pollutant readings: ${missingSpecies.join(', ')}.`)
  }
  if (environmentalContext.isStale) {
    list.push(
      `Observation timestamp is stale (${environmentalContext.staleAgeMinutes ?? 'unknown'} minutes old).`,
    )
  }
  list.push(householdReport.modelUncertaintyNote)
  return list.slice(0, 5)
}

function pickEvidence(
  refs: AllowedContextReferences,
  preferredIds: string[],
): AssistantEvidenceItem[] {
  const picked: AssistantEvidenceItem[] = []
  for (const id of preferredIds) {
    const found = refs.evidenceCatalog.find((e) => e.evidenceId === id)
    if (found) {
      picked.push({
        evidenceId: found.evidenceId,
        ruleId: found.ruleId,
        explanation: found.summary,
      })
    }
  }
  if (picked.length === 0 && refs.evidenceCatalog.length > 0) {
    const first = refs.evidenceCatalog[0]
    picked.push({
      evidenceId: first.evidenceId,
      ruleId: first.ruleId,
      explanation: first.summary,
    })
  }
  return picked.slice(0, 6)
}

function buildDailyBriefingFallback(
  request: AssistantRequestPayload,
  refs: AllowedContextReferences,
  fallbackReason: string,
): AssistantResponsePayload {
  const { environmentalContext, householdReport } = request
  const { forecastSummary } = environmentalContext
  const ventRec = householdReport.indoorIntelligence.find(
    (r) => r.topic === 'ventilation_timing',
  )

  const situationLine =
    environmentalContext.currentUsAqi !== null
      ? `1. Air Quality Situation (${environmentalContext.locationName}): Current modeled US AQI is ${environmentalContext.currentUsAqi} (${environmentalContext.aqiCategoryLabel}) as of ${environmentalContext.observationTimestamp ?? 'latest timestamp'} ${environmentalContext.timezoneAbbreviation}${environmentalContext.dominantPollutantLabel ? `, with ${environmentalContext.dominantPollutantLabel} as the highest instantaneous sub-index contributor` : ''}.`
      : `1. Air Quality Situation (${environmentalContext.locationName}): Current composite US AQI is unavailable, so AIRWISE applies precautionary missing-data safeguards.`

  const concernLine = `2. Primary Household Concern: Overall protection is ${householdReport.overallSeverity.toUpperCase()} driven by ${householdReport.mostProtectiveProfileLabel}. ${householdReport.conflictResolutionNote ?? householdReport.summaryHeadline}`

  const outdoorLine = forecastSummary.cleanestWindow
    ? `3. Best Outdoor Window: ${formatTimeShort(forecastSummary.cleanestWindow.startTime)}–${formatTimeShort(forecastSummary.cleanestWindow.endTime)} (3h avg US AQI ${forecastSummary.cleanestWindow.averageAqi}, min ${forecastSummary.cleanestWindow.minAqi}).`
    : '3. Best Outdoor Window: Unavailable due to missing hourly forecast points; avoid prolonged outdoor exertion until verified.'

  const cautionLine =
    forecastSummary.upcomingSpikes.length > 0
      ? `4. Periods Requiring Extra Caution: ${forecastSummary.upcomingSpikes
          .slice(0, 2)
          .map(
            (s) =>
              `${formatTimeShort(s.startTime)}–${formatTimeShort(s.endTime)} (${s.peakAqi !== null ? `peak AQI ${s.peakAqi}` : `PM₂.₅ ${s.peakPm25?.toFixed(1) ?? 'elevated'} µg/m³`})`,
          )
          .join('; ')}.`
      : forecastSummary.peakPollutionHour
        ? `4. Peak Forecast Hour: ${formatTimeShort(forecastSummary.peakPollutionHour.time)} (US AQI ${forecastSummary.peakPollutionHour.usAqi}).`
        : '4. Caution Periods: Forecast trajectory unavailable; monitor updates closely.'

  const indoorLine = ventRec
    ? `5. Indoor Air Guidance: ${ventRec.title} — ${ventRec.guidance}`
    : '5. Indoor Air Guidance: Keep filtration active and avoid indoor combustion sources.'

  const memberLines = `6. Member Protection: ${householdReport.memberAssessments
    .map((m) => `${m.profileLabel} (${m.overallSeverity.toUpperCase()}): ${m.outdoorGuidance}`)
    .join(' | ')}`

  const actionLines = `7. Prioritized Daily Actions: ${householdReport.dailyActionPlan
    .map(
      (a, i) =>
        `(${i + 1}) [${a.priority.toUpperCase()}] ${a.title} — ${a.recommendedTime} (${a.relevantFamilyMembers.join(', ')}; rules: ${a.triggeredRuleIds.join(', ')})`,
    )
    .join(' ')}`

  const preferredEvidence = [
    'ev-current-aqi',
    'ev-clean-window',
    'ev-peak-hour',
    ...householdReport.forecastAlerts.slice(0, 2).map((a) => `ev-alert-${a.id}`),
    ...(ventRec ? [`ev-indoor-${ventRec.id}`] : []),
    ...householdReport.memberAssessments
      .slice(0, 2)
      .map((m) => `ev-member-${m.profileId}`),
  ]

  return {
    headline: `${FALLBACK_NOTICE} (${environmentalContext.locationName} Daily Briefing)`,
    answer: [
      situationLine,
      concernLine,
      outdoorLine,
      cautionLine,
      indoorLine,
      memberLines,
      actionLines,
    ].join('\n\n'),
    evidence: pickEvidence(refs, preferredEvidence),
    actionIds: householdReport.dailyActionPlan.map((a) => a.id),
    limitations: buildBaseLimitations(request),
    generatedAt: new Date().toISOString(),
    responseSource: 'deterministic_fallback',
    fallbackReason,
    providerName: null,
  }
}

export function buildDeterministicFallbackResponse(
  request: AssistantRequestPayload,
  refs: AllowedContextReferences,
  fallbackReason: string,
): AssistantResponsePayload {
  if (request.mode === 'daily_briefing') {
    return buildDailyBriefingFallback(request, refs, fallbackReason)
  }

  const question = (request.question ?? '').trim()
  const lower = question.toLowerCase()
  const { environmentalContext, householdReport } = request
  const { forecastSummary } = environmentalContext
  const ventRec = householdReport.indoorIntelligence.find(
    (r) => r.topic === 'ventilation_timing',
  )
  const allActionIds = householdReport.dailyActionPlan.map((a) => a.id)

  // Off-topic guard
  if (question.length > 0 && !AIR_QUALITY_TOPIC_PATTERN.test(lower)) {
    return {
      headline: `${FALLBACK_NOTICE} (AIRWISE Scope Redirect)`,
      answer: `I can only help with urban air quality, indoor air safety, forecast windows, and household protection guidance for ${environmentalContext.locationName}. Try asking when to open windows, which family member needs the most protection, or when outdoor air is cleanest today.`,
      evidence: pickEvidence(refs, ['ev-current-aqi', 'ev-provenance']),
      actionIds: [],
      limitations: buildBaseLimitations(request),
      generatedAt: new Date().toISOString(),
      responseSource: 'deterministic_fallback',
      fallbackReason,
      providerName: null,
    }
  }

  // Intent 1: Windows / Ventilation
  if (/\b(window|ventilat|open|air out)\b/i.test(lower) && ventRec) {
    return {
      headline: `${FALLBACK_NOTICE} (${ventRec.title})`,
      answer: `${ventRec.guidance} Timing: ${ventRec.timingNote}. Supporting check (${ventRec.ruleId}): ${ventRec.supportingMeasurement}.`,
      evidence: pickEvidence(refs, [
        `ev-indoor-${ventRec.id}`,
        'ev-current-aqi',
        'ev-clean-window',
      ]),
      actionIds: householdReport.dailyActionPlan
        .filter((a) => a.category === 'indoor_air')
        .map((a) => a.id),
      limitations: buildBaseLimitations(request),
      generatedAt: new Date().toISOString(),
      responseSource: 'deterministic_fallback',
      fallbackReason,
      providerName: null,
    }
  }

  // Intent 2: Which member needs most protection
  if (/\b(who|which|member|vulnerable|most protection)\b/i.test(lower)) {
    const mostMember = householdReport.memberAssessments.find(
      (m) => m.profileId === householdReport.mostProtectiveProfileId,
    )
    return {
      headline: `${FALLBACK_NOTICE} (Priority Profile: ${householdReport.mostProtectiveProfileLabel})`,
      answer: `${householdReport.mostProtectiveProfileLabel} requires the highest protection level (${householdReport.overallSeverity.toUpperCase()}). ${householdReport.conflictResolutionNote ?? householdReport.summaryHeadline} ${mostMember ? `Guidance: ${mostMember.outdoorGuidance}` : ''}`.trim(),
      evidence: pickEvidence(refs, [
        `ev-member-${householdReport.mostProtectiveProfileId}`,
        'ev-current-aqi',
        ...householdReport.forecastAlerts.slice(0, 2).map((a) => `ev-alert-${a.id}`),
      ]),
      actionIds: allActionIds.slice(0, 3),
      limitations: buildBaseLimitations(request),
      generatedAt: new Date().toISOString(),
      responseSource: 'deterministic_fallback',
      fallbackReason,
      providerName: null,
    }
  }

  // Intent 3: Why is air quality getting worse / staying indoors / spike
  if (/\b(why|worse|deteriorat|spike|stay indoors|indoor)\b/i.test(lower)) {
    const spike = forecastSummary.upcomingSpikes[0]
    const parts: string[] = []
    if (environmentalContext.currentUsAqi !== null) {
      parts.push(
        `Current modeled US AQI in ${environmentalContext.locationName} is ${environmentalContext.currentUsAqi} (${environmentalContext.aqiCategoryLabel})${environmentalContext.dominantPollutantLabel ? ` with ${environmentalContext.dominantPollutantLabel} leading instantaneous pollutant sub-indices` : ''}.`,
      )
    } else {
      parts.push(
        `Current US AQI in ${environmentalContext.locationName} is unavailable, triggering precautionary safety rules.`,
      )
    }
    if (forecastSummary.deteriorationWindow) {
      parts.push(
        `The 12-hour forecast trajectory is ${forecastSummary.trendDirection}, rising by +${forecastSummary.deteriorationWindow.deltaAqi} AQI points to a peak of ${forecastSummary.deteriorationWindow.peakAqi}.`,
      )
    }
    if (spike) {
      parts.push(
        `An upcoming spike is projected for ${formatTimeShort(spike.startTime)}–${formatTimeShort(spike.endTime)} (${spike.peakAqi !== null ? `peak AQI ${spike.peakAqi}` : `peak PM₂.₅ ${spike.peakPm25?.toFixed(1) ?? 'elevated'} µg/m³`}).`,
      )
    }
    parts.push(
      `Household protection is ${householdReport.overallSeverity.toUpperCase()}: ${householdReport.summaryHeadline}`,
    )

    return {
      headline: `${FALLBACK_NOTICE} (Exposure & Forecast Drivers)`,
      answer: parts.join(' '),
      evidence: pickEvidence(refs, [
        'ev-current-aqi',
        'ev-dominant-pollutant',
        ...householdReport.forecastAlerts.slice(0, 2).map((a) => `ev-alert-${a.id}`),
        'ev-peak-hour',
      ]),
      actionIds: allActionIds.slice(0, 4),
      limitations: buildBaseLimitations(request),
      generatedAt: new Date().toISOString(),
      responseSource: 'deterministic_fallback',
      fallbackReason,
      providerName: null,
    }
  }

  // Intent 4: Outdoor play / exercise / timing (morning vs evening / tomorrow)
  if (
    /\b(outside|outdoor|play|exercise|run|walk|morning|evening|tomorrow|when)\b/i.test(
      lower,
    )
  ) {
    const mostMember = householdReport.memberAssessments.find(
      (m) => m.profileId === householdReport.mostProtectiveProfileId,
    )
    const cleanText = forecastSummary.cleanestWindow
      ? `The cleanest modeled 3-hour window in the next 24h is ${formatTimeShort(forecastSummary.cleanestWindow.startTime)}–${formatTimeShort(forecastSummary.cleanestWindow.endTime)} (average US AQI ${forecastSummary.cleanestWindow.averageAqi}).`
      : 'Hourly forecast data is insufficient to confirm a cleaner outdoor window.'
    const peakText = forecastSummary.peakPollutionHour
      ? ` Peak forecast pollution occurs around ${formatTimeShort(forecastSummary.peakPollutionHour.time)} (US AQI ${forecastSummary.peakPollutionHour.usAqi}).`
      : ''

    return {
      headline: `${FALLBACK_NOTICE} (Outdoor Activity Timing)`,
      answer: `${cleanText}${peakText} For ${householdReport.mostProtectiveProfileLabel} (${householdReport.overallSeverity.toUpperCase()}): ${mostMember?.outdoorGuidance ?? householdReport.summaryHeadline}`,
      evidence: pickEvidence(refs, [
        'ev-clean-window',
        'ev-peak-hour',
        'ev-current-aqi',
        `ev-member-${householdReport.mostProtectiveProfileId}`,
      ]),
      actionIds: householdReport.dailyActionPlan
        .filter((a) => a.category === 'outdoor_exposure')
        .map((a) => a.id),
      limitations: buildBaseLimitations(request),
      generatedAt: new Date().toISOString(),
      responseSource: 'deterministic_fallback',
      fallbackReason,
      providerName: null,
    }
  }

  // General air-quality / today plan fallback
  return {
    headline: `${FALLBACK_NOTICE} (${environmentalContext.locationName} Guidance)`,
    answer: `${householdReport.summaryHeadline} ${
      forecastSummary.cleanestWindow
        ? `Cleanest 3-hour window: ${formatTimeShort(forecastSummary.cleanestWindow.startTime)}–${formatTimeShort(forecastSummary.cleanestWindow.endTime)} (avg AQI ${forecastSummary.cleanestWindow.averageAqi}). `
        : ''
    }Top prioritized actions: ${householdReport.dailyActionPlan
      .slice(0, 3)
      .map((a) => `${a.title} (${a.recommendedTime})`)
      .join('; ')}.`,
    evidence: pickEvidence(refs, [
      'ev-current-aqi',
      'ev-clean-window',
      ...householdReport.forecastAlerts.slice(0, 2).map((a) => `ev-alert-${a.id}`),
      ...householdReport.dailyActionPlan
        .slice(0, 2)
        .map((a) => `ev-action-${a.id}`),
    ]),
    actionIds: allActionIds,
    limitations: buildBaseLimitations(request),
    generatedAt: new Date().toISOString(),
    responseSource: 'deterministic_fallback',
    fallbackReason,
    providerName: null,
  }
}
