export type DataSourceType = 'atmospheric_model_forecast' | 'monitoring_station'

export interface DataProvenance {
  provider: string
  sourceType: DataSourceType
  modelResolutionNote: string
  observationTimestamp: string | null
  fetchedAt: string
  timezone: string
  timezoneAbbreviation: string
  gridLatitude: number
  gridLongitude: number
  elevationMeters: number | null
  isStale: boolean
  staleAgeMinutes: number | null
}
