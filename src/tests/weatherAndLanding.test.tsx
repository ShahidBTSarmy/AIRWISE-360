import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from '../app/AppShell'
import { LandingHeroBanner } from '../features/dashboard/LandingHeroBanner'
import {
  fetchCityComparisonSnapshots,
  fetchFiveDayOutlook,
  fetchWeatherSnapshot,
} from '../services/openMeteoWeather'
import type { LocationSelection } from '../types/location'

const BENGALURU: LocationSelection = {
  id: 'preset-bengaluru',
  name: 'Bengaluru',
  subtitle: 'Karnataka, India',
  latitude: 12.9719,
  longitude: 77.5937,
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Weather, 5-day outlook, City Comparison & Landing Hero', () => {
  it('parses Open-Meteo weather snapshot cleanly', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          current: {
            time: '2026-11-29T12:00',
            temperature_2m: 26.4,
            relative_humidity_2m: 58,
            wind_speed_10m: 11.2,
            weather_code: 2,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    const weather = await fetchWeatherSnapshot(BENGALURU)
    expect(weather.temperatureC).toBe(26.4)
    expect(weather.humidityPct).toBe(58)
    expect(weather.windSpeedKmh).toBe(11.2)
    expect(weather.weatherLabel).toBe('Partly Cloudy')
  })

  it('aggregates 5-day AQI outlook bars per calendar day', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          hourly: {
            time: [
              '2026-11-29T00:00',
              '2026-11-29T12:00',
              '2026-11-30T00:00',
              '2026-11-30T12:00',
            ],
            us_aqi: [40, 80, 110, 150],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    const bars = await fetchFiveDayOutlook(BENGALURU)
    expect(bars).toHaveLength(2)
    expect(bars[0]).toMatchObject({
      dayLabel: 'Today',
      avgAqi: 60,
      maxAqi: 80,
      minAqi: 40,
    })
    expect(bars[1]).toMatchObject({
      maxAqi: 150,
      categoryId: 'sensitive',
    })
  })

  it('handles partial failures gracefully in city comparison snapshots', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline'))
    const items = await fetchCityComparisonSnapshots()
    expect(items.length).toBeGreaterThanOrEqual(3)
    expect(items[0].categoryId).toBe('unavailable')
    expect(items[0].aqi).toBeNull()
  })

  it('renders LandingHeroBanner with developer attribution, collapse/restore, and scroll callback', async () => {
    const user = userEvent.setup()
    const onScroll = vi.fn()

    render(
      <LandingHeroBanner
        locationName="Bengaluru"
        currentAqi={72}
        onScrollToMonitor={onScroll}
      />,
    )

    expect(screen.getByText(/Developed by Shahid Pasha/i)).toBeInTheDocument()
    expect(screen.getByText(/US AQI 72/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Explore Live Monitor/i }))
    expect(onScroll).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: /Minimize intro banner/i }))
    expect(screen.queryByRole('button', { name: /Explore Live Monitor/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Show Intro Banner/i }))
    expect(screen.getByRole('button', { name: /Explore Live Monitor/i })).toBeInTheDocument()
  })

  it('provides an accessible Skip to main content link in AppShell', () => {
    render(
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>,
    )
    const skip = screen.getByRole('link', { name: /Skip to main content/i })
    expect(skip).toHaveAttribute('href', '#main-content')
  })
})
