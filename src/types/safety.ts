import type { UsAqiCategoryId } from './airQuality'

export type HouseholdProfileId =
  | 'general'
  | 'children'
  | 'elderly'
  | 'respiratory'
  | 'outdoor_worker'
  | 'athlete'

export type SafetySeverity = 'info' | 'caution' | 'warning' | 'alert'

export type ActionPriority = 'critical' | 'high' | 'medium' | 'routine'

export type DailyActionCategory =
  | 'outdoor_exposure'
  | 'indoor_air'
  | 'lower_emission'

export type IndoorTopic =
  | 'cooking_control'
  | 'ventilation_timing'
  | 'wet_cleaning'
  | 'particle_filtration'
  | 'source_reduction'

export interface HouseholdProfileOption {
  id: HouseholdProfileId
  label: string
  shortLabel: string
  description: string
  sensitivityFactor: string
}

export interface TriggeredSafetyRule {
  ruleId: string
  title: string
  severity: SafetySeverity
  rationale: string
  triggerMetric: string
  thresholdUsed: string
  timeWindow?: string
  supportingMeasurements?: string[]
  actions: string[]
}

export interface FamilyProtectionAssessment {
  profileId: HouseholdProfileId
  profileLabel: string
  aqiCategoryId: UsAqiCategoryId
  overallSeverity: SafetySeverity
  summaryHeadline: string
  outdoorGuidance: string
  indoorGuidance: string
  maskGuidance: string
  triggeredRules: TriggeredSafetyRule[]
  dataConfidenceNote: string
}

export interface ForecastSafetyAlert {
  id: string
  severity: SafetySeverity
  title: string
  timeWindow: string
  ruleIds: string[]
  supportingMeasurements: string[]
  explanation: string
  recommendedAction: string
  affectedProfiles: string[]
}

export interface DailyActionItem {
  id: string
  title: string
  description: string
  category: DailyActionCategory
  priority: ActionPriority
  recommendedTime: string
  supportingEnvironmentalData: string[]
  relevantFamilyMembers: string[]
  triggeredRuleIds: string[]
}

export interface IndoorRecommendation {
  id: string
  topic: IndoorTopic
  title: string
  status: 'recommended' | 'caution' | 'keep_closed' | 'avoid_combustion'
  guidance: string
  timingNote: string
  supportingMeasurement: string
  ruleId: string
}

export interface HouseholdIntelligenceReport {
  selectedProfileIds: HouseholdProfileId[]
  overallSeverity: SafetySeverity
  aqiCategoryId: UsAqiCategoryId
  mostProtectiveProfileId: HouseholdProfileId
  mostProtectiveProfileLabel: string
  summaryHeadline: string
  conflictResolutionNote: string | null
  memberAssessments: FamilyProtectionAssessment[]
  forecastAlerts: ForecastSafetyAlert[]
  dailyActionPlan: DailyActionItem[]
  indoorIntelligence: IndoorRecommendation[]
  modelUncertaintyNote: string
  dataConfidenceNote: string
}
