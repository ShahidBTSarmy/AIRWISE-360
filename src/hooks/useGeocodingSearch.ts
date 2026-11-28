import { useQuery } from '@tanstack/react-query'
import { searchCities } from '../services/openMeteoGeocoding'
import { useDebounce } from './useDebounce'

export function useGeocodingSearch(query: string) {
  const debouncedQuery = useDebounce(query.trim(), 280)

  return useQuery({
    queryKey: ['geocoding-search', debouncedQuery],
    queryFn: ({ signal }) => searchCities(debouncedQuery, { signal }),
    enabled: debouncedQuery.length >= 2,
    staleTime: 1000 * 60 * 30,
    retry: 1,
  })
}
