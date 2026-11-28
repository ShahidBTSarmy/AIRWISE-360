import type {
  PollutantKey,
  PollutantReading,
  UsAqiCategoryId,
  UsAqiInterpretation,
} from '../types/airQuality'

interface AqiBreakpoint {
  cLow: number
  cHigh: number
  iLow: number
  iHigh: number
}

const US_AQI_CATEGORIES: Array<{
  id: Exclude<UsAqiCategoryId, 'unavailable'>
  min: number
  max: number
  label: string
  shortLabel: string
  healthImplication: string
}> = [
  {
    id: 'good',
    min: 0,
    max: 50,
    label: 'Good',
    shortLabel: 'Good',
    healthImplication:
      'Air quality is satisfactory, and air pollution poses little or no risk.',
  },
  {
    id: 'moderate',
    min: 51,
    max: 100,
    label: 'Moderate',
    shortLabel: 'Moderate',
    healthImplication:
      'Air quality is acceptable. However, there may be a risk for some people, particularly those unusually sensitive to air pollution.',
  },
  {
    id: 'sensitive',
    min: 101,
    max: 150,
    label: 'Unhealthy for Sensitive Groups',
    shortLabel: 'Sensitive',
    healthImplication:
      'Members of sensitive groups (children, older adults, and people with respiratory or heart conditions) may experience health effects.',
  },
  {
    id: 'unhealthy',
    min: 151,
    max: 200,
    label: 'Unhealthy',
    shortLabel: 'Unhealthy',
    healthImplication:
      'Some members of the general public may experience health effects; members of sensitive groups may experience more serious health effects.',
  },
  {
    id: 'very_unhealthy',
    min: 201,
    max: 300,
    label: 'Very Unhealthy',
    shortLabel: 'Very Unhealthy',
    healthImplication:
      'Health alert: The risk of health effects is increased for everyone.',
  },
  {
    id: 'hazardous',
    min: 301,
    max: Number.POSITIVE_INFINITY,
    label: 'Hazardous',
    shortLabel: 'Hazardous',
    healthImplication:
      'Health warning of emergency conditions: everyone is more likely to be affected.',
  },
]

// US EPA 2024 revised PM2.5 AQI breakpoints (ug/m3, 24-hour equivalent)
const PM25_BREAKPOINTS: AqiBreakpoint[] = [
  { cLow: 0.0, cHigh: 9.0, iLow: 0, iHigh: 50 },
  { cLow: 9.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 125.4, iLow: 151, iHigh: 200 },
  { cLow: 125.5, cHigh: 225.4, iLow: 201, iHigh: 300 },
  { cLow: 225.5, cHigh: 325.4, iLow: 301, iHigh: 500 },
]

// US EPA PM10 AQI breakpoints (ug/m3)
const PM10_BREAKPOINTS: AqiBreakpoint[] = [
  { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
  { cLow: 55, cHigh: 154, iLow: 51, iHigh: 100 },
  { cLow: 155, cHigh: 254, iLow: 101, iHigh: 150 },
  { cLow: 255, cHigh: 354, iLow: 151, iHigh: 200 },
  { cLow: 355, cHigh: 424, iLow: 201, iHigh: 300 },
  { cLow: 425, cHigh: 604, iLow: 301, iHigh: 500 },
]

// US EPA O3 8-hour breakpoints in ppb (converted from ug/m3 using MW 48.00 at 25C, 1 atm)
const O3_PPB_BREAKPOINTS: AqiBreakpoint[] = [
  { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
  { cLow: 55, cHigh: 70, iLow: 51, iHigh: 100 },
  { cLow: 71, cHigh: 85, iLow: 101, iHigh: 150 },
  { cLow: 86, cHigh: 105, iLow: 151, iHigh: 200 },
  { cLow: 106, cHigh: 200, iLow: 201, iHigh: 300 },
]

// US EPA NO2 1-hour breakpoints in ppb (converted from ug/m3 using MW 46.01 at 25C, 1 atm)
const NO2_PPB_BREAKPOINTS: AqiBreakpoint[] = [
  { cLow: 0, cHigh: 53, iLow: 0, iHigh: 50 },
  { cLow: 54, cHigh: 100, iLow: 51, iHigh: 100 },
  { cLow: 101, cHigh: 360, iLow: 101, iHigh: 150 },
  { cLow: 361, cHigh: 649, iLow: 151, iHigh: 200 },
  { cLow: 650, cHigh: 1249, iLow: 201, iHigh: 300 },
  { cLow: 1250, cHigh: 2049, iLow: 301, iHigh: 500 },
]

// US EPA SO2 1-hour breakpoints in ppb (converted from ug/m3 using MW 64.07 at 25C, 1 atm)
const SO2_PPB_BREAKPOINTS: AqiBreakpoint[] = [
  { cLow: 0, cHigh: 35, iLow: 0, iHigh: 50 },
  { cLow: 36, cHigh: 75, iLow: 51, iHigh: 100 },
  { cLow: 76, cHigh: 185, iLow: 101, iHigh: 150 },
  { cLow: 186, cHigh: 304, iLow: 151, iHigh: 200 },
]

// US EPA CO 8-hour breakpoints in ppm (converted from ug/m3 using MW 28.01 at 25C, 1 atm)
const CO_PPM_BREAKPOINTS: AqiBreakpoint[] = [
  { cLow: 0.0, cHigh: 4.4, iLow: 0, iHigh: 50 },
  { cLow: 4.5, cHigh: 9.4, iLow: 51, iHigh: 100 },
  { cLow: 9.5, cHigh: 12.4, iLow: 101, iHigh: 150 },
  { cLow: 12.5, cHigh: 15.4, iLow: 151, iHigh: 200 },
  { cLow: 15.5, cHigh: 30.4, iLow: 201, iHigh: 300 },
  { cLow: 30.5, cHigh: 50.4, iLow: 301, iHigh: 500 },
]

function interpolateBreakpoints(
  concentration: number,
  breakpoints: AqiBreakpoint[],
): number {
  const safeValue = Math.max(0, concentration)
  for (const bp of breakpoints) {
    if (safeValue >= bp.cLow && safeValue <= bp.cHigh) {
      const ratio = (bp.iHigh - bp.iLow) / (bp.cHigh - bp.cLow)
      return Math.round(ratio * (safeValue - bp.cLow) + bp.iLow)
    }
  }

  const highest = breakpoints[breakpoints.length - 1]
  if (safeValue > highest.cHigh) {
    return 500
  }
  return 0
}

function ugM3ToPpb(valueUgM3: number, molecularWeight: number): number {
  return (valueUgM3 * 24.45) / molecularWeight
}

export function calculatePollutantSubIndex(
  key: PollutantKey,
  valueUgM3: number | null,
): number | null {
  if (valueUgM3 === null || !Number.isFinite(valueUgM3) || valueUgM3 < 0) {
    return null
  }

  switch (key) {
    case 'pm2_5': {
      const truncated = Math.floor(valueUgM3 * 10) / 10
      return interpolateBreakpoints(truncated, PM25_BREAKPOINTS)
    }
    case 'pm10': {
      const truncated = Math.floor(valueUgM3)
      return interpolateBreakpoints(truncated, PM10_BREAKPOINTS)
    }
    case 'ozone': {
      const ppb = Math.floor(ugM3ToPpb(valueUgM3, 48.0))
      return interpolateBreakpoints(ppb, O3_PPB_BREAKPOINTS)
    }
    case 'nitrogen_dioxide': {
      const ppb = Math.floor(ugM3ToPpb(valueUgM3, 46.01))
      return interpolateBreakpoints(ppb, NO2_PPB_BREAKPOINTS)
    }
    case 'sulphur_dioxide': {
      const ppb = Math.floor(ugM3ToPpb(valueUgM3, 64.07))
      return interpolateBreakpoints(ppb, SO2_PPB_BREAKPOINTS)
    }
    case 'carbon_monoxide': {
      const ppm = Math.floor((ugM3ToPpb(valueUgM3, 28.01) / 1000) * 10) / 10
      return interpolateBreakpoints(ppm, CO_PPM_BREAKPOINTS)
    }
  }
}

export function classifyUsAqi(aqi: number | null): UsAqiCategoryId {
  if (aqi === null || !Number.isFinite(aqi) || aqi < 0) {
    return 'unavailable'
  }
  const rounded = Math.round(aqi)
  const matched = US_AQI_CATEGORIES.find(
    (cat) => rounded >= cat.min && rounded <= cat.max,
  )
  return matched ? matched.id : 'hazardous'
}

export function interpretUsAqi(
  reportedAqi: number | null,
  pollutantSubIndices: Array<number | null> = [],
): UsAqiInterpretation {
  const validReported =
    reportedAqi !== null && Number.isFinite(reportedAqi) && reportedAqi >= 0
      ? Math.round(reportedAqi)
      : null

  const validSubIndices = pollutantSubIndices.filter(
    (v): v is number => v !== null && Number.isFinite(v) && v >= 0,
  )

  let effectiveAqi: number | null = validReported
  let source: UsAqiInterpretation['source'] = 'reported'

  if (effectiveAqi === null && validSubIndices.length > 0) {
    effectiveAqi = Math.max(...validSubIndices)
    source = 'derived_from_pollutants'
  } else if (effectiveAqi === null) {
    source = 'unavailable'
  }

  const categoryId = classifyUsAqi(effectiveAqi)
  if (categoryId === 'unavailable') {
    return {
      aqi: null,
      categoryId: 'unavailable',
      label: 'Data Unavailable',
      shortLabel: 'Unavailable',
      healthImplication:
        'Air quality readings are currently missing for this location or timestamp.',
      source: 'unavailable',
    }
  }

  const meta = US_AQI_CATEGORIES.find((cat) => cat.id === categoryId)!
  return {
    aqi: effectiveAqi,
    categoryId: meta.id,
    label: meta.label,
    shortLabel: meta.shortLabel,
    healthImplication: meta.healthImplication,
    source,
  }
}

interface PollutantCatalogEntry {
  key: PollutantKey
  label: string
  shortLabel: string
  chemicalFormula: string
  defaultUnit: string
  description: string
}

const POLLUTANT_CATALOG: PollutantCatalogEntry[] = [
  {
    key: 'pm2_5',
    label: 'Fine Particulate Matter',
    shortLabel: 'PM2.5',
    chemicalFormula: 'PM₂.₅',
    defaultUnit: 'µg/m³',
    description:
      'Inhalable particles ≤2.5 µm that penetrate deep into alveoli and bloodstream.',
  },
  {
    key: 'pm10',
    label: 'Coarse Particulate Matter',
    shortLabel: 'PM10',
    chemicalFormula: 'PM₁₀',
    defaultUnit: 'µg/m³',
    description:
      'Inhalable dust, pollen, and road particles ≤10 µm affecting upper airways.',
  },
  {
    key: 'ozone',
    label: 'Ground-Level Ozone',
    shortLabel: 'Ozone',
    chemicalFormula: 'O₃',
    defaultUnit: 'µg/m³',
    description:
      'Photochemical oxidant formed in sunlight that irritates lung tissue.',
  },
  {
    key: 'nitrogen_dioxide',
    label: 'Nitrogen Dioxide',
    shortLabel: 'NO2',
    chemicalFormula: 'NO₂',
    defaultUnit: 'µg/m³',
    description:
      'Traffic and combustion gas associated with airway inflammation and asthma triggers.',
  },
  {
    key: 'sulphur_dioxide',
    label: 'Sulfur Dioxide',
    shortLabel: 'SO2',
    chemicalFormula: 'SO₂',
    defaultUnit: 'µg/m³',
    description:
      'Industrial and fossil-fuel emission gas that can rapidly constrict airways.',
  },
  {
    key: 'carbon_monoxide',
    label: 'Carbon Monoxide',
    shortLabel: 'CO',
    chemicalFormula: 'CO',
    defaultUnit: 'µg/m³',
    description:
      'Colorless combustion gas that reduces oxygen delivery in the bloodstream.',
  },
]

export function buildPollutantReadings(
  values: Partial<Record<PollutantKey, number | null>>,
  units?: Partial<Record<PollutantKey, string>>,
): PollutantReading[] {
  return POLLUTANT_CATALOG.map((entry) => {
    const raw = values[entry.key]
    const safeValue =
      raw !== undefined && raw !== null && Number.isFinite(raw) ? raw : null
    const subIndexUsAqi = calculatePollutantSubIndex(entry.key, safeValue)
    return {
      key: entry.key,
      label: entry.label,
      shortLabel: entry.shortLabel,
      chemicalFormula: entry.chemicalFormula,
      value: safeValue,
      unit: units?.[entry.key] ?? entry.defaultUnit,
      subIndexUsAqi,
      categoryId: classifyUsAqi(subIndexUsAqi),
      description: entry.description,
    }
  })
}

export function findDominantPollutant(
  pollutants: PollutantReading[],
): PollutantReading | null {
  const candidates = pollutants.filter(
    (p): p is PollutantReading & { subIndexUsAqi: number } =>
      p.subIndexUsAqi !== null,
  )
  if (candidates.length === 0) {
    return null
  }
  return candidates.reduce((best, current) =>
    current.subIndexUsAqi > best.subIndexUsAqi ? current : best,
  )
}
