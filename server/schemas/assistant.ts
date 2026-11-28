import { z } from 'zod'

const pollutantKeySchema = z.enum([
  'pm2_5',
  'pm10',
  'nitrogen_dioxide',
  'ozone',
  'sulphur_dioxide',
  'carbon_monoxide',
])

const usAqiCategorySchema = z.enum([
  'good',
  'moderate',
  'sensitive',
  'unhealthy',
  'very_unhealthy',
  'hazardous',
  'unavailable',
])

const householdProfileIdSchema = z.enum([
  'general',
  'children',
  'elderly',
  'respiratory',
  'outdoor_worker',
  'athlete',
])

const safetySeveritySchema = z.enum(['info', 'caution', 'warning', 'alert'])

const actionPrioritySchema = z.enum(['critical', 'high', 'medium', 'routine'])

const dailyActionCategorySchema = z.enum([
  'outdoor_exposure',
  'indoor_air',
  'lower_emission',
])

const indoorTopicSchema = z.enum([
  'cooking_control',
  'ventilation_timing',
  'wet_cleaning',
  'particle_filtration',
  'source_reduction',
])

const minimizedPollutantSchema = z
  .object({
    key: pollutantKeySchema,
    shortLabel: z.string().min(1).max(32),
    value: z.number().finite().min(0).max(50000).nullable(),
    unit: z.string().min(1).max(20),
    categoryId: usAqiCategorySchema,
  })
  .strict()

const spikeWindowSchema = z
  .object({
    startTime: z.string().min(1).max(40),
    endTime: z.string().min(1).max(40),
    peakTime: z.string().min(1).max(40),
    peakAqi: z.number().finite().min(0).max(1000).nullable(),
    peakPm25: z.number().finite().min(0).max(5000).nullable(),
    peakPm25Time: z.string().min(1).max(40).nullable(),
    deltaFromBaseline: z.number().finite().min(-1000).max(1000).nullable(),
    reason: z.enum(['threshold_exceedance', 'rapid_climb', 'pm25_spike']),
  })
  .strict()

const betterOutdoorWindowSchema = z
  .object({
    startTime: z.string().min(1).max(40),
    endTime: z.string().min(1).max(40),
    averageAqi: z.number().finite().min(0).max(1000),
    maxAqi: z.number().finite().min(0).max(1000),
    minAqi: z.number().finite().min(0).max(1000),
  })
  .strict()

const forecastSummarySchema = z
  .object({
    cleanestWindow: z
      .object({
        startTime: z.string().min(1).max(40),
        endTime: z.string().min(1).max(40),
        averageAqi: z.number().finite().min(0).max(1000),
        minAqi: z.number().finite().min(0).max(1000),
      })
      .strict()
      .nullable(),
    peakPollutionHour: z
      .object({
        time: z.string().min(1).max(40),
        usAqi: z.number().finite().min(0).max(1000),
      })
      .strict()
      .nullable(),
    trendDirection: z.enum([
      'improving',
      'worsening',
      'steady',
      'insufficient_data',
    ]),
    pm25TrendDirection: z.enum([
      'improving',
      'worsening',
      'steady',
      'insufficient_data',
    ]),
    next6hMaxAqi: z.number().finite().min(0).max(1000).nullable(),
    next24hMaxAqi: z.number().finite().min(0).max(1000).nullable(),
    next6hMaxPm25: z.number().finite().min(0).max(5000).nullable(),
    upcomingSpikes: z.array(spikeWindowSchema).max(12),
    deteriorationWindow: z
      .object({
        startTime: z.string().min(1).max(40),
        endTime: z.string().min(1).max(40),
        deltaAqi: z.number().finite().min(-1000).max(1000),
        peakAqi: z.number().finite().min(0).max(1000),
      })
      .strict()
      .nullable(),
    betterOutdoorWindows: z.array(betterOutdoorWindowSchema).max(4),
    shouldMoveIndoorsHours: z.array(z.string().max(40)).max(24),
    availableHoursCount: z.number().int().min(0).max(48),
    totalHoursCount: z.number().int().min(0).max(48),
  })
  .strict()

export const minimizedEnvironmentalContextSchema = z
  .object({
    locationName: z.string().min(1).max(100),
    locationRegion: z.string().max(120),
    timezone: z.string().min(1).max(64),
    timezoneAbbreviation: z.string().min(1).max(20),
    sourceType: z.literal('atmospheric_model_forecast'),
    provider: z.string().min(1).max(140),
    observationTimestamp: z.string().max(40).nullable(),
    isStale: z.boolean(),
    staleAgeMinutes: z.number().finite().min(0).max(100000).nullable(),
    currentUsAqi: z.number().finite().min(0).max(1000).nullable(),
    aqiCategoryId: usAqiCategorySchema,
    aqiCategoryLabel: z.string().min(1).max(60),
    aqiSource: z.enum(['reported', 'derived_from_pollutants', 'unavailable']),
    dominantPollutantLabel: z.string().max(60).nullable(),
    pollutants: z.array(minimizedPollutantSchema).min(1).max(6),
    forecastSummary: forecastSummarySchema,
  })
  .strict()

const triggeredRuleSchema = z
  .object({
    ruleId: z.string().min(1).max(48),
    title: z.string().min(1).max(120),
    severity: safetySeveritySchema,
    rationale: z.string().min(1).max(400),
    triggerMetric: z.string().min(1).max(120),
    thresholdUsed: z.string().min(1).max(120),
    timeWindow: z.string().max(60).optional(),
    supportingMeasurements: z.array(z.string().max(120)).max(6).optional(),
    actions: z.array(z.string().max(240)).max(6),
  })
  .strict()

const memberAssessmentSchema = z
  .object({
    profileId: householdProfileIdSchema,
    profileLabel: z.string().min(1).max(60),
    aqiCategoryId: usAqiCategorySchema,
    overallSeverity: safetySeveritySchema,
    summaryHeadline: z.string().min(1).max(240),
    outdoorGuidance: z.string().min(1).max(320),
    indoorGuidance: z.string().min(1).max(320),
    maskGuidance: z.string().min(1).max(260),
    triggeredRules: z.array(triggeredRuleSchema).min(1).max(10),
    dataConfidenceNote: z.string().min(1).max(240),
  })
  .strict()

const forecastAlertSchema = z
  .object({
    id: z.string().min(1).max(64),
    severity: safetySeveritySchema,
    title: z.string().min(1).max(120),
    timeWindow: z.string().min(1).max(64),
    ruleIds: z.array(z.string().min(1).max(48)).min(1).max(8),
    supportingMeasurements: z.array(z.string().max(140)).max(8),
    explanation: z.string().min(1).max(360),
    recommendedAction: z.string().min(1).max(320),
    affectedProfiles: z.array(z.string().max(60)).max(6),
  })
  .strict()

const dailyActionSchema = z
  .object({
    id: z.string().min(1).max(64),
    title: z.string().min(1).max(120),
    description: z.string().min(1).max(420),
    category: dailyActionCategorySchema,
    priority: actionPrioritySchema,
    recommendedTime: z.string().min(1).max(120),
    supportingEnvironmentalData: z.array(z.string().max(140)).max(6),
    relevantFamilyMembers: z.array(z.string().max(60)).max(6),
    triggeredRuleIds: z.array(z.string().min(1).max(48)).min(1).max(8),
  })
  .strict()

const indoorRecommendationSchema = z
  .object({
    id: z.string().min(1).max(64),
    topic: indoorTopicSchema,
    title: z.string().min(1).max(120),
    status: z.enum([
      'recommended',
      'caution',
      'keep_closed',
      'avoid_combustion',
    ]),
    guidance: z.string().min(1).max(420),
    timingNote: z.string().min(1).max(180),
    supportingMeasurement: z.string().min(1).max(220),
    ruleId: z.string().min(1).max(48),
  })
  .strict()

export const householdReportSchema = z
  .object({
    selectedProfileIds: z.array(householdProfileIdSchema).min(1).max(6),
    overallSeverity: safetySeveritySchema,
    aqiCategoryId: usAqiCategorySchema,
    mostProtectiveProfileId: householdProfileIdSchema,
    mostProtectiveProfileLabel: z.string().min(1).max(60),
    summaryHeadline: z.string().min(1).max(260),
    conflictResolutionNote: z.string().max(420).nullable(),
    memberAssessments: z.array(memberAssessmentSchema).min(1).max(6),
    forecastAlerts: z.array(forecastAlertSchema).max(10),
    dailyActionPlan: z.array(dailyActionSchema).min(3).max(5),
    indoorIntelligence: z.array(indoorRecommendationSchema).min(1).max(6),
    modelUncertaintyNote: z.string().min(1).max(420),
    dataConfidenceNote: z.string().min(1).max(320),
  })
  .strict()

export const interactionTurnSchema = z
  .object({
    question: z.string().trim().min(1).max(500),
    headline: z.string().trim().min(1).max(220),
  })
  .strict()

export const assistantRequestSchema = z
  .object({
    mode: z.enum(['ask', 'daily_briefing']),
    question: z.string().trim().max(500).optional(),
    environmentalContext: minimizedEnvironmentalContextSchema,
    householdReport: householdReportSchema,
    interactionContext: z.array(interactionTurnSchema).max(2).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.mode === 'ask') {
      const q = data.question?.trim() ?? ''
      if (q.length < 3) {
        ctx.addIssue({
          code: 'custom',
          path: ['question'],
          message: 'A question of at least 3 characters is required in ask mode.',
        })
      }
    }
  })

export const aiStructuredDraftSchema = z
  .object({
    headline: z.string().trim().min(4).max(180),
    answer: z.string().trim().min(12).max(2600),
    evidence: z
      .array(
        z
          .object({
            evidenceId: z.string().trim().min(1).max(80),
            ruleId: z.string().trim().min(1).max(48).nullable(),
            explanation: z.string().trim().min(4).max(320),
          })
          .strict(),
      )
      .min(1)
      .max(8),
    actionIds: z.array(z.string().trim().min(1).max(64)).max(5),
    limitations: z.array(z.string().trim().min(4).max(280)).min(1).max(5),
    generatedAt: z.string().optional(),
  })
  .strict()

export const assistantResponseSchema = z
  .object({
    headline: z.string().min(1),
    answer: z.string().min(1),
    evidence: z.array(
      z.object({
        evidenceId: z.string().min(1),
        ruleId: z.string().nullable(),
        explanation: z.string().min(1),
      }),
    ),
    actionIds: z.array(z.string()),
    limitations: z.array(z.string()),
    generatedAt: z.string().min(1),
    responseSource: z.enum(['ai', 'deterministic_fallback']),
    fallbackReason: z.string().optional(),
    providerName: z.string().nullable().optional(),
  })
  .strict()
