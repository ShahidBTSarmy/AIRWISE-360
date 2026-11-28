import { describe, expect, it } from 'vitest'
import { buildPollutantReadings, interpretUsAqi } from '../engine/aqi'
import {
  evaluateFamilySafety,
  evaluateHouseholdIntelligence,
} from '../engine/safetyRules'
import type { HourlyAirQualityPoint } from '../types/airQuality'

function makeHourlySeries(
  entries: Array<{ time: string; usAqi: number | null; pm2_5?: number | null }>,
): HourlyAirQualityPoint[] {
  return entries.map((e) => ({
    time: e.time,
    usAqi: e.usAqi,
    pm2_5: e.pm2_5 ?? null,
    pm10: null,
    nitrogen_dioxide: null,
    ozone: null,
    sulphur_dioxide: null,
    carbon_monoxide: null,
  }))
}

describe('Sprint 01: Forecast-Aware Multi-Member Household Intelligence', () => {
  it('evaluates multiple household members independently and resolves conflicting risk thresholds', () => {
    const pollutants = buildPollutantReadings({
      pm2_5: 18.2,
      pm10: 36.0,
      nitrogen_dioxide: 45.0,
      ozone: 62.0,
    })
    const interpretation = interpretUsAqi(72)
    const hourly = makeHourlySeries([
      { time: '2026-11-27T07:00', usAqi: 46, pm2_5: 8.5 },
      { time: '2026-11-27T08:00', usAqi: 48, pm2_5: 9.0 },
      { time: '2026-11-27T09:00', usAqi: 50, pm2_5: 9.8 },
      { time: '2026-11-27T10:00', usAqi: 68, pm2_5: 17.0 },
      { time: '2026-11-27T11:00', usAqi: 72, pm2_5: 18.2 },
      { time: '2026-11-27T12:00', usAqi: 74, pm2_5: 19.0 },
    ])

    const report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['general', 'children', 'respiratory', 'outdoor_worker'],
      interpretation,
      pollutants,
      hourly,
      isStale: false,
    })

    expect(report.memberAssessments).toHaveLength(4)
    const generalAssessment = report.memberAssessments.find(
      (m) => m.profileId === 'general',
    )
    const respiratoryAssessment = report.memberAssessments.find(
      (m) => m.profileId === 'respiratory',
    )
    const workerAssessment = report.memberAssessments.find(
      (m) => m.profileId === 'outdoor_worker',
    )

    // General has lower baseline AQI risk than respiratory/worker/children
    expect(generalAssessment?.triggeredRules.some((r) => r.ruleId === 'AQI-BAND-MODERATE')).toBe(true)
    expect(respiratoryAssessment?.triggeredRules.some((r) => r.ruleId === 'AQI-BAND-MOD-SENSITIVE')).toBe(true)
    expect(workerAssessment?.triggeredRules.some((r) => r.ruleId === 'AQI-BAND-MOD-SENSITIVE')).toBe(true)

    // Most protective profile prioritized without losing individual notes
    expect(report.overallSeverity).toBe('caution')
    expect(report.mostProtectiveProfileId).toBe('respiratory')
  })

  it('surfaces explicit conflict resolution note when member severities diverge', () => {
    const pollutants = buildPollutantReadings({
      pm2_5: 12.0, // Below 15 WHO threshold so general stays at 'info'
      nitrogen_dioxide: 48.0,
    })
    const interpretation = interpretUsAqi(72)
    const hourly = makeHourlySeries([
      { time: '2026-11-27T07:00', usAqi: 65, pm2_5: 12.0 },
      { time: '2026-11-27T08:00', usAqi: 70, pm2_5: 12.0 },
      { time: '2026-11-27T09:00', usAqi: 72, pm2_5: 12.0 },
    ])

    const report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['general', 'respiratory'],
      interpretation,
      pollutants,
      hourly,
      isStale: false,
    })

    expect(
      report.memberAssessments.find((m) => m.profileId === 'general')?.overallSeverity,
    ).toBe('info')
    expect(
      report.memberAssessments.find((m) => m.profileId === 'respiratory')?.overallSeverity,
    ).toBe('caution')
    expect(report.overallSeverity).toBe('caution')
    expect(report.conflictResolutionNote).toMatch(/differing risk thresholds/i)
  })

  it('detects upcoming forecast pollution spikes and emits traceable alert metadata', () => {
    const pollutants = buildPollutantReadings({ pm2_5: 10.5 })
    const interpretation = interpretUsAqi(44)
    const hourly = makeHourlySeries([
      { time: '2026-11-27T08:00', usAqi: 44, pm2_5: 10.5 },
      { time: '2026-11-27T09:00', usAqi: 52, pm2_5: 12.0 },
      { time: '2026-11-27T10:00', usAqi: 68, pm2_5: 19.0 },
      { time: '2026-11-27T11:00', usAqi: 118, pm2_5: 42.0 },
      { time: '2026-11-27T12:00', usAqi: 136, pm2_5: 49.5 },
      { time: '2026-11-27T13:00', usAqi: 125, pm2_5: 44.0 },
      { time: '2026-11-27T14:00', usAqi: 90, pm2_5: 28.0 },
    ])

    const report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['children', 'athlete'],
      interpretation,
      pollutants,
      hourly,
      isStale: false,
    })

    const spikeAlert = report.forecastAlerts.find((a) =>
      a.ruleIds.includes('FORECAST-SPIKE-PROACTIVE'),
    )
    expect(spikeAlert).toBeDefined()
    expect(spikeAlert?.severity).toBe('warning')
    expect(spikeAlert?.timeWindow).toBe('11:00–14:00')
    expect(spikeAlert?.supportingMeasurements.join(' ')).toContain('136')
    expect(spikeAlert?.supportingMeasurements.length).toBeGreaterThan(0)
    expect(spikeAlert?.explanation.length).toBeGreaterThan(10)
    expect(spikeAlert?.recommendedAction.length).toBeGreaterThan(10)

    // Even when current AQI is Good (44), upcoming spike prevents blind window opening
    const ventRec = report.indoorIntelligence.find(
      (r) => r.topic === 'ventilation_timing',
    )
    expect(ventRec?.status).toBe('keep_closed')
    expect(ventRec?.ruleId).toBe('INDOOR-VENT-CLOSED')
  })

  it('produces 3 to 5 prioritized daily actions covering outdoor, indoor, and lower-emission pillars', () => {
    const pollutants = buildPollutantReadings({
      pm2_5: 42.0,
      nitrogen_dioxide: 58.0,
    })
    const interpretation = interpretUsAqi(132)
    const hourly = makeHourlySeries([
      { time: '2026-11-27T07:00', usAqi: 120, pm2_5: 38.0 },
      { time: '2026-11-27T08:00', usAqi: 135, pm2_5: 44.0 },
      { time: '2026-11-27T09:00', usAqi: 155, pm2_5: 56.0 },
      { time: '2026-11-27T10:00', usAqi: 145, pm2_5: 50.0 },
      { time: '2026-11-27T11:00', usAqi: 130, pm2_5: 41.0 },
      { time: '2026-11-27T12:00', usAqi: 115, pm2_5: 36.0 },
    ])

    const report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['elderly', 'outdoor_worker'],
      interpretation,
      pollutants,
      hourly,
      isStale: false,
    })

    expect(report.dailyActionPlan.length).toBeGreaterThanOrEqual(3)
    expect(report.dailyActionPlan.length).toBeLessThanOrEqual(5)

    const categories = new Set(report.dailyActionPlan.map((a) => a.category))
    expect(categories.has('outdoor_exposure')).toBe(true)
    expect(categories.has('indoor_air')).toBe(true)
    expect(categories.has('lower_emission')).toBe(true)

    // Verify strict priority ordering (high before medium/routine)
    const rankMap = { critical: 0, high: 1, medium: 2, routine: 3 }
    for (let i = 1; i < report.dailyActionPlan.length; i++) {
      expect(
        rankMap[report.dailyActionPlan[i].priority],
      ).toBeGreaterThanOrEqual(rankMap[report.dailyActionPlan[i - 1].priority])
    }

    for (const action of report.dailyActionPlan) {
      expect(action.title.length).toBeGreaterThan(0)
      expect(action.recommendedTime.length).toBeGreaterThan(0)
      expect(action.supportingEnvironmentalData.length).toBeGreaterThan(0)
      expect(action.relevantFamilyMembers.length).toBeGreaterThan(0)
      expect(action.triggeredRuleIds.length).toBeGreaterThan(0)
    }

    // All 5 indoor topics covered
    expect(report.indoorIntelligence).toHaveLength(5)
  })

  it('enforces safe no-data behavior and never recommends opening windows when readings are missing', () => {
    const pollutants = buildPollutantReadings({})
    const interpretation = interpretUsAqi(null, [])
    const hourly = makeHourlySeries([
      { time: '2026-11-27T08:00', usAqi: null, pm2_5: null },
      { time: '2026-11-27T09:00', usAqi: null, pm2_5: null },
    ])

    const report = evaluateHouseholdIntelligence({
      selectedProfileIds: [],
      interpretation,
      pollutants,
      hourly,
      isStale: true,
    })

    // Defaults safely to general profile when empty array passed
    expect(report.selectedProfileIds).toEqual(['general'])
    expect(report.overallSeverity).toBe('caution')
    expect(
      report.forecastAlerts.some((a) => a.ruleIds.includes('DATA-MISSING-01')),
    ).toBe(true)
    expect(
      report.forecastAlerts.some((a) =>
        a.ruleIds.includes('FORECAST-DATA-MISSING'),
      ),
    ).toBe(true)

    const ventRec = report.indoorIntelligence.find(
      (r) => r.topic === 'ventilation_timing',
    )
    expect(ventRec?.status).not.toBe('recommended')
    expect(ventRec?.ruleId).toBe('INDOOR-VENT-VERIFY')
  })

  it('only recommends window ventilation when AQI, PM2.5, NO2, O3, and next-6h forecast are all verified clean', () => {
    const pollutants = buildPollutantReadings({
      pm2_5: 7.2,
      nitrogen_dioxide: 18.0,
      ozone: 45.0,
    })
    const interpretation = interpretUsAqi(32)
    const cleanHourly = makeHourlySeries([
      { time: '2026-11-27T06:00', usAqi: 30, pm2_5: 6.8 },
      { time: '2026-11-27T07:00', usAqi: 32, pm2_5: 7.2 },
      { time: '2026-11-27T08:00', usAqi: 35, pm2_5: 7.5 },
      { time: '2026-11-27T09:00', usAqi: 38, pm2_5: 8.1 },
      { time: '2026-11-27T10:00', usAqi: 41, pm2_5: 8.6 },
      { time: '2026-11-27T11:00', usAqi: 44, pm2_5: 9.0 },
    ])

    const report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['children', 'general'],
      interpretation,
      pollutants,
      hourly: cleanHourly,
      isStale: false,
    })

    const ventRec = report.indoorIntelligence.find(
      (r) => r.topic === 'ventilation_timing',
    )
    expect(ventRec?.status).toBe('recommended')
    expect(ventRec?.ruleId).toBe('INDOOR-VENT-VERIFIED')
  })

  it('evaluates all upcoming spikes and prioritizes a later severe spike over an earlier mild climb', () => {
    const pollutants = buildPollutantReadings({
      pm2_5: 9.0,
      nitrogen_dioxide: 16.0,
      ozone: 40.0,
    })
    const interpretation = interpretUsAqi(42)
    const hourly = makeHourlySeries([
      { time: '2026-11-27T08:00', usAqi: 42, pm2_5: 9.0 },
      { time: '2026-11-27T09:00', usAqi: 78, pm2_5: 22.0 }, // First spike (mild rapid climb)
      { time: '2026-11-27T10:00', usAqi: 55, pm2_5: 13.0 },
      { time: '2026-11-27T11:00', usAqi: 165, pm2_5: 68.0 }, // Second spike (severe alert)
      { time: '2026-11-27T12:00', usAqi: 158, pm2_5: 62.0 },
    ])

    const member = evaluateFamilySafety({
      profileId: 'general',
      interpretation,
      pollutants,
      isStale: false,
      hourly,
    })

    expect(member.overallSeverity).toBe('alert')
    const spikeRule = member.triggeredRules.find(
      (r) => r.ruleId === 'FORECAST-SPIKE-PROACTIVE',
    )
    expect(spikeRule?.timeWindow).toBe('11:00–12:00')
    expect(spikeRule?.triggerMetric).toContain('165')

    const report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['general', 'children'],
      interpretation,
      pollutants,
      hourly,
      isStale: false,
    })
    expect(report.overallSeverity).toBe('alert')
    expect(report.forecastAlerts[0]?.ruleIds).toContain('FORECAST-SPIKE-PROACTIVE')
    expect(report.forecastAlerts[0]?.timeWindow).toBe('11:00–12:00')
  })

  it('triggers proactive protection on PM2.5-only spikes even when current and forecast usAqi are null', () => {
    const pollutants = buildPollutantReadings({})
    const interpretation = interpretUsAqi(null, [])
    const hourly = makeHourlySeries([
      { time: '2026-11-27T08:00', usAqi: null, pm2_5: 12.0 },
      { time: '2026-11-27T09:00', usAqi: null, pm2_5: 48.5 },
      { time: '2026-11-27T10:00', usAqi: null, pm2_5: 61.2 },
    ])

    const member = evaluateFamilySafety({
      profileId: 'children',
      interpretation,
      pollutants,
      isStale: false,
      hourly,
    })

    expect(member.overallSeverity).toBe('alert')
    expect(member.triggeredRules.map((r) => r.ruleId)).toEqual(
      expect.arrayContaining(['DATA-MISSING-01', 'FORECAST-SPIKE-PROACTIVE']),
    )

    const report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['children'],
      interpretation,
      pollutants,
      hourly,
      isStale: false,
    })
    const spikeAlert = report.forecastAlerts.find((a) =>
      a.ruleIds.includes('FORECAST-SPIKE-PROACTIVE'),
    )
    expect(spikeAlert).toBeDefined()
    expect(spikeAlert?.supportingMeasurements.join(' ')).toContain('61.2')
    expect(spikeAlert?.supportingMeasurements.join(' ')).not.toContain('US AQI: 0')
  })

  it('blocks verified ventilation on elevated NO2/O3, missing NO2/O3, or stale data and labels INDOOR-SRC-ZERO properly', () => {
    const cleanHourly = makeHourlySeries([
      { time: '2026-11-27T06:00', usAqi: 30, pm2_5: 7.0 },
      { time: '2026-11-27T07:00', usAqi: 32, pm2_5: 7.2 },
      { time: '2026-11-27T08:00', usAqi: 35, pm2_5: 7.5 },
      { time: '2026-11-27T09:00', usAqi: 36, pm2_5: 7.8 },
      { time: '2026-11-27T10:00', usAqi: 38, pm2_5: 8.0 },
      { time: '2026-11-27T11:00', usAqi: 40, pm2_5: 8.2 },
    ])
    const interpretation = interpretUsAqi(32)

    // 1. Elevated NO2 (>40) blocks ventilation
    const highNo2Report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['children'],
      interpretation,
      pollutants: buildPollutantReadings({
        pm2_5: 7.2,
        nitrogen_dioxide: 48.0,
        ozone: 45.0,
      }),
      hourly: cleanHourly,
      isStale: false,
    })
    const ventNo2 = highNo2Report.indoorIntelligence.find(
      (r) => r.topic === 'ventilation_timing',
    )
    expect(ventNo2?.status).toBe('keep_closed')
    expect(ventNo2?.ruleId).toBe('INDOOR-VENT-CLOSED')

    // 2. Elevated O3 (>100) blocks ventilation
    const highO3Report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['athlete'],
      interpretation,
      pollutants: buildPollutantReadings({
        pm2_5: 7.2,
        nitrogen_dioxide: 18.0,
        ozone: 112.0,
      }),
      hourly: cleanHourly,
      isStale: false,
    })
    const ventO3 = highO3Report.indoorIntelligence.find(
      (r) => r.topic === 'ventilation_timing',
    )
    expect(ventO3?.status).toBe('keep_closed')
    expect(ventO3?.ruleId).toBe('INDOOR-VENT-CLOSED')

    // 3. Missing NO2 / O3 forces VERIFY (never VERIFIED)
    const missingGasReport = evaluateHouseholdIntelligence({
      selectedProfileIds: ['general'],
      interpretation,
      pollutants: buildPollutantReadings({
        pm2_5: 7.2,
        nitrogen_dioxide: null,
        ozone: null,
      }),
      hourly: cleanHourly,
      isStale: false,
    })
    const ventMissing = missingGasReport.indoorIntelligence.find(
      (r) => r.topic === 'ventilation_timing',
    )
    expect(ventMissing?.status).toBe('caution')
    expect(ventMissing?.ruleId).toBe('INDOOR-VENT-VERIFY')

    // 4. Stale data forces VERIFY (never VERIFIED)
    const staleReport = evaluateHouseholdIntelligence({
      selectedProfileIds: ['general'],
      interpretation,
      pollutants: buildPollutantReadings({
        pm2_5: 7.2,
        nitrogen_dioxide: 18.0,
        ozone: 45.0,
      }),
      hourly: cleanHourly,
      isStale: true,
    })
    const ventStale = staleReport.indoorIntelligence.find(
      (r) => r.topic === 'ventilation_timing',
    )
    expect(ventStale?.status).toBe('caution')
    expect(ventStale?.ruleId).toBe('INDOOR-VENT-VERIFY')

    // 5. Source reduction uses 'avoid_combustion' when severity/PM is elevated
    const highPmReport = evaluateHouseholdIntelligence({
      selectedProfileIds: ['children'],
      interpretation: interpretUsAqi(120),
      pollutants: buildPollutantReadings({
        pm2_5: 40.0,
        nitrogen_dioxide: 30.0,
        ozone: 50.0,
      }),
      hourly: cleanHourly,
      isStale: false,
    })
    const srcRec = highPmReport.indoorIntelligence.find(
      (r) => r.ruleId === 'INDOOR-SRC-ZERO',
    )
    expect(srcRec?.status).toBe('avoid_combustion')
  })
})
