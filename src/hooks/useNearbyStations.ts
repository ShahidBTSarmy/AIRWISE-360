import { useQuery } from '@tanstack/react-query'
import { fetchNearbyStations } from '../services/stationApi'
import type { LocationSelection } from '../types/location'

export function useNearbyStations(location: LocationSelection) {
  return useQuery({
    queryKey: [
      'nearby-ground-stations',
      location.latitude.toFixed(4),
      location.longitude.toFixed(4),
    ],
    queryFn: ({ signal }) =>
      fetchNearbyStations(location.latitude, location.longitude, { signal }),
    staleTime: 1000 * 60 * 15,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
