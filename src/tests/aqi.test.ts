import { describe, expect, it } from 'vitest'
import {
  buildPollutantReadings,
  calculatePollutantSubIndex,
  classifyUsAqi,
  findDominantPollutant,
  interpretUsAqi,
} from '../engine/aqi'

describe('US AQI Engine', () => {
  it('classifies every US EPA AQI category boundary accurately', () => {
    expect(classifyUsAqi(0)).toBe('good')
    expect(classifyUsAqi(50)).toBe('good')
    expect(classifyUsAqi(51)).toBe('moderate')
    expect(classifyUsAqi(100)).toBe('moderate')
    expect(classifyUsAqi(101)).toBe('sensitive')
    expect(classifyUsAqi(150)).toBe('sensitive')
    expect(classifyUsAqi(151)).toBe('unhealthy')
    expect(classifyUsAqi(200)).toBe('unhealthy')
    expect(classifyUsAqi(201)).toBe('very_unhealthy')
    expect(classifyUsAqi(300)).toBe('very_unhealthy')
    expect(classifyUsAqi(301)).toBe('hazardous')
    expect(classifyUsAqi(450)).toBe('hazardous')
  })

  it('handles null, negative, and non-finite AQI values without fabricating zeros', () => {
    expect(classifyUsAqi(null)).toBe('unavailable')
    expect(classifyUsAqi(-5)).toBe('unavailable')
    expect(classifyUsAqi(Number.NaN)).toBe('unavailable')

    const missing = interpretUsAqi(null, [null, null])
    expect(missing.aqi).toBeNull()
    expect(missing.categoryId).toBe('unavailable')
    expect(missing.source).toBe('unavailable')
  })

  it('computes PM2.5 and PM10 sub-indices using EPA breakpoints', () => {
    expect(calculatePollutantSubIndex('pm2_5', 9.0)).toBe(50)
    expect(calculatePollutantSubIndex('pm2_5', 35.4)).toBe(100)
    expect(calculatePollutantSubIndex('pm2_5', 55.4)).toBe(150)
    expect(calculatePollutantSubIndex('pm10', 54)).toBe(50)
    expect(calculatePollutantSubIndex('pm10', 154)).toBe(100)
    expect(calculatePollutantSubIndex('pm2_5', null)).toBeNull()
  })

  it('derives overall US AQI from pollutant sub-indices when composite AQI is missing', () => {
    const pollutants = buildPollutantReadings({
      pm2_5: 40.0,
      pm10: 60.0,
      ozone: null,
    })

    const dominant = findDominantPollutant(pollutants)
    expect(dominant?.key).toBe('pm2_5')
    expect(dominant?.subIndexUsAqi).toBeGreaterThan(100)

    const derived = interpretUsAqi(
      null,
      pollutants.map((p) => p.subIndexUsAqi),
    )
    expect(derived.source).toBe('derived_from_pollutants')
    expect(derived.categoryId).toBe('sensitive')
    expect(derived.aqi).toBe(dominant?.subIndexUsAqi)
  })
})
