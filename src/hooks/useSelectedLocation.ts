import { useCallback, useState } from 'react'
import { FEATURED_CITIES } from '../services/openMeteoGeocoding'
import type { LocationSelection } from '../types/location'

const STORAGE_KEY = 'airwise360.selectedLocation'

function readStoredLocation(): LocationSelection {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (!raw) {
      return FEATURED_CITIES[0]
    }
    const parsed = JSON.parse(raw) as Partial<LocationSelection>
    if (
      typeof parsed.id === 'string' &&
      typeof parsed.name === 'string' &&
      typeof parsed.latitude === 'number' &&
      typeof parsed.longitude === 'number'
    ) {
      return {
        id: parsed.id,
        name: parsed.name,
        subtitle: parsed.subtitle ?? '',
        latitude: parsed.latitude,
        longitude: parsed.longitude,
        timezone: parsed.timezone,
        countryCode: parsed.countryCode,
        isPreset: parsed.isPreset,
      }
    }
  } catch {
    // Ignore storage read failures in restricted environments
  }
  return FEATURED_CITIES[0]
}

export function useSelectedLocation() {
  const [location, setLocationState] = useState<LocationSelection>(() =>
    readStoredLocation(),
  )

  const setLocation = useCallback((next: LocationSelection) => {
    setLocationState(next)
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage write errors
    }
  }, [])

  return { location, setLocation }
}
