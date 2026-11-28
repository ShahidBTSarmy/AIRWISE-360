import { useQuery } from '@tanstack/react-query'
import { fetchAirQualitySnapshot } from '../services/openMeteoAirQuality'
import type { LocationSelection } from '../types/location'

export function useAirQuality(location: LocationSelection) {
  return useQuery({
    queryKey: [
      'air-quality',
      location.latitude.toFixed(4),
      location.longitude.toFixed(4),
    ],
    queryFn: ({ signal }) => fetchAirQualitySnapshot(location, { signal }),
    staleTime: 1000 * 60 * 10,
    refetchOnWindowFocus: false,
    retry: 1,
  })
}
