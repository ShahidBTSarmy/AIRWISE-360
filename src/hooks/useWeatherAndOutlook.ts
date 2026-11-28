import { useQuery } from '@tanstack/react-query'
import {
  type CityComparisonItem,
  type DailyOutlookBar,
  fetchCityComparisonSnapshots,
  fetchFiveDayOutlook,
  fetchWeatherSnapshot,
  type WeatherSnapshot,
} from '../services/openMeteoWeather'
import type { LocationSelection } from '../types/location'

export type { CityComparisonItem, DailyOutlookBar, WeatherSnapshot }

export function useWeather(location: LocationSelection) {
  return useQuery({
    queryKey: [
      'weather-current',
      location.latitude.toFixed(4),
      location.longitude.toFixed(4),
    ],
    queryFn: ({ signal }) => fetchWeatherSnapshot(location, { signal }),
    staleTime: 1000 * 60 * 10,
    refetchOnWindowFocus: false,
    retry: 1,
  })
}

export function useFiveDayOutlook(location: LocationSelection) {
  return useQuery({
    queryKey: [
      'air-quality-5day',
      location.latitude.toFixed(4),
      location.longitude.toFixed(4),
    ],
    queryFn: ({ signal }) => fetchFiveDayOutlook(location, { signal }),
    staleTime: 1000 * 60 * 15,
    refetchOnWindowFocus: false,
    retry: 1,
  })
}

export function useCityComparisons() {
  return useQuery({
    queryKey: ['air-quality-city-comparisons'],
    queryFn: ({ signal }) => fetchCityComparisonSnapshots({ signal }),
    staleTime: 1000 * 60 * 10,
    refetchOnWindowFocus: false,
    retry: 1,
  })
}
