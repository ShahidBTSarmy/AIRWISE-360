import { describe, expect, it } from 'vitest'
import { analyzeHourlyForecast } from '../engine/forecastAnalysis'
import type { HourlyAirQualityPoint } from '../types/airQuality'

function makePoint(time: string, usAqi: number | null): HourlyAirQualityPoint {
  return {
    time,
    usAqi,
    pm2_5: null,
    pm10: null,
    nitrogen_dioxide: null,
    ozone: null,
    sulphur_dioxide: null,
    carbon_monoxide: null,
  }
}

describe('Hourly Forecast Window Analysis', () => {
  it('identifies the cleanest 3-hour window, peak hour, and worsening trend', () => {
    const hourly: HourlyAirQualityPoint[] = [
      makePoint('2026-11-27T06:00', 42),
      makePoint('2026-11-27T07:00', 38),
      makePoint('2026-11-27T08:00', 40),
      makePoint('2026-11-27T09:00', 55),
      makePoint('2026-11-27T10:00', 70),
      makePoint('2026-11-27T11:00', 85),
      makePoint('2026-11-27T12:00', 96),
      makePoint('2026-11-27T13:00', 110),
    ]

    const summary = analyzeHourlyForecast(hourly, 3)
    expect(summary.cleanestWindow).toEqual({
      startTime: '2026-11-27T06:00',
      endTime: '2026-11-27T08:00',
      averageAqi: 40,
      minAqi: 38,
    })
    expect(summary.peakPollutionHour).toEqual({
      time: '2026-11-27T13:00',
      usAqi: 110,
    })
    expect(summary.trendDirection).toBe('worsening')
    expect(summary.availableHoursCount).toBe(8)
  })

  it('skips windows containing null values and reports insufficient data when all null', () => {
    const hourly: HourlyAirQualityPoint[] = [
      makePoint('2026-11-27T06:00', null),
      makePoint('2026-11-27T07:00', 25),
      makePoint('2026-11-27T08:00', null),
    ]

    const partial = analyzeHourlyForecast(hourly, 3)
    expect(partial.cleanestWindow).toBeNull()
    expect(partial.peakPollutionHour).toEqual({
      time: '2026-11-27T07:00',
      usAqi: 25,
    })

    const empty = analyzeHourlyForecast([makePoint('2026-11-27T06:00', null)])
    expect(empty.trendDirection).toBe('insufficient_data')
    expect(empty.availableHoursCount).toBe(0)
  })

  it('preserves peakAqi as null and avoids fabricating deltaFromBaseline on PM2.5-only spikes', () => {
    const hourly: HourlyAirQualityPoint[] = [
      {
        ...makePoint('2026-11-27T08:00', null),
        pm2_5: 14.0,
      },
      {
        ...makePoint('2026-11-27T09:00', null),
        pm2_5: 42.6,
      },
      {
        ...makePoint('2026-11-27T10:00', null),
        pm2_5: 58.2,
      },
    ]

    const summary = analyzeHourlyForecast(hourly, 3, 45)
    expect(summary.upcomingSpikes).toHaveLength(1)
    expect(summary.upcomingSpikes[0]).toEqual({
      startTime: '2026-11-27T09:00',
      endTime: '2026-11-27T10:00',
      peakTime: '2026-11-27T10:00',
      peakAqi: null,
      peakPm25: 58.2,
      peakPm25Time: '2026-11-27T10:00',
      deltaFromBaseline: null,
      reason: 'pm25_spike',
    })
  })
})
