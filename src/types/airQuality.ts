import type { LocationSelection } from './location'
import type { DataProvenance } from './provenance'

export type PollutantKey =
  | 'pm2_5'
  | 'pm10'
  | 'nitrogen_dioxide'
  | 'ozone'
  | 'sulphur_dioxide'
  | 'carbon_monoxide'

export type UsAqiCategoryId =
  | 'good'
  | 'moderate'
  | 'sensitive'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous'
  | 'unavailable'

export interface UsAqiInterpretation {
  aqi: number | null
  categoryId: UsAqiCategoryId
  label: string
  shortLabel: string
  healthImplication: string
  source: 'reported' | 'derived_from_pollutants' | 'unavailable'
}

export interface PollutantReading {
  key: PollutantKey
  label: string
  shortLabel: string
  chemicalFormula: string
  value: number | null
  unit: string
  subIndexUsAqi: number | null
  categoryId: UsAqiCategoryId
  description: string
}

export interface HourlyAirQualityPoint {
  time: string
  usAqi: number | null
  pm2_5: number | null
  pm10: number | null
  nitrogen_dioxide: number | null
  ozone: number | null
  sulphur_dioxide: number | null
  carbon_monoxide: number | null
}

export interface AirQualitySnapshot {
  location: LocationSelection
  current: {
    time: string | null
    reportedUsAqi: number | null
    interpretation: UsAqiInterpretation
    pollutants: PollutantReading[]
    dominantPollutant: PollutantReading | null
  }
  hourly: HourlyAirQualityPoint[]
  provenance: DataProvenance
}

export interface ForecastSpikeWindow {
  startTime: string
  endTime: string
  peakTime: string
  peakAqi: number | null
  peakPm25: number | null
  peakPm25Time: string | null
  deltaFromBaseline: number | null
  reason: 'threshold_exceedance' | 'rapid_climb' | 'pm25_spike'
}

export interface BetterOutdoorWindow {
  startTime: string
  endTime: string
  averageAqi: number
  maxAqi: number
  minAqi: number
}

export interface OutdoorWindowSummary {
  cleanestWindow: {
    startTime: string
    endTime: string
    averageAqi: number
    minAqi: number
  } | null
  peakPollutionHour: {
    time: string
    usAqi: number
  } | null
  trendDirection: 'improving' | 'worsening' | 'steady' | 'insufficient_data'
  pm25TrendDirection: 'improving' | 'worsening' | 'steady' | 'insufficient_data'
  next6hMaxAqi: number | null
  next24hMaxAqi: number | null
  next6hMaxPm25: number | null
  upcomingSpikes: ForecastSpikeWindow[]
  deteriorationWindow: {
    startTime: string
    endTime: string
    deltaAqi: number
    peakAqi: number
  } | null
  betterOutdoorWindows: BetterOutdoorWindow[]
  shouldMoveIndoorsHours: string[]
  availableHoursCount: number
  totalHoursCount: number
}
