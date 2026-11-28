import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ForecastTimelinePanel } from '../features/forecast-timeline/ForecastTimelinePanel'
import { LocationSearchPanel } from '../features/location-search/LocationSearchPanel'
import { FEATURED_CITIES } from '../services/openMeteoGeocoding'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('LocationSearchPanel keyboard accessibility & ForecastTimelinePanel table', () => {
  it('supports keyboard ArrowDown/Enter selection, Escape closing, and outside click dismissal', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              id: 1850147,
              name: 'Tokyo',
              latitude: 35.6895,
              longitude: 139.6917,
              country: 'Japan',
              country_code: 'JP',
              admin1: 'Tokyo',
              timezone: 'Asia/Tokyo',
            },
            {
              id: 1850148,
              name: 'Toyama',
              latitude: 36.6953,
              longitude: 137.2113,
              country: 'Japan',
              country_code: 'JP',
              admin1: 'Toyama',
              timezone: 'Asia/Tokyo',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <LocationSearchPanel
          selectedLocation={FEATURED_CITIES[0]}
          onSelectLocation={onSelect}
        />
      </QueryClientProvider>,
    )

    const combobox = screen.getByRole('combobox', { name: /Search city name/i })
    await user.type(combobox, 'To')

    await waitFor(() => {
      expect(screen.getByText('Toyama')).toBeInTheDocument()
    })

    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Toyama',
        latitude: 36.6953,
      }),
    )

    // Re-open and dismiss with Escape
    await user.type(combobox, 'To')
    await waitFor(() => {
      expect(screen.getByText('Tokyo')).toBeInTheDocument()
    })
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    // Re-open via focus and dismiss on outside pointerdown
    await user.click(combobox)
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.pointer({ target: document.body, keys: '[MouseLeft]' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('toggles an accessible hourly data table inside ForecastTimelinePanel', async () => {
    const user = userEvent.setup()

    render(
      <ForecastTimelinePanel
        timezoneAbbreviation="IST"
        hourly={[
          {
            time: '2026-11-27T09:00',
            usAqi: 46,
            pm2_5: 11.2,
            pm10: 24.0,
            nitrogen_dioxide: 21.5,
            ozone: 38.0,
            sulphur_dioxide: null,
            carbon_monoxide: null,
          },
        ]}
      />,
    )

    const toggleBtn = screen.getByRole('button', {
      name: /Show Table/i,
    })
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false')

    await user.click(toggleBtn)
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('table', { name: /24-hour modeled air quality table/i }),
    ).toBeInTheDocument()
    expect(screen.getByText('11.2')).toBeInTheDocument()
  }, 15_000)
})
