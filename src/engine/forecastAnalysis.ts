import type {
  BetterOutdoorWindow,
  ForecastSpikeWindow,
  HourlyAirQualityPoint,
  OutdoorWindowSummary,
} from '../types/airQuality'

function computeSeriesTrend(
  values: number[],
  thresholdDelta: number,
): 'improving' | 'worsening' | 'steady' | 'insufficient_data' {
  if (values.length < 6) {
    return 'insufficient_data'
  }
  const half = Math.min(6, Math.floor(values.length / 2))
  const firstAvg =
    values.slice(0, half).reduce((sum, v) => sum + v, 0) / half
  const nextAvg =
    values.slice(half, half * 2).reduce((sum, v) => sum + v, 0) / half
  const delta = nextAvg - firstAvg
  if (delta <= -thresholdDelta) {
    return 'improving'
  }
  if (delta >= thresholdDelta) {
    return 'worsening'
  }
  return 'steady'
}

function detectUpcomingSpikes(
  slice: HourlyAirQualityPoint[],
  baselineAqi: number | null | undefined,
): ForecastSpikeWindow[] {
  const spikes: ForecastSpikeWindow[] = []
  let active: {
    startTime: string
    endTime: string
    peakTime: string
    peakAqi: number | null
    peakPm25: number | null
    peakPm25Time: string | null
    reason: ForecastSpikeWindow['reason']
  } | null = null

  const finalizeSpike = (
    current: NonNullable<typeof active>,
  ): ForecastSpikeWindow => {
    const roundedPeakAqi =
      current.peakAqi !== null ? Math.round(current.peakAqi) : null
    const roundedPeakPm25 =
      current.peakPm25 !== null ? Number(current.peakPm25.toFixed(1)) : null
    const validBaseline =
      baselineAqi !== null &&
      baselineAqi !== undefined &&
      Number.isFinite(baselineAqi)
        ? baselineAqi
        : null

    return {
      startTime: current.startTime,
      endTime: current.endTime,
      peakTime:
        roundedPeakAqi !== null
          ? current.peakTime
          : (current.peakPm25Time ?? current.startTime),
      peakAqi: roundedPeakAqi,
      peakPm25: roundedPeakPm25,
      peakPm25Time: current.peakPm25Time,
      deltaFromBaseline:
        roundedPeakAqi !== null && validBaseline !== null
          ? Math.round(roundedPeakAqi - validBaseline)
          : null,
      reason: current.reason,
    }
  }

  for (const point of slice) {
    const aqi = point.usAqi
    const pm25 = point.pm2_5
    const validAqi = aqi !== null && Number.isFinite(aqi) ? aqi : null
    const validPm25 = pm25 !== null && Number.isFinite(pm25) ? pm25 : null

    const isThresholdSpike = validAqi !== null && validAqi >= 101
    const isRapidClimb =
      validAqi !== null &&
      baselineAqi !== null &&
      baselineAqi !== undefined &&
      Number.isFinite(baselineAqi) &&
      validAqi - baselineAqi >= 25 &&
      validAqi >= 75
    const isPm25Spike = validPm25 !== null && validPm25 > 35.4

    if (isThresholdSpike || isRapidClimb || isPm25Spike) {
      const reason: ForecastSpikeWindow['reason'] = isThresholdSpike
        ? 'threshold_exceedance'
        : isPm25Spike
          ? 'pm25_spike'
          : 'rapid_climb'

      if (!active) {
        active = {
          startTime: point.time,
          endTime: point.time,
          peakTime: validAqi !== null ? point.time : point.time,
          peakAqi: validAqi,
          peakPm25: validPm25,
          peakPm25Time: validPm25 !== null ? point.time : null,
          reason,
        }
      } else {
        active.endTime = point.time
        if (
          validAqi !== null &&
          (active.peakAqi === null || validAqi > active.peakAqi)
        ) {
          active.peakAqi = validAqi
          active.peakTime = point.time
        }
        if (
          validPm25 !== null &&
          (active.peakPm25 === null || validPm25 > active.peakPm25)
        ) {
          active.peakPm25 = validPm25
          active.peakPm25Time = point.time
        }
        if (reason === 'threshold_exceedance') {
          active.reason = 'threshold_exceedance'
        } else if (reason === 'pm25_spike' && active.reason === 'rapid_climb') {
          active.reason = 'pm25_spike'
        }
      }
    } else if (active) {
      spikes.push(finalizeSpike(active))
      active = null
    }
  }

  if (active) {
    spikes.push(finalizeSpike(active))
  }

  return spikes
}

export function analyzeHourlyForecast(
  hourly: HourlyAirQualityPoint[],
  windowHours = 3,
  baselineAqi?: number | null,
): OutdoorWindowSummary {
  const slice = hourly.slice(0, 24)
  const validPoints = slice.filter(
    (point): point is HourlyAirQualityPoint & { usAqi: number } =>
      point.usAqi !== null && Number.isFinite(point.usAqi),
  )

  const validPm25Values = slice
    .map((p) => p.pm2_5)
    .filter((v): v is number => v !== null && Number.isFinite(v))

  if (validPoints.length === 0) {
    const shouldMoveIndoorsHours = slice
      .filter((p) => p.pm2_5 !== null && Number.isFinite(p.pm2_5) && p.pm2_5 >= 35.5)
      .map((p) => p.time)
    const next6hPm25 = slice
      .slice(0, 6)
      .map((p) => p.pm2_5)
      .filter((v): v is number => v !== null && Number.isFinite(v))

    return {
      cleanestWindow: null,
      peakPollutionHour: null,
      trendDirection: 'insufficient_data',
      pm25TrendDirection: computeSeriesTrend(validPm25Values, 4),
      next6hMaxAqi: null,
      next24hMaxAqi: null,
      next6hMaxPm25: next6hPm25.length > 0 ? Math.max(...next6hPm25) : null,
      upcomingSpikes: detectUpcomingSpikes(slice, baselineAqi),
      deteriorationWindow: null,
      betterOutdoorWindows: [],
      shouldMoveIndoorsHours,
      availableHoursCount: 0,
      totalHoursCount: slice.length,
    }
  }

  const peak = validPoints.reduce((maxPoint, point) =>
    point.usAqi > maxPoint.usAqi ? point : maxPoint,
  )

  let cleanestWindow: OutdoorWindowSummary['cleanestWindow'] = null
  const candidateWindows: BetterOutdoorWindow[] = []

  if (slice.length >= windowHours) {
    let bestAverage = Number.POSITIVE_INFINITY
    for (let i = 0; i <= slice.length - windowHours; i++) {
      const chunk = slice.slice(i, i + windowHours)
      if (chunk.some((p) => p.usAqi === null || !Number.isFinite(p.usAqi))) {
        continue
      }
      const aqis = chunk.map((p) => p.usAqi as number)
      const avg = aqis.reduce((sum, v) => sum + v, 0) / aqis.length
      const roundedAvg = Math.round(avg)
      const minAqi = Math.round(Math.min(...aqis))
      const maxAqi = Math.round(Math.max(...aqis))

      if (avg < bestAverage) {
        bestAverage = avg
        cleanestWindow = {
          startTime: chunk[0].time,
          endTime: chunk[chunk.length - 1].time,
          averageAqi: roundedAvg,
          minAqi,
        }
      }

      const isGoodWindow = roundedAvg <= 75 && maxAqi <= 95
      const isMeaningfullyCleaner =
        baselineAqi !== null &&
        baselineAqi !== undefined &&
        Number.isFinite(baselineAqi) &&
        roundedAvg <= baselineAqi - 15 &&
        maxAqi <= 110

      if (isGoodWindow || isMeaningfullyCleaner) {
        candidateWindows.push({
          startTime: chunk[0].time,
          endTime: chunk[chunk.length - 1].time,
          averageAqi: roundedAvg,
          maxAqi,
          minAqi,
        })
      }
    }
  } else {
    const singleBest = validPoints.reduce((minPoint, point) =>
      point.usAqi < minPoint.usAqi ? point : minPoint,
    )
    cleanestWindow = {
      startTime: singleBest.time,
      endTime: singleBest.time,
      averageAqi: Math.round(singleBest.usAqi),
      minAqi: Math.round(singleBest.usAqi),
    }
  }

  // Pick up to 2 non-overlapping cleanest outdoor windows
  const sortedWindows = [...candidateWindows].sort(
    (a, b) => a.averageAqi - b.averageAqi,
  )
  const betterOutdoorWindows: BetterOutdoorWindow[] = []
  for (const win of sortedWindows) {
    const overlaps = betterOutdoorWindows.some(
      (picked) => !(win.endTime < picked.startTime || win.startTime > picked.endTime),
    )
    if (!overlaps) {
      betterOutdoorWindows.push(win)
      if (betterOutdoorWindows.length >= 2) {
        break
      }
    }
  }

  const trendDirection = computeSeriesTrend(
    validPoints.map((p) => p.usAqi),
    8,
  )
  const pm25TrendDirection = computeSeriesTrend(validPm25Values, 4)

  const next6hPoints = slice
    .slice(0, 6)
    .map((p) => p.usAqi)
    .filter((v): v is number => v !== null && Number.isFinite(v))
  const next6hMaxAqi =
    next6hPoints.length > 0 ? Math.round(Math.max(...next6hPoints)) : null
  const next24hMaxAqi = Math.round(peak.usAqi)

  const next6hPm25 = slice
    .slice(0, 6)
    .map((p) => p.pm2_5)
    .filter((v): v is number => v !== null && Number.isFinite(v))
  const next6hMaxPm25 =
    next6hPm25.length > 0 ? Number(Math.max(...next6hPm25).toFixed(1)) : null

  const upcomingSpikes = detectUpcomingSpikes(slice, baselineAqi)

  let deteriorationWindow: OutdoorWindowSummary['deteriorationWindow'] = null
  if (validPoints.length >= 3) {
    const startPoint = validPoints[0]
    const referenceBaseline =
      baselineAqi !== null &&
      baselineAqi !== undefined &&
      Number.isFinite(baselineAqi)
        ? baselineAqi
        : startPoint.usAqi
    const delta = Math.round(peak.usAqi - referenceBaseline)
    if (delta >= 20 && peak.time >= startPoint.time) {
      deteriorationWindow = {
        startTime: startPoint.time,
        endTime: peak.time,
        deltaAqi: delta,
        peakAqi: Math.round(peak.usAqi),
      }
    }
  }

  const shouldMoveIndoorsHours = slice
    .filter(
      (p) =>
        (p.usAqi !== null && Number.isFinite(p.usAqi) && p.usAqi >= 101) ||
        (p.pm2_5 !== null && Number.isFinite(p.pm2_5) && p.pm2_5 >= 35.5),
    )
    .map((p) => p.time)

  return {
    cleanestWindow,
    peakPollutionHour: {
      time: peak.time,
      usAqi: Math.round(peak.usAqi),
    },
    trendDirection,
    pm25TrendDirection,
    next6hMaxAqi,
    next24hMaxAqi,
    next6hMaxPm25,
    upcomingSpikes,
    deteriorationWindow,
    betterOutdoorWindows,
    shouldMoveIndoorsHours,
    availableHoursCount: validPoints.length,
    totalHoursCount: slice.length,
  }
}
