export interface GroundStationMeasurement {
  parameter: string
  displayName: string
  value: number
  unit: string
  measuredAtUtc: string | null
  measuredAtLocal: string | null
}

export interface GroundMonitoringStation {
  id: number
  name: string
  locality: string | null
  countryName: string | null
  providerName: string | null
  ownerName: string | null
  distanceKm: number
  measurements: GroundStationMeasurement[]
}

export type GroundStationResponseStatus =
  | 'available'
  | 'no_nearby_stations'
  | 'unconfigured'
  | 'upstream_error'

export interface NearbyStationsResponse {
  status: GroundStationResponseStatus
  provider: string
  radiusKm: number
  message: string
  stations: GroundMonitoringStation[]
  fetchedAt: string
}
