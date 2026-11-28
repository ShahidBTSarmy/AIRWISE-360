import { describe, expect, it } from 'vitest'
import { buildPollutantReadings, interpretUsAqi } from '../engine/aqi'
import { evaluateFamilySafety } from '../engine/safetyRules'

describe('Deterministic Family Safety Rules Engine', () => {
  it('triggers missing data guardrail when AQI is unavailable', () => {
    const pollutants = buildPollutantReadings({})
    const interpretation = interpretUsAqi(null, [])
    const assessment = evaluateFamilySafety({
      profileId: 'children',
      interpretation,
      pollutants,
      isStale: true,
    })

    expect(assessment.overallSeverity).toBe('caution')
    expect(assessment.triggeredRules[0]?.ruleId).toBe('DATA-MISSING-01')
  })

  it('differentiates Moderate AQI guidance between general adults and children/respiratory profiles', () => {
    const pollutants = buildPollutantReadings({
      pm2_5: 19.5,
      pm10: 35,
      nitrogen_dioxide: 48,
      ozone: 70,
    })
    const interpretation = interpretUsAqi(72)

    const general = evaluateFamilySafety({
      profileId: 'general',
      interpretation,
      pollutants,
      isStale: false,
    })
    const respiratory = evaluateFamilySafety({
      profileId: 'respiratory',
      interpretation,
      pollutants,
      isStale: false,
    })

    expect(general.triggeredRules.some((r) => r.ruleId === 'AQI-BAND-MODERATE')).toBe(
      true,
    )
    expect(
      respiratory.triggeredRules.some(
        (r) => r.ruleId === 'AQI-BAND-MOD-SENSITIVE',
      ),
    ).toBe(true)
    expect(
      respiratory.triggeredRules.some(
        (r) => r.ruleId === 'POLLUTANT-NO2-TRAFFIC',
      ),
    ).toBe(true)
    expect(respiratory.overallSeverity).toBe('caution')
  })

  it('escalates to alert severity for Unhealthy AQI (>150) and triggers WHO PM2.5 rule', () => {
    const pollutants = buildPollutantReadings({
      pm2_5: 68.4,
      pm10: 140,
      ozone: 112,
    })
    const interpretation = interpretUsAqi(162)

    const assessment = evaluateFamilySafety({
      profileId: 'athlete',
      interpretation,
      pollutants,
      isStale: false,
    })

    expect(assessment.overallSeverity).toBe('alert')
    expect(
      assessment.triggeredRules.map((r) => r.ruleId),
    ).toEqual(
      expect.arrayContaining([
        'AQI-BAND-UNHEALTHY',
        'POLLUTANT-PM25-WHO',
        'POLLUTANT-O3-OXIDANT',
      ]),
    )
  })
})
