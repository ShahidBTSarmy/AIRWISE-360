import type {
  ForecastSpikeWindow,
  HourlyAirQualityPoint,
  OutdoorWindowSummary,
  PollutantReading,
  UsAqiInterpretation,
} from '../types/airQuality'
import type {
  ActionPriority,
  DailyActionItem,
  FamilyProtectionAssessment,
  ForecastSafetyAlert,
  HouseholdIntelligenceReport,
  HouseholdProfileId,
  HouseholdProfileOption,
  IndoorRecommendation,
  SafetySeverity,
  TriggeredSafetyRule,
} from '../types/safety'
import { analyzeHourlyForecast } from './forecastAnalysis.ts'

export const HOUSEHOLD_PROFILES: HouseholdProfileOption[] = [
  {
    id: 'general',
    label: 'General Adult',
    shortLabel: 'Adult',
    description: 'Healthy adults without chronic respiratory or cardiac illness.',
    sensitivityFactor: 'Standard US EPA AQI thresholds',
  },
  {
    id: 'children',
    label: 'Child',
    shortLabel: 'Child',
    description: 'Developing lungs and higher breathing rates per body weight.',
    sensitivityFactor: 'Early precaution starting at Moderate AQI (>50)',
  },
  {
    id: 'elderly',
    label: 'Older Adult (65+)',
    shortLabel: 'Older Adult',
    description: 'Elevated cardiovascular and respiratory vulnerability.',
    sensitivityFactor: 'Early precaution starting at Moderate AQI (>75)',
  },
  {
    id: 'respiratory',
    label: 'Respiratory-Sensitive',
    shortLabel: 'Respiratory',
    description: 'Individuals with asthma, COPD, or reactive airways.',
    sensitivityFactor: 'Strict particle & NO₂/O₃ triggers starting at AQI >50',
  },
  {
    id: 'outdoor_worker',
    label: 'Outdoor Worker',
    shortLabel: 'Outdoor Worker',
    description: 'Prolonged 6–8 hour ambient shifts with cumulative inhaled dose.',
    sensitivityFactor: 'Cumulative-shift adjustment starting at AQI >65 & PM₂.₅ >20',
  },
  {
    id: 'athlete',
    label: 'Athlete',
    shortLabel: 'Athlete',
    description: 'Sustained high-minute-ventilation outdoor training.',
    sensitivityFactor: 'Exertion adjustment at Moderate AQI (>65) and high O₃',
  },
]

const SEVERITY_RANK: Record<SafetySeverity, number> = {
  info: 0,
  caution: 1,
  warning: 2,
  alert: 3,
}

const PROFILE_PROTECTIVE_PRIORITY: Record<HouseholdProfileId, number> = {
  respiratory: 6,
  children: 5,
  elderly: 4,
  outdoor_worker: 3,
  athlete: 2,
  general: 1,
}

const ACTION_PRIORITY_RANK: Record<ActionPriority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  routine: 3,
}

function maxSeverity(a: SafetySeverity, b: SafetySeverity): SafetySeverity {
  return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b
}

function getReadingValue(
  pollutants: PollutantReading[],
  key: PollutantReading['key'],
): number | null {
  return pollutants.find((p) => p.key === key)?.value ?? null
}

function formatHourShort(isoTime: string): string {
  const parts = isoTime.split('T')
  return parts[1] ? parts[1].slice(0, 5) : isoTime
}

function classifySpikeSeverity(
  spike: ForecastSpikeWindow,
  isSensitiveMember: boolean,
  currentAqi: number | null,
): SafetySeverity | null {
  let severity: SafetySeverity | null = null

  if (spike.peakAqi !== null) {
    if (spike.peakAqi >= 151) {
      severity = 'alert'
    } else if (spike.peakAqi >= 101) {
      severity = 'warning'
    } else if (currentAqi !== null && spike.peakAqi > currentAqi) {
      severity = isSensitiveMember ? 'warning' : 'caution'
    }
  }

  if (spike.peakPm25 !== null && spike.peakPm25 > 35.4) {
    const pmSeverity: SafetySeverity =
      spike.peakPm25 > 55.4 ? 'alert' : 'warning'
    severity = severity ? maxSeverity(severity, pmSeverity) : pmSeverity
  }

  return severity
}

function selectMostProtectiveSpike(
  spikes: ForecastSpikeWindow[],
  isSensitiveMember: boolean,
  currentAqi: number | null,
): { spike: ForecastSpikeWindow; severity: SafetySeverity } | null {
  let best: { spike: ForecastSpikeWindow; severity: SafetySeverity } | null =
    null

  for (const spike of spikes) {
    const sev = classifySpikeSeverity(spike, isSensitiveMember, currentAqi)
    if (!sev) {
      continue
    }
    if (!best) {
      best = { spike, severity: sev }
      continue
    }
    const rankDiff = SEVERITY_RANK[sev] - SEVERITY_RANK[best.severity]
    if (rankDiff > 0) {
      best = { spike, severity: sev }
    } else if (rankDiff === 0) {
      const aqiA = spike.peakAqi ?? -1
      const aqiB = best.spike.peakAqi ?? -1
      if (aqiA > aqiB) {
        best = { spike, severity: sev }
      } else if (
        aqiA === aqiB &&
        (spike.peakPm25 ?? -1) > (best.spike.peakPm25 ?? -1)
      ) {
        best = { spike, severity: sev }
      }
    }
  }

  return best
}

function formatSpikeMeasurements(spike: ForecastSpikeWindow): string[] {
  const measurements: string[] = []
  if (spike.peakAqi !== null) {
    measurements.push(
      `Peak Forecast US AQI: ${spike.peakAqi} at ${formatHourShort(spike.peakTime)}`,
    )
    if (spike.deltaFromBaseline !== null) {
      measurements.push(
        `Change vs. current: ${spike.deltaFromBaseline >= 0 ? '+' : ''}${spike.deltaFromBaseline} AQI`,
      )
    }
  } else {
    measurements.push('Peak Forecast US AQI: unavailable (PM₂.₅-only spike)')
  }
  if (spike.peakPm25 !== null) {
    const pmTime = spike.peakPm25Time ?? spike.peakTime
    measurements.push(
      `Peak PM₂.₅: ${spike.peakPm25.toFixed(1)} µg/m³ at ${formatHourShort(pmTime)}`,
    )
  }
  return measurements
}

export interface SafetyEvaluationInput {
  profileId: HouseholdProfileId
  interpretation: UsAqiInterpretation
  pollutants: PollutantReading[]
  isStale: boolean
  hourly?: HourlyAirQualityPoint[]
  forecastSummary?: OutdoorWindowSummary
}

export function evaluateFamilySafety(
  input: SafetyEvaluationInput,
): FamilyProtectionAssessment {
  const profile =
    HOUSEHOLD_PROFILES.find((p) => p.id === input.profileId) ??
    HOUSEHOLD_PROFILES[0]
  const aqi = input.interpretation.aqi
  const pm25 = getReadingValue(input.pollutants, 'pm2_5')
  const ozone = getReadingValue(input.pollutants, 'ozone')
  const no2 = getReadingValue(input.pollutants, 'nitrogen_dioxide')
  const forecast =
    input.forecastSummary ??
    (input.hourly && input.hourly.length > 0
      ? analyzeHourlyForecast(input.hourly, 3, aqi)
      : null)

  const dataConfidenceNote = input.isStale
    ? 'Latest observation timestamp is older than 90 minutes; verify freshness before prolonged outdoor plans.'
    : input.interpretation.source === 'derived_from_pollutants'
      ? 'Overall AQI was derived from available pollutant concentrations because the composite index field was missing.'
      : 'Derived deterministically from validated atmospheric forecast values.'

  if (aqi === null) {
    const missingRules: TriggeredSafetyRule[] = [
      {
        ruleId: 'DATA-MISSING-01',
        title: 'Missing AQI Telemetry Guardrail',
        severity: 'caution',
        rationale:
          'No validated US AQI or fallback pollutant concentration is available for this timestamp.',
        triggerMetric: 'US AQI = unavailable',
        thresholdUsed: 'Requires non-null AQI or ≥1 pollutant sub-index',
        timeWindow: 'Current observation',
        supportingMeasurements: ['Current US AQI: unavailable'],
        actions: [
          'Retry data refresh in a few minutes.',
          'Consult local municipal air monitoring notices if smoke is visible.',
        ],
      },
    ]

    let missingSeverity: SafetySeverity = 'caution'
    if (forecast && forecast.upcomingSpikes.length > 0) {
      const mostProtectiveSpike = selectMostProtectiveSpike(
        forecast.upcomingSpikes,
        profile.id !== 'general',
        null,
      )
      if (mostProtectiveSpike) {
        const { spike, severity } = mostProtectiveSpike
        missingSeverity = maxSeverity(missingSeverity, severity)
        const spikeHeadline =
          spike.peakAqi !== null
            ? `US AQI reaching ${spike.peakAqi}`
            : spike.peakPm25 !== null
              ? `PM₂.₅ reaching ${spike.peakPm25.toFixed(1)} µg/m³`
              : 'elevated pollutant load'
        missingRules.push({
          ruleId: 'FORECAST-SPIKE-PROACTIVE',
          title: 'Upcoming Forecast Pollution Spike',
          severity,
          rationale: `Even though current US AQI is unavailable, forecast models project ${spikeHeadline} between ${formatHourShort(spike.startTime)} and ${formatHourShort(spike.endTime)}.`,
          triggerMetric:
            spike.peakAqi !== null
              ? `Peak Forecast US AQI ${spike.peakAqi}`
              : `Peak Forecast PM₂.₅ ${spike.peakPm25 !== null ? spike.peakPm25.toFixed(1) : 'unavailable'} µg/m³`,
          thresholdUsed:
            'Forecast ≥101 US AQI, ≥+25 AQI jump, or PM₂.₅ >35.4 µg/m³',
          timeWindow: `${formatHourShort(spike.startTime)}–${formatHourShort(spike.endTime)}`,
          supportingMeasurements: formatSpikeMeasurements(spike),
          actions: [
            `Avoid outdoor exertion during ${formatHourShort(spike.startTime)}–${formatHourShort(spike.endTime)}.`,
            'Keep exterior windows closed and run indoor HEPA filtration.',
          ],
        })
      }
    }

    return {
      profileId: profile.id,
      profileLabel: profile.label,
      aqiCategoryId: 'unavailable',
      overallSeverity: missingSeverity,
      summaryHeadline:
        missingSeverity === 'caution'
          ? 'Air quality readings are unavailable — avoid assumptions about outdoor safety.'
          : 'Current AQI is unavailable and forecast models show an upcoming pollution spike — protect indoor air.',
      outdoorGuidance:
        'Current environmental readings are missing. Check local visibility and delay strenuous outdoor activity until validated readings return.',
      indoorGuidance:
        'Keep windows closed if haze, smoke, or upcoming forecast spikes are present; avoid assuming outdoor air is clean without measurements.',
      maskGuidance:
        'Keep certified N95/FFP2 masks accessible if local smoke or haze is visible.',
      triggeredRules: missingRules,
      dataConfidenceNote,
    }
  }

  const rules: TriggeredSafetyRule[] = []
  let overallSeverity: SafetySeverity = 'info'

  // Rule 1: Baseline AQI Band Rules
  if (aqi <= 50) {
    rules.push({
      ruleId: 'AQI-BAND-GOOD',
      title: 'Favorable Ambient Air Quality',
      severity: 'info',
      rationale:
        'Composite US AQI is within the Good band (0–50), indicating low population exposure risk.',
      triggerMetric: `US AQI ${aqi}`,
      thresholdUsed: '0–50 Good',
      timeWindow: 'Current hour',
      supportingMeasurements: [`Current US AQI: ${aqi}`],
      actions: [
        'Normal outdoor play, commuting, and exercise are appropriate.',
        'Check upcoming 6-hour forecast before scheduling long outdoor sessions.',
      ],
    })
  } else if (aqi <= 100) {
    const isSensitiveProfile =
      profile.id === 'children' ||
      profile.id === 'respiratory' ||
      (profile.id === 'elderly' && aqi > 75) ||
      (profile.id === 'athlete' && aqi > 65) ||
      (profile.id === 'outdoor_worker' && aqi > 65)

    const ruleSeverity: SafetySeverity = isSensitiveProfile ? 'caution' : 'info'
    overallSeverity = maxSeverity(overallSeverity, ruleSeverity)
    rules.push({
      ruleId: isSensitiveProfile
        ? 'AQI-BAND-MOD-SENSITIVE'
        : 'AQI-BAND-MODERATE',
      title: isSensitiveProfile
        ? 'Moderate AQI Precaution for Selected Profile'
        : 'Moderate Ambient Air Quality',
      severity: ruleSeverity,
      rationale: isSensitiveProfile
        ? `US AQI ${aqi} falls in Moderate (51–100), where ${profile.label.toLowerCase()} experience higher inhaled dose or airway sensitivity.`
        : `US AQI ${aqi} is acceptable for most adults, though unusually sensitive individuals should monitor symptoms.`,
      triggerMetric: `US AQI ${aqi}`,
      thresholdUsed: '51–100 Moderate',
      timeWindow: 'Current hour',
      supportingMeasurements: [`Current US AQI: ${aqi}`],
      actions: isSensitiveProfile
        ? profile.id === 'outdoor_worker'
          ? [
              'Rotate heavy outdoor tasks to cleaner morning hours and take filtered indoor breaks.',
              'Monitor breathing effort during multi-hour roadside or construction shifts.',
            ]
          : [
              'Prefer morning or lower-AQI hours for vigorous outdoor activity.',
              'Monitor for coughing, wheezing, or throat irritation and carry rescue inhalers if prescribed.',
            ]
        : [
            'Outdoor activity remains suitable for healthy adults.',
            'Keep indoor air circulating cleanly if near high-traffic corridors.',
          ],
    })
  } else if (aqi <= 150) {
    overallSeverity = maxSeverity(overallSeverity, 'warning')
    rules.push({
      ruleId: 'AQI-BAND-USG',
      title: 'Unhealthy for Sensitive Groups',
      severity: 'warning',
      rationale: `US AQI ${aqi} exceeds 100, posing measurable respiratory and cardiovascular stress for children, older adults, outdoor workers, and respiratory patients.`,
      triggerMetric: `US AQI ${aqi}`,
      thresholdUsed: '101–150 Unhealthy for Sensitive Groups',
      timeWindow: 'Current hour',
      supportingMeasurements: [`Current US AQI: ${aqi}`],
      actions: [
        profile.id === 'outdoor_worker'
          ? 'Wear a well-fitted N95/FFP2 respirator during continuous outdoor shifts and rotate to indoor duties when feasible.'
          : 'Limit prolonged or heavy outdoor exertion and relocate sensitive activities indoors.',
        'Close roadside windows during peak traffic hours and run HEPA air purification indoors.',
      ],
    })
  } else if (aqi <= 200) {
    overallSeverity = maxSeverity(overallSeverity, 'alert')
    rules.push({
      ruleId: 'AQI-BAND-UNHEALTHY',
      title: 'Unhealthy Ambient Air — Reduce Outdoor Exposure',
      severity: 'alert',
      rationale: `US AQI ${aqi} indicates elevated health risk for the general public and heightened risk for sensitive groups.`,
      triggerMetric: `US AQI ${aqi}`,
      thresholdUsed: '151–200 Unhealthy',
      timeWindow: 'Current hour',
      supportingMeasurements: [`Current US AQI: ${aqi}`],
      actions: [
        'Move children’s play, workouts, and non-essential errands indoors.',
        'Run HEPA filtration on medium/high and seal leaky window gaps.',
        'Wear a well-fitted N95/FFP2 respirator for unavoidable outdoor trips or shifts.',
      ],
    })
  } else {
    overallSeverity = maxSeverity(overallSeverity, 'alert')
    rules.push({
      ruleId: 'AQI-BAND-EMERGENCY',
      title: 'Very Unhealthy to Hazardous Air Quality',
      severity: 'alert',
      rationale: `US AQI ${aqi} exceeds 200, representing acute population-wide exposure risk.`,
      triggerMetric: `US AQI ${aqi}`,
      thresholdUsed: '>200 Very Unhealthy / Hazardous',
      timeWindow: 'Current hour',
      supportingMeasurements: [`Current US AQI: ${aqi}`],
      actions: [
        'Avoid all non-essential outdoor activity for every household member.',
        'Create a clean-air room indoors with continuous HEPA filtration and recirculation AC mode.',
        'Use a tight-fitting N95/KN95/FFP2 respirator if stepping outside is unavoidable.',
      ],
    })
  }

  // Rule 2: Fine Particle (PM2.5) WHO 24-hour Guideline Exceedance (15 ug/m3)
  if (pm25 !== null && pm25 > 15) {
    const pmSeverity: SafetySeverity =
      pm25 > 35.4 ? 'alert' : pm25 > 25 ? 'warning' : 'caution'
    overallSeverity = maxSeverity(overallSeverity, pmSeverity)
    rules.push({
      ruleId: 'POLLUTANT-PM25-WHO',
      title: 'Elevated Fine Particulate Load (PM₂.₅)',
      severity: pmSeverity,
      rationale: `PM₂.₅ concentration (${pm25.toFixed(1)} µg/m³) exceeds the WHO 24-hour air quality guideline of 15 µg/m³.`,
      triggerMetric: `PM₂.₅ = ${pm25.toFixed(1)} µg/m³`,
      thresholdUsed: '>15.0 µg/m³ WHO 24-hr guideline',
      timeWindow: 'Current hour',
      supportingMeasurements: [`PM₂.₅: ${pm25.toFixed(1)} µg/m³`],
      actions: [
        'Avoid frying/incense/candle smoke indoors to prevent compounding particle load.',
        'Use MERV-13+ HVAC filters or portable HEPA purifiers.',
      ],
    })
  }

  // Rule 3: Nitrogen Dioxide Traffic / Airway Trigger (>40 ug/m3)
  if (
    no2 !== null &&
    no2 > 40 &&
    (profile.id === 'respiratory' ||
      profile.id === 'children' ||
      profile.id === 'outdoor_worker' ||
      no2 > 100)
  ) {
    const no2Severity: SafetySeverity = no2 > 100 ? 'warning' : 'caution'
    overallSeverity = maxSeverity(overallSeverity, no2Severity)
    rules.push({
      ruleId: 'POLLUTANT-NO2-TRAFFIC',
      title: 'Elevated Nitrogen Dioxide (NO₂) Corridor Risk',
      severity: no2Severity,
      rationale: `NO₂ (${no2.toFixed(1)} µg/m³) can aggravate bronchial hyper-responsiveness near arterial roads.`,
      triggerMetric: `NO₂ = ${no2.toFixed(1)} µg/m³`,
      thresholdUsed: '>40 µg/m³ sensitive / >100 µg/m³ general',
      timeWindow: 'Current hour',
      supportingMeasurements: [`NO₂: ${no2.toFixed(1)} µg/m³`],
      actions: [
        'Route walks and strollers at least one block away from major roadways.',
        'Switch vehicle cabin ventilation to recirculation in congested traffic.',
      ],
    })
  }

  // Rule 4: Photochemical Ozone Exertion Trigger (>100 ug/m3)
  if (
    ozone !== null &&
    ozone > 100 &&
    (profile.id === 'athlete' ||
      profile.id === 'respiratory' ||
      profile.id === 'outdoor_worker' ||
      ozone > 140)
  ) {
    const o3Severity: SafetySeverity = ozone > 140 ? 'warning' : 'caution'
    overallSeverity = maxSeverity(overallSeverity, o3Severity)
    rules.push({
      ruleId: 'POLLUTANT-O3-OXIDANT',
      title: 'Elevated Ground-Level Ozone (O₃)',
      severity: o3Severity,
      rationale: `Ozone (${ozone.toFixed(1)} µg/m³) peaks in afternoon sunlight and causes deep-breath irritation during aerobic exercise or heavy labor.`,
      triggerMetric: `O₃ = ${ozone.toFixed(1)} µg/m³`,
      thresholdUsed: '>100 µg/m³ exertion / >140 µg/m³ general',
      timeWindow: 'Current hour',
      supportingMeasurements: [`O₃: ${ozone.toFixed(1)} µg/m³`],
      actions: [
        'Shift high-intensity outdoor workouts or heavy outdoor tasks to early morning or post-sunset hours.',
      ],
    })
  }

  // Rule 5: Forecast-Aware Upcoming Spike & Deterioration Rules (evaluates ALL spikes)
  if (forecast && forecast.upcomingSpikes.length > 0) {
    const isSensitiveMember = profile.id !== 'general'
    const selected = selectMostProtectiveSpike(
      forecast.upcomingSpikes,
      isSensitiveMember,
      aqi,
    )

    if (selected) {
      const { spike, severity: spikeSeverity } = selected
      overallSeverity = maxSeverity(overallSeverity, spikeSeverity)
      const projectionPhrase =
        spike.peakAqi !== null
          ? `US AQI reaching ${spike.peakAqi}`
          : spike.peakPm25 !== null
            ? `PM₂.₅ reaching ${spike.peakPm25.toFixed(1)} µg/m³`
            : 'elevated pollutant concentrations'
      const triggerMetric =
        spike.peakAqi !== null
          ? `Peak Forecast US AQI ${spike.peakAqi}`
          : `Peak Forecast PM₂.₅ ${spike.peakPm25 !== null ? spike.peakPm25.toFixed(1) : 'unavailable'} µg/m³`

      rules.push({
        ruleId: 'FORECAST-SPIKE-PROACTIVE',
        title: 'Upcoming Forecast Pollution Spike',
        severity: spikeSeverity,
        rationale: `Forecast models project ${projectionPhrase} between ${formatHourShort(spike.startTime)} and ${formatHourShort(spike.endTime)}, increasing exposure risk for ${profile.label.toLowerCase()}.`,
        triggerMetric,
        thresholdUsed:
          'Forecast ≥101 US AQI, ≥+25 jump above baseline, or PM₂.₅ >35.4 µg/m³',
        timeWindow: `${formatHourShort(spike.startTime)}–${formatHourShort(spike.endTime)}`,
        supportingMeasurements: formatSpikeMeasurements(spike),
        actions: [
          `Complete outdoor errands before ${formatHourShort(spike.startTime)} and move sensitive activities indoors during the spike.`,
          'Pre-close exterior windows and step up HEPA filtration ahead of the peak window.',
        ],
      })
    }
  }

  if (
    forecast &&
    (forecast.trendDirection === 'worsening' ||
      forecast.pm25TrendDirection === 'worsening') &&
    forecast.deteriorationWindow
  ) {
    const detSeverity: SafetySeverity =
      forecast.deteriorationWindow.peakAqi >= 101 ? 'warning' : 'caution'
    overallSeverity = maxSeverity(overallSeverity, detSeverity)
    rules.push({
      ruleId: 'FORECAST-DETERIORATION',
      title: 'Deteriorating 12-Hour Air Quality Trajectory',
      severity: detSeverity,
      rationale: `Air quality is forecast to worsen by +${forecast.deteriorationWindow.deltaAqi} AQI points (peaking at ${forecast.deteriorationWindow.peakAqi}) over the upcoming hours.`,
      triggerMetric: `Forecast Δ +${forecast.deteriorationWindow.deltaAqi} AQI`,
      thresholdUsed: '≥+8 AQI trend slope & ≥+20 peak delta',
      timeWindow: `${formatHourShort(forecast.deteriorationWindow.startTime)}–${formatHourShort(forecast.deteriorationWindow.endTime)}`,
      supportingMeasurements: [
        `Trend: ${forecast.trendDirection} (PM₂.₅: ${forecast.pm25TrendDirection})`,
      ],
      actions: [
        'Front-load outdoor plans into the earlier cleaner hours rather than late afternoon/evening.',
      ],
    })
  }

  const headlineMap: Record<SafetySeverity, string> = {
    info: `Safe conditions for ${profile.label.toLowerCase()} — proceed with normal outdoor routines.`,
    caution: `Moderate caution for ${profile.label.toLowerCase()} — pace outdoor exertion and watch cleaner hours.`,
    warning: `Elevated exposure risk for ${profile.label.toLowerCase()} — shorten outdoor stays and filter indoor air.`,
    alert: `High protection alert — keep ${profile.label.toLowerCase()} indoors with clean filtered air.`,
  }

  const outdoorMap: Record<SafetySeverity, string> = {
    info: 'All regular outdoor activities and exercise are supported.',
    caution:
      profile.id === 'outdoor_worker'
        ? 'Pace strenuous shift tasks, take periodic filtered indoor breaks, and monitor respiratory comfort.'
        : 'Prefer lower-traffic routes and schedule intense exercise during the cleanest forecast window.',
    warning:
      profile.id === 'outdoor_worker'
        ? 'Limit heavy continuous outdoor labor, rotate shifts indoors where possible, and wear N95/FFP2 protection.'
        : 'Reduce duration and intensity of outdoor activity; relocate school/sport drills indoors if symptoms appear.',
    alert:
      profile.id === 'outdoor_worker'
        ? 'Suspend non-urgent outdoor tasks; wear a fit-checked N95/FFP2 respirator with frequent clean-air breaks if work is essential.'
        : 'Cancel prolonged outdoor activity and keep sensitive household members indoors.',
  }

  const indoorMap: Record<SafetySeverity, string> = {
    info:
      forecast && forecast.next6hMaxAqi !== null && forecast.next6hMaxAqi <= 75
        ? 'Ambient and next-6h conditions are favorable for short cross-ventilation away from traffic.'
        : 'Keep normal indoor filtration running and monitor upcoming forecast shifts before opening windows.',
    caution:
      'Keep windows closed during peak traffic/spike hours; run portable filtration and avoid indoor smoke sources.',
    warning:
      'Keep windows closed during peak hours and operate HEPA air purifiers in bedrooms and living areas.',
    alert:
      'Seal exterior drafts, set HVAC to recirculate with MERV-13+ filtration, and run HEPA purifiers continuously.',
  }

  const maskMap: Record<SafetySeverity, string> = {
    info: 'No respirator needed for ambient air quality.',
    caution:
      'Optional for sensitive individuals or outdoor workers along dense traffic corridors.',
    warning:
      'Recommended well-fitted N95 / KN95 / FFP2 mask for sensitive groups and outdoor workers during extended outdoor transit.',
    alert:
      'Strongly recommended well-fitted N95 / FFP2 respirator for any necessary outdoor exposure.',
  }

  return {
    profileId: profile.id,
    profileLabel: profile.label,
    aqiCategoryId: input.interpretation.categoryId,
    overallSeverity,
    summaryHeadline: headlineMap[overallSeverity],
    outdoorGuidance: outdoorMap[overallSeverity],
    indoorGuidance: indoorMap[overallSeverity],
    maskGuidance: maskMap[overallSeverity],
    triggeredRules: rules,
    dataConfidenceNote,
  }
}

export interface HouseholdIntelligenceInput {
  selectedProfileIds: HouseholdProfileId[]
  interpretation: UsAqiInterpretation
  pollutants: PollutantReading[]
  hourly: HourlyAirQualityPoint[]
  isStale: boolean
}

function buildIndoorIntelligence(
  aqi: number | null,
  pm25: number | null,
  no2: number | null,
  ozone: number | null,
  forecast: OutdoorWindowSummary,
  overallSeverity: SafetySeverity,
  isStale: boolean,
): IndoorRecommendation[] {
  const next6hSafe =
    forecast.next6hMaxAqi !== null && forecast.next6hMaxAqi <= 75
  const currentSafeForVent =
    aqi !== null &&
    aqi <= 55 &&
    pm25 !== null &&
    pm25 <= 15 &&
    no2 !== null &&
    no2 <= 40 &&
    ozone !== null &&
    ozone <= 100 &&
    !isStale

  let ventilationRec: IndoorRecommendation
  if (currentSafeForVent && next6hSafe) {
    const cleanText = forecast.cleanestWindow
      ? `Best verified window: ${formatHourShort(forecast.cleanestWindow.startTime)}–${formatHourShort(forecast.cleanestWindow.endTime)} (Avg AQI ${forecast.cleanestWindow.averageAqi}).`
      : 'Current and next-6h modeled AQI remain low.'
    ventilationRec = {
      id: 'indoor-ventilation',
      topic: 'ventilation_timing',
      title: 'Verified Cross-Ventilation Window',
      status: 'recommended',
      guidance:
        'Open windows briefly on the side facing away from roadways while AQI, PM₂.₅, NO₂, O₃, and the next 6-hour forecast all meet conservative ventilation safeguards (not a medical guarantee).',
      timingNote: cleanText,
      supportingMeasurement: `AQI ${aqi}, PM₂.₅ ${pm25.toFixed(1)} µg/m³, NO₂ ${no2.toFixed(1)} µg/m³, O₃ ${ozone.toFixed(1)} µg/m³, Next 6h max AQI ${forecast.next6hMaxAqi}`,
      ruleId: 'INDOOR-VENT-VERIFIED',
    }
  } else if (
    (aqi !== null && aqi > 100) ||
    (pm25 !== null && pm25 > 25) ||
    (no2 !== null && no2 > 40) ||
    (ozone !== null && ozone > 100) ||
    (forecast.next6hMaxAqi !== null && forecast.next6hMaxAqi > 95)
  ) {
    ventilationRec = {
      id: 'indoor-ventilation',
      topic: 'ventilation_timing',
      title: 'Keep Windows Closed During Elevated Load',
      status: 'keep_closed',
      guidance:
        'Keep exterior windows and trickle vents closed to prevent particle or gas infiltration; rely on recirculated filtered air.',
      timingNote: forecast.cleanestWindow
        ? `Re-evaluate brief airing only during ${formatHourShort(forecast.cleanestWindow.startTime)}–${formatHourShort(forecast.cleanestWindow.endTime)} if AQI ≤55, PM₂.₅ ≤15, NO₂ ≤40, and O₃ ≤100 µg/m³.`
        : 'Wait until validated AQI ≤55, PM₂.₅ ≤15, NO₂ ≤40, and O₃ ≤100 µg/m³ with a stable 6-hour forecast.',
      supportingMeasurement: `AQI ${aqi ?? 'unavailable'}, PM₂.₅ ${pm25 !== null ? `${pm25.toFixed(1)} µg/m³` : 'unavailable'}, NO₂ ${no2 !== null ? `${no2.toFixed(1)} µg/m³` : 'unavailable'}, O₃ ${ozone !== null ? `${ozone.toFixed(1)} µg/m³` : 'unavailable'}`,
      ruleId: 'INDOOR-VENT-CLOSED',
    }
  } else {
    ventilationRec = {
      id: 'indoor-ventilation',
      topic: 'ventilation_timing',
      title: 'Hold Window Opening Until Readings Verify Clean Air',
      status: 'caution',
      guidance:
        'Do not open windows solely on visual appearance—missing, stale, or borderline readings require keeping windows latched and using filtered circulation (conservative product safeguard, not a medical guarantee).',
      timingNote:
        isStale
          ? 'Data is stale (>90 min); refresh before natural ventilation.'
          : 'Ventilate only if current AQI ≤55, PM₂.₅ ≤15, NO₂ ≤40, O₃ ≤100 µg/m³, and 6-hour forecast stays ≤75 AQI.',
      supportingMeasurement: `AQI ${aqi ?? 'unavailable'}, PM₂.₅ ${pm25 !== null ? `${pm25.toFixed(1)} µg/m³` : 'unavailable'}, NO₂ ${no2 !== null ? `${no2.toFixed(1)} µg/m³` : 'unavailable'}, O₃ ${ozone !== null ? `${ozone.toFixed(1)} µg/m³` : 'unavailable'}, Next 6h max ${forecast.next6hMaxAqi ?? 'unavailable'}`,
      ruleId: 'INDOOR-VENT-VERIFY',
    }
  }

  const filtrationHigh =
    overallSeverity === 'warning' ||
    overallSeverity === 'alert' ||
    (pm25 !== null && pm25 > 15)

  return [
    ventilationRec,
    {
      id: 'indoor-cooking',
      topic: 'cooking_control',
      title: 'Cooking Pollution Source Control',
      status: filtrationHigh ? 'caution' : 'recommended',
      guidance:
        'Run a ducted range hood on medium-high before and 15 minutes after cooking, cover simmering pans with lids, and avoid high-smoke searing/deep-frying during high-AQI hours.',
      timingNote: 'Every meal preparation window',
      supportingMeasurement:
        pm25 !== null
          ? `Ambient baseline PM₂.₅: ${pm25.toFixed(1)} µg/m³`
          : 'Ambient PM₂.₅ unavailable — minimize indoor spikes',
      ruleId: 'INDOOR-COOK-01',
    },
    {
      id: 'indoor-filtration',
      topic: 'particle_filtration',
      title: 'Indoor Particle Filtration (HEPA / MERV-13+)',
      status: 'recommended',
      guidance: filtrationHigh
        ? 'Run portable true-HEPA purifiers continuously on medium/high in bedrooms and main living areas; set central HVAC fan to recirculate with MERV-13+ filters.'
        : 'Operate HEPA purifiers on low/auto in sleeping areas and verify HVAC filter seals are tight.',
      timingNote:
        forecast.shouldMoveIndoorsHours.length > 0
          ? `Step up fan speed during ${formatHourShort(forecast.shouldMoveIndoorsHours[0])} onward`
          : 'Continuous bedroom & living-room coverage',
      supportingMeasurement:
        aqi !== null
          ? `Current US AQI ${aqi}; Next 24h max ${forecast.next24hMaxAqi ?? 'unavailable'}`
          : 'Current US AQI unavailable',
      ruleId: filtrationHigh ? 'INDOOR-FILT-HIGH' : 'INDOOR-FILT-BASE',
    },
    {
      id: 'indoor-wet-clean',
      topic: 'wet_cleaning',
      title: 'Wet Cleaning & Dust Suppression',
      status: 'recommended',
      guidance:
        'Use damp microfiber cloths and wet mopping instead of dry sweeping or un-filtered vacuuming, which re-suspend settled fine particles into breathing zones.',
      timingNote: 'Daily high-traffic floor & nursery surfaces',
      supportingMeasurement:
        pm25 !== null
          ? `PM₂.₅ ${pm25.toFixed(1)} µg/m³ ambient load`
          : 'Reduces re-suspended indoor particulate matter',
      ruleId: 'INDOOR-CLEAN-WET',
    },
    {
      id: 'indoor-sources',
      topic: 'source_reduction',
      title: 'Eliminate Secondary Indoor Combustion',
      status: filtrationHigh ? 'avoid_combustion' : 'recommended',
      guidance:
        'Avoid burning candles, incense, mosquito coils, aerosol sprays, or tobacco indoors; indoor combustion rapidly compounds ambient PM₂.₅ and NO₂.',
      timingNote: 'Continuous indoor combustion control',
      supportingMeasurement: `Household severity: ${overallSeverity.toUpperCase()}`,
      ruleId: 'INDOOR-SRC-ZERO',
    },
  ]
}

export interface HouseholdSummaryInput {
  selectedProfileIds: HouseholdProfileId[]
  interpretation: UsAqiInterpretation
  pollutants: PollutantReading[]
  forecastSummary: OutdoorWindowSummary
  isStale: boolean
}

export function evaluateHouseholdIntelligence(
  input: HouseholdIntelligenceInput,
): HouseholdIntelligenceReport {
  const forecast = analyzeHourlyForecast(
    input.hourly,
    3,
    input.interpretation.aqi,
  )
  return evaluateHouseholdFromSummary({
    selectedProfileIds: input.selectedProfileIds,
    interpretation: input.interpretation,
    pollutants: input.pollutants,
    forecastSummary: forecast,
    isStale: input.isStale,
  })
}

export function evaluateHouseholdFromSummary(
  input: HouseholdSummaryInput,
): HouseholdIntelligenceReport {
  const uniqueIds = Array.from(new Set(input.selectedProfileIds)).filter((id) =>
    HOUSEHOLD_PROFILES.some((p) => p.id === id),
  )
  const selectedProfileIds: HouseholdProfileId[] =
    uniqueIds.length > 0 ? uniqueIds : ['general']

  const aqi = input.interpretation.aqi
  const pm25 = getReadingValue(input.pollutants, 'pm2_5')
  const no2 = getReadingValue(input.pollutants, 'nitrogen_dioxide')
  const ozone = getReadingValue(input.pollutants, 'ozone')

  const forecast = input.forecastSummary

  const memberAssessments = selectedProfileIds.map((profileId) =>
    evaluateFamilySafety({
      profileId,
      interpretation: input.interpretation,
      pollutants: input.pollutants,
      isStale: input.isStale,
      forecastSummary: forecast,
    }),
  )

  // Pick most protective applicable member assessment
  const mostProtectiveAssessment = memberAssessments.reduce((best, current) => {
    const rankDiff =
      SEVERITY_RANK[current.overallSeverity] -
      SEVERITY_RANK[best.overallSeverity]
    if (rankDiff > 0) {
      return current
    }
    if (
      rankDiff === 0 &&
      PROFILE_PROTECTIVE_PRIORITY[current.profileId] >
        PROFILE_PROTECTIVE_PRIORITY[best.profileId]
    ) {
      return current
    }
    return best
  })

  const overallSeverity = mostProtectiveAssessment.overallSeverity
  const severities = new Set(memberAssessments.map((m) => m.overallSeverity))
  let conflictResolutionNote: string | null = null

  if (memberAssessments.length > 1 && severities.size > 1) {
    const lowerRiskMembers = memberAssessments
      .filter((m) => m.overallSeverity !== overallSeverity)
      .map((m) => m.profileLabel)
    const higherRiskMembers = memberAssessments
      .filter((m) => m.overallSeverity === overallSeverity)
      .map((m) => m.profileLabel)

    conflictResolutionNote = `Household members have differing risk thresholds (${higherRiskMembers.join(', ')} at ${overallSeverity.toUpperCase()} vs. ${lowerRiskMembers.join(', ')} at lower risk). Shared household decisions follow the most protective guidance (${mostProtectiveAssessment.profileLabel}) while preserving individual notes below.`
  }

  // Forecast-aware Alerts (every alert carries severity, timeWindow, ruleIds, supportingMeasurements, explanation, recommendedAction)
  const forecastAlerts: ForecastSafetyAlert[] = []
  const allMemberLabels = memberAssessments.map((m) => m.profileLabel)

  if (aqi === null) {
    forecastAlerts.push({
      id: 'alert-missing-current',
      severity: 'caution',
      title: 'Current Air Quality Telemetry Unavailable',
      timeWindow: 'Current observation',
      ruleIds: ['DATA-MISSING-01'],
      supportingMeasurements: ['Current US AQI: unavailable'],
      explanation:
        'Open-Meteo returned missing current AQI and insufficient pollutant species to compute a composite index.',
      recommendedAction:
        'Do not assume outdoor air is safe; avoid strenuous outdoor activity and refresh shortly.',
      affectedProfiles: allMemberLabels,
    })
  } else if (overallSeverity !== 'info') {
    const currentNonInfoRules = memberAssessments.flatMap((m) =>
      m.triggeredRules.filter(
        (r) => r.severity !== 'info' && !r.ruleId.startsWith('FORECAST-'),
      ),
    )
    const activeRuleIds = Array.from(
      new Set(currentNonInfoRules.map((r) => r.ruleId)),
    )
    if (activeRuleIds.length > 0) {
      const currentSeverity = currentNonInfoRules.reduce<SafetySeverity>(
        (acc, r) => maxSeverity(acc, r.severity),
        'info',
      )
      const measurements = [
        `Current US AQI: ${aqi} (${input.interpretation.label})`,
        ...(pm25 !== null ? [`PM₂.₅: ${pm25.toFixed(1)} µg/m³`] : []),
        ...(no2 !== null ? [`NO₂: ${no2.toFixed(1)} µg/m³`] : []),
        ...(ozone !== null ? [`O₃: ${ozone.toFixed(1)} µg/m³`] : []),
      ]
      forecastAlerts.push({
        id: 'alert-current-exposure',
        severity: currentSeverity,
        title: `Current Household Exposure: ${input.interpretation.label}`,
        timeWindow: 'Now (Current hour)',
        ruleIds: activeRuleIds,
        supportingMeasurements: measurements,
        explanation: mostProtectiveAssessment.summaryHeadline,
        recommendedAction: mostProtectiveAssessment.outdoorGuidance,
        affectedProfiles: memberAssessments
          .filter((m) =>
            m.triggeredRules.some(
              (r) => r.severity !== 'info' && !r.ruleId.startsWith('FORECAST-'),
            ),
          )
          .map((m) => m.profileLabel),
      })
    }
  }

  const hasSensitiveMember = selectedProfileIds.some((id) => id !== 'general')
  const rankedSpikes = forecast.upcomingSpikes
    .map((spike) => ({
      spike,
      severity:
        classifySpikeSeverity(spike, hasSensitiveMember, aqi) ?? 'caution',
    }))
    .sort((a, b) => {
      const rankDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]
      if (rankDiff !== 0) {
        return rankDiff
      }
      const aqiDiff = (b.spike.peakAqi ?? -1) - (a.spike.peakAqi ?? -1)
      if (aqiDiff !== 0) {
        return aqiDiff
      }
      return (b.spike.peakPm25 ?? -1) - (a.spike.peakPm25 ?? -1)
    })

  for (const [idx, item] of rankedSpikes.slice(0, 2).entries()) {
    const { spike, severity: spikeSeverity } = item
    const explanation =
      spike.reason === 'threshold_exceedance' && spike.peakAqi !== null
        ? `Modeled air quality enters unhealthy thresholds (peak AQI ${spike.peakAqi}) during this window.`
        : spike.reason === 'pm25_spike' && spike.peakPm25 !== null
          ? `Modeled fine particulate load spikes to ${spike.peakPm25.toFixed(1)} µg/m³ PM₂.₅ during this window.`
          : spike.peakAqi !== null
            ? `Modeled air quality rises sharply toward AQI ${spike.peakAqi} during this window.`
            : 'Modeled particulate concentrations elevate sharply during this window.'
    forecastAlerts.push({
      id: `alert-spike-${idx}`,
      severity: spikeSeverity,
      title:
        spike.peakAqi === null && spike.peakPm25 !== null
          ? 'Upcoming PM₂.₅ Pollution Spike Window'
          : 'Upcoming Pollution Spike Window',
      timeWindow: `${formatHourShort(spike.startTime)}–${formatHourShort(spike.endTime)}`,
      ruleIds: ['FORECAST-SPIKE-PROACTIVE'],
      supportingMeasurements: formatSpikeMeasurements(spike),
      explanation,
      recommendedAction:
        'Move outdoor play, walks, and strenuous shifts indoors during this window and close exterior windows before it starts.',
      affectedProfiles: allMemberLabels,
    })
  }

  if (
    (forecast.trendDirection === 'worsening' ||
      forecast.pm25TrendDirection === 'worsening') &&
    forecast.deteriorationWindow
  ) {
    forecastAlerts.push({
      id: 'alert-deteriorating',
      severity:
        forecast.deteriorationWindow.peakAqi >= 101 ? 'warning' : 'caution',
      title: 'Deteriorating Air Quality Trend',
      timeWindow: `${formatHourShort(forecast.deteriorationWindow.startTime)}–${formatHourShort(forecast.deteriorationWindow.endTime)}`,
      ruleIds: ['FORECAST-DETERIORATION'],
      supportingMeasurements: [
        `12h AQI trend: ${forecast.trendDirection} (+${forecast.deteriorationWindow.deltaAqi} to peak ${forecast.deteriorationWindow.peakAqi})`,
        `PM₂.₅ trend: ${forecast.pm25TrendDirection}`,
      ],
      explanation:
        'Modeled particulate and composite AQI levels worsen progressively over the coming hours.',
      recommendedAction:
        'Schedule necessary outdoor errands or school/commute transit in earlier hours before concentrations build.',
      affectedProfiles: allMemberLabels,
    })
  }

  if (forecast.betterOutdoorWindows.length > 0) {
    const bestWin = forecast.betterOutdoorWindows[0]
    forecastAlerts.push({
      id: 'alert-clean-window',
      severity: 'info',
      title: 'Cleaner Outdoor Activity Window Identified',
      timeWindow: `${formatHourShort(bestWin.startTime)}–${formatHourShort(bestWin.endTime)}`,
      ruleIds: ['FORECAST-CLEAN-WINDOW'],
      supportingMeasurements: [
        `3h Avg US AQI: ${bestWin.averageAqi} (range ${bestWin.minAqi}–${bestWin.maxAqi})`,
      ],
      explanation:
        'This 3-hour window provides the lowest modeled cumulative inhalation dose in the next 24 hours.',
      recommendedAction:
        bestWin.averageAqi <= 50
          ? 'Prioritize outdoor exercise, dog walks, and children’s outdoor play during this window.'
          : 'Use this window for necessary outdoor trips while pacing vigorous exertion for sensitive members.',
      affectedProfiles: allMemberLabels,
    })
  }

  if (forecast.availableHoursCount === 0) {
    forecastAlerts.push({
      id: 'alert-forecast-unavailable',
      severity: 'caution',
      title: 'Hourly Forecast Data Unavailable',
      timeWindow: 'Next 24 hours',
      ruleIds: ['FORECAST-DATA-MISSING'],
      supportingMeasurements: [
        `Available hourly points: 0 / ${forecast.totalHoursCount}`,
      ],
      explanation:
        'Upcoming hourly forecast values are missing, so future spikes or clean ventilation windows cannot be confirmed.',
      recommendedAction:
        'Re-check conditions frequently and avoid scheduling unverified prolonged outdoor activities.',
      affectedProfiles: allMemberLabels,
    })
  }

  // Daily Family Action Plan (3 to 5 prioritized actions across Outdoor, Indoor, Lower-Emission)
  const candidateActions: DailyActionItem[] = []

  // 1. Outdoor Exposure Action
  if (overallSeverity === 'alert' || forecast.shouldMoveIndoorsHours.length >= 6) {
    candidateActions.push({
      id: 'action-outdoor-relocate',
      title: 'Relocate High-Exertion Outdoor Activities Indoors',
      description:
        'Shift children’s outdoor play, running/training, and non-essential errands indoors; fit-check N95/FFP2 respirators for unavoidable transit or outdoor shifts.',
      category: 'outdoor_exposure',
      priority: overallSeverity === 'alert' ? 'critical' : 'high',
      recommendedTime:
        forecast.shouldMoveIndoorsHours.length > 0
          ? `Especially ${formatHourShort(forecast.shouldMoveIndoorsHours[0])} onward`
          : 'Immediate / Today',
      supportingEnvironmentalData: [
        `Current US AQI: ${aqi ?? 'unavailable'}`,
        ...(forecast.next24hMaxAqi !== null
          ? [`24h Peak Forecast AQI: ${forecast.next24hMaxAqi}`]
          : []),
      ],
      relevantFamilyMembers: allMemberLabels,
      triggeredRuleIds: mostProtectiveAssessment.triggeredRules.map(
        (r) => r.ruleId,
      ),
    })
  } else if (forecast.betterOutdoorWindows.length > 0) {
    const win = forecast.betterOutdoorWindows[0]
    candidateActions.push({
      id: 'action-outdoor-window',
      title: 'Schedule Outdoor Time in the Cleanest 3-Hour Window',
      description: `Plan walks, outdoor work sprints, and play between ${formatHourShort(win.startTime)} and ${formatHourShort(win.endTime)} away from arterial traffic.`,
      category: 'outdoor_exposure',
      priority: overallSeverity === 'warning' ? 'high' : 'medium',
      recommendedTime: `${formatHourShort(win.startTime)}–${formatHourShort(win.endTime)}`,
      supportingEnvironmentalData: [
        `Window Avg US AQI: ${win.averageAqi} (min ${win.minAqi})`,
        ...(forecast.peakPollutionHour
          ? [`Avoid peak at ${formatHourShort(forecast.peakPollutionHour.time)} (AQI ${forecast.peakPollutionHour.usAqi})`]
          : []),
      ],
      relevantFamilyMembers: allMemberLabels,
      triggeredRuleIds: ['FORECAST-CLEAN-WINDOW'],
    })
  } else {
    candidateActions.push({
      id: 'action-outdoor-caution',
      title: 'Verify Conditions Before Prolonged Outdoor Plans',
      description:
        'Keep outdoor exertion moderate and close to low-traffic streets until missing or elevated forecast windows clear.',
      category: 'outdoor_exposure',
      priority: 'high',
      recommendedTime: 'Before heading outdoors',
      supportingEnvironmentalData: [
        `Current US AQI: ${aqi ?? 'unavailable'}`,
        `Forecast hours available: ${forecast.availableHoursCount}/${forecast.totalHoursCount}`,
      ],
      relevantFamilyMembers: allMemberLabels,
      triggeredRuleIds: [
        aqi === null ? 'DATA-MISSING-01' : 'FORECAST-DATA-MISSING',
      ],
    })
  }

  // 2. Indoor Air Quality Action (Filtration + Ventilation)
  const indoorIntelligence = buildIndoorIntelligence(
    aqi,
    pm25,
    no2,
    ozone,
    forecast,
    overallSeverity,
    input.isStale,
  )
  const ventRec = indoorIntelligence[0]
  candidateActions.push({
    id: 'action-indoor-filtration',
    title:
      ventRec.status === 'keep_closed'
        ? 'Seal Windows & Run Continuous HEPA Filtration'
        : ventRec.status === 'recommended'
          ? 'Use Verified Cross-Ventilation & Maintain HEPA Sleep Zones'
          : 'Protect Indoor Air & Hold Window Opening Until Verified',
    description: `${ventRec.guidance} ${indoorIntelligence[2].guidance}`,
    category: 'indoor_air',
    priority:
      overallSeverity === 'alert'
        ? 'critical'
        : overallSeverity === 'warning'
          ? 'high'
          : 'medium',
    recommendedTime: ventRec.timingNote,
    supportingEnvironmentalData: [
      ventRec.supportingMeasurement,
      indoorIntelligence[2].supportingMeasurement,
    ],
    relevantFamilyMembers: allMemberLabels,
    triggeredRuleIds: [ventRec.ruleId, indoorIntelligence[2].ruleId],
  })

  // 3. Cooking & Indoor Source Control Action
  candidateActions.push({
    id: 'action-indoor-cooking',
    title: 'Control Cooking & Indoor Combustion Particles',
    description:
      'Engage ducted kitchen exhaust before cooking, keep lids on pans, wet-wipe dust instead of dry sweeping, and avoid candles or incense.',
    category: 'indoor_air',
    priority: pm25 !== null && pm25 > 15 ? 'high' : 'routine',
    recommendedTime: 'During meal prep & daily cleaning',
    supportingEnvironmentalData: [
      pm25 !== null
        ? `Ambient PM₂.₅: ${pm25.toFixed(1)} µg/m³`
        : 'Ambient PM₂.₅: unavailable',
    ],
    relevantFamilyMembers: allMemberLabels,
    triggeredRuleIds: ['INDOOR-COOK-01', 'INDOOR-CLEAN-WET', 'INDOOR-SRC-ZERO'],
  })

  // 4. Lower-Emission Household Routine Action
  candidateActions.push({
    id: 'action-lower-emission',
    title: 'Adopt Lower-Emission Commutes & Side-Street Routing',
    description:
      'Consolidate car trips, eliminate vehicle idling near school drop-offs, use cabin air recirculation in congestion, and walk one block off main roadways.',
    category: 'lower_emission',
    priority: no2 !== null && no2 > 40 ? 'high' : 'medium',
    recommendedTime: 'Morning & evening commute hours',
    supportingEnvironmentalData: [
      no2 !== null
        ? `Current NO₂: ${no2.toFixed(1)} µg/m³`
        : 'Traffic corridor NO₂ precaution',
      ...(ozone !== null ? [`Current O₃: ${ozone.toFixed(1)} µg/m³`] : []),
    ],
    relevantFamilyMembers: allMemberLabels,
    triggeredRuleIds:
      no2 !== null && no2 > 40
        ? ['POLLUTANT-NO2-TRAFFIC']
        : ['LOWER-EMISSION-ROUTINE'],
  })

  // 5. Optional Proactive Spike / Sensitive Member Check-in Action (keeps total 4–5 items)
  if (
    rankedSpikes.length > 0 ||
    selectedProfileIds.includes('respiratory') ||
    selectedProfileIds.includes('children') ||
    selectedProfileIds.includes('outdoor_worker')
  ) {
    const spike = rankedSpikes[0]?.spike
    candidateActions.push({
      id: 'action-proactive-prep',
      title: spike
        ? 'Prepare Before Forecast Spike Arrives'
        : 'Confirm Sensitive Member Readiness',
      description: spike
        ? `Finish outdoor errands prior to ${formatHourShort(spike.startTime)}, prepare N95/FFP2 masks, and keep prescribed rescue inhalers accessible.`
        : 'Keep prescribed asthma/respiratory action plans and properly sized N95/FFP2 masks accessible before extended outdoor time.',
      category: 'outdoor_exposure',
      priority: spike ? 'high' : 'routine',
      recommendedTime: spike
        ? `Before ${formatHourShort(spike.startTime)}`
        : 'Prior to school, training, or work shifts',
      supportingEnvironmentalData: spike
        ? formatSpikeMeasurements(spike)
        : [`Active protective profile: ${mostProtectiveAssessment.profileLabel}`],
      relevantFamilyMembers: memberAssessments
        .filter(
          (m) =>
            m.profileId === 'respiratory' ||
            m.profileId === 'children' ||
            m.profileId === 'elderly' ||
            m.profileId === 'outdoor_worker' ||
            Boolean(spike),
        )
        .map((m) => m.profileLabel),
      triggeredRuleIds: spike
        ? ['FORECAST-SPIKE-PROACTIVE']
        : mostProtectiveAssessment.triggeredRules.map((r) => r.ruleId),
    })
  }

  const dailyActionPlan = [...candidateActions]
    .sort(
      (a, b) =>
        ACTION_PRIORITY_RANK[a.priority] - ACTION_PRIORITY_RANK[b.priority],
    )
    .slice(0, 5)

  const summaryHeadline =
    memberAssessments.length === 1
      ? mostProtectiveAssessment.summaryHeadline
      : `Household Protection (${memberAssessments.length} profiles): ${mostProtectiveAssessment.summaryHeadline}`

  return {
    selectedProfileIds,
    overallSeverity,
    aqiCategoryId: input.interpretation.categoryId,
    mostProtectiveProfileId: mostProtectiveAssessment.profileId,
    mostProtectiveProfileLabel: mostProtectiveAssessment.profileLabel,
    summaryHeadline,
    conflictResolutionNote,
    memberAssessments,
    forecastAlerts,
    dailyActionPlan,
    indoorIntelligence,
    modelUncertaintyNote:
      'Guidance relies on Open-Meteo gridded atmospheric forecasts (~11–40 km resolution). Hyperlocal street-canyon traffic, construction dust, or indoor cooking can cause higher localized exposure; this tool provides environmental guidance, not medical diagnosis or guarantees.',
    dataConfidenceNote: mostProtectiveAssessment.dataConfidenceNote,
  }
}
