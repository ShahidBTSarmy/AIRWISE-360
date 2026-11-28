import { analyzeHourlyForecast } from '../engine/forecastAnalysis'
import type { AirQualitySnapshot } from '../types/airQuality'
import type {
  AssistantInteractionTurn,
  AssistantMode,
  AssistantRequestPayload,
  MinimizedEnvironmentalContext,
} from '../types/assistant'
import type { HouseholdIntelligenceReport } from '../types/safety'

/**
 * Builds a privacy-minimized environmental context for the backend AI advisor.
 * Deliberately excludes exact coordinates, personal names, and user identifiers.
 */
export function buildMinimizedEnvironmentalContext(
  snapshot: AirQualitySnapshot,
): MinimizedEnvironmentalContext {
  const baselineAqi = snapshot.current.interpretation.aqi
  const forecastSummary = analyzeHourlyForecast(snapshot.hourly, 3, baselineAqi)

  return {
    locationName: snapshot.location.name,
    locationRegion: snapshot.location.subtitle,
    timezone: snapshot.provenance.timezone,
    timezoneAbbreviation: snapshot.provenance.timezoneAbbreviation,
    sourceType: snapshot.provenance.sourceType,
    provider: snapshot.provenance.provider,
    observationTimestamp: snapshot.provenance.observationTimestamp,
    isStale: snapshot.provenance.isStale,
    staleAgeMinutes: snapshot.provenance.staleAgeMinutes,
    currentUsAqi: snapshot.current.interpretation.aqi,
    aqiCategoryId: snapshot.current.interpretation.categoryId,
    aqiCategoryLabel: snapshot.current.interpretation.label,
    aqiSource: snapshot.current.interpretation.source,
    dominantPollutantLabel: snapshot.current.dominantPollutant
      ? `${snapshot.current.dominantPollutant.shortLabel} (Sub-AQI ${snapshot.current.dominantPollutant.subIndexUsAqi})`
      : null,
    pollutants: snapshot.current.pollutants.map((p) => ({
      key: p.key,
      shortLabel: p.shortLabel,
      value: p.value,
      unit: p.unit,
      categoryId: p.categoryId,
    })),
    forecastSummary,
  }
}

export function buildAssistantRequestPayload(params: {
  mode: AssistantMode
  question?: string
  snapshot: AirQualitySnapshot
  householdReport: HouseholdIntelligenceReport
  interactionContext?: AssistantInteractionTurn[]
}): AssistantRequestPayload {
  return {
    mode: params.mode,
    ...(params.mode === 'ask' && params.question !== undefined
      ? { question: params.question.trim() }
      : {}),
    environmentalContext: buildMinimizedEnvironmentalContext(params.snapshot),
    householdReport: params.householdReport,
    ...(params.interactionContext && params.interactionContext.length > 0
      ? { interactionContext: params.interactionContext.slice(-2) }
      : {}),
  }
}
