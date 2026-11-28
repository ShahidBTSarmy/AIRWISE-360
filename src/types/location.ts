export interface LocationCoordinates {
  latitude: number
  longitude: number
}

export interface GeocodingLocation extends LocationCoordinates {
  id: number
  name: string
  country: string
  countryCode: string
  admin1?: string
  admin2?: string
  timezone?: string
  elevation?: number
  population?: number
}

export interface LocationSelection extends LocationCoordinates {
  id: string
  name: string
  subtitle: string
  timezone?: string
  countryCode?: string
  isPreset?: boolean
}
