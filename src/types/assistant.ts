import type {
  OutdoorWindowSummary,
  PollutantKey,
  UsAqiCategoryId,
} from './airQuality'
import type { DataSourceType } from './provenance'
import type {
  HouseholdIntelligenceReport,
  HouseholdProfileId,
} from './safety'

export type AssistantMode = 'ask' | 'daily_briefing'

export type AssistantResponseSource = 'ai' | 'deterministic_fallback'

export interface MinimizedPollutantSnapshot {
  key: PollutantKey
  shortLabel: string
  value: number | null
  unit: string
  categoryId: UsAqiCategoryId
}

export interface MinimizedEnvironmentalContext {
  locationName: string
  locationRegion: string
  timezone: string
  timezoneAbbreviation: string
  sourceType: DataSourceType
  provider: string
  observationTimestamp: string | null
  isStale: boolean
  staleAgeMinutes: number | null
  currentUsAqi: number | null
  aqiCategoryId: UsAqiCategoryId
  aqiCategoryLabel: string
  aqiSource: 'reported' | 'derived_from_pollutants' | 'unavailable'
  dominantPollutantLabel: string | null
  pollutants: MinimizedPollutantSnapshot[]
  forecastSummary: OutdoorWindowSummary
}

export interface AssistantInteractionTurn {
  question: string
  headline: string
}

export interface AssistantRequestPayload {
  mode: AssistantMode
  question?: string
  environmentalContext: MinimizedEnvironmentalContext
  householdReport: HouseholdIntelligenceReport
  interactionContext?: AssistantInteractionTurn[]
}

export interface AssistantEvidenceItem {
  evidenceId: string
  ruleId: string | null
  explanation: string
}

export interface AssistantResponsePayload {
  headline: string
  answer: string
  evidence: AssistantEvidenceItem[]
  actionIds: string[]
  limitations: string[]
  generatedAt: string
  responseSource: AssistantResponseSource
  fallbackReason?: string
  providerName?: string | null
}

export interface AssistantHealthStatus {
  status: 'ok'
  aiProviderConfigured: boolean
  providerName: string | null
  selectedProvider: string
}

export interface AllowedContextReferences {
  evidenceCatalog: Array<{
    evidenceId: string
    ruleId: string | null
    summary: string
  }>
  allowedEvidenceIds: Set<string>
  allowedRuleIds: Set<string>
  allowedActionIds: Set<string>
  selectedProfileIds: HouseholdProfileId[]
}
