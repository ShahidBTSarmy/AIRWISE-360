import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { buildPollutantReadings, findDominantPollutant, interpretUsAqi } from '../engine/aqi'
import { AirQualityOverview } from '../features/air-quality-overview/AirQualityOverview'
import { FamilyProtectionPanel } from '../features/family-protection/FamilyProtectionPanel'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { HouseholdProfileId } from '../types/safety'

function buildSnapshot(overrides?: { isStale?: boolean }): AirQualitySnapshot {
  const pollutants = buildPollutantReadings({
    pm2_5: 22.0,
    pm10: 44.0,
    nitrogen_dioxide: 46.0,
    ozone: 60.0,
    sulphur_dioxide: null,
    carbon_monoxide: 310,
  })
  return {
    location: {
      id: 'preset-bengaluru',
      name: 'Bengaluru',
      subtitle: 'Karnataka, India',
      latitude: 12.9719,
      longitude: 77.5937,
    },
    current: {
      time: '2026-11-27T18:00',
      reportedUsAqi: 76,
      interpretation: interpretUsAqi(76),
      pollutants,
      dominantPollutant: findDominantPollutant(pollutants),
    },
    hourly: [],
    provenance: {
      provider: 'Open-Meteo Air Quality API (CAMS Atmospheric Composition Model)',
      sourceType: 'atmospheric_model_forecast',
      modelResolutionNote:
        'Gridded atmospheric model forecast (~11–40 km resolution). Values represent modeled regional air quality rather than a direct local ground monitoring station.',
      observationTimestamp: '2026-11-27T18:00',
      fetchedAt: '2026-11-27T12:35:00.000Z',
      timezone: 'Asia/Kolkata',
      timezoneAbbreviation: 'IST',
      gridLatitude: 12.975,
      gridLongitude: 77.6,
      elevationMeters: 912,
      isStale: overrides?.isStale ?? false,
      staleAgeMinutes: overrides?.isStale ? 140 : 5,
    },
  }
}

function Harness({ isStale = false }: { isStale?: boolean }) {
  const [profileId, setProfileId] = useState<HouseholdProfileId>('general')
  const snapshot = buildSnapshot({ isStale })
  return (
    <>
      <AirQualityOverview
        snapshot={snapshot}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />
      <FamilyProtectionPanel
        snapshot={snapshot}
        profileId={profileId}
        onSelectProfile={setProfileId}
      />
    </>
  )
}

describe('AirQualityOverview & FamilyProtectionPanel integration', () => {
  it('renders honest model provenance, unavailable pollutants, and reactive profile safety rules', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    // Model provenance is behind collapsible drawer; click to expand
    await user.click(screen.getByRole('button', { name: /Model Provenance/i }))
    expect(
      screen.getByText(/Atmospheric Model \(Not Ground Station\)/i),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/US AQI 76, Moderate/i)).toBeInTheDocument()
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThanOrEqual(1)

    // Member details are behind progressive disclosure; click to expand
    const memberDetailsBtn = screen.getByRole('button', { name: /Member Details/i })
    await user.click(memberDetailsBtn)

    // Rules are visible in the member details area
    expect(
      screen.getAllByText(/AQI-BAND-MODERATE/i).length,
    ).toBeGreaterThanOrEqual(1)

    await user.click(
      screen.getByRole('tab', { name: /Respiratory-Sensitive/i }),
    )
    expect(
      screen.getAllByText(/AQI-BAND-MOD-SENSITIVE/i).length,
    ).toBeGreaterThanOrEqual(1)
    expect(
      screen.getAllByText(/POLLUTANT-NO2-TRAFFIC/i).length,
    ).toBeGreaterThanOrEqual(1)
  })

  it('displays stale observation warning when provenance marks data stale', () => {
    render(<Harness isStale />)
    expect(
      screen.getByText(/Stale Model Observation Detected/i),
    ).toBeInTheDocument()
  })

  it('supports multi-member household selection, risk timeline, daily action plan, and indoor intelligence', async () => {
    const user = userEvent.setup()

    function MultiMemberHarness() {
      const [selected, setSelected] = useState<HouseholdProfileId[]>([
        'general',
        'respiratory',
      ])
      const snapshot = buildSnapshot()
      const toggle = (id: HouseholdProfileId) => {
        setSelected((prev) =>
          prev.includes(id)
            ? prev.length > 1
              ? prev.filter((item) => item !== id)
              : prev
            : [...prev, id],
        )
      }
      return (
        <FamilyProtectionPanel
          snapshot={snapshot}
          selectedProfileIds={selected}
          onToggleProfile={toggle}
        />
      )
    }

    render(<MultiMemberHarness />)

    expect(screen.getByText(/2 Members/i)).toBeInTheDocument()
    expect(screen.getByText(/Today's Priority Actions/i)).toBeInTheDocument()
    expect(screen.getByText(/Indoor Air Intelligence/i)).toBeInTheDocument()
    expect(screen.getByText(/Member Details & Rule Provenance \(2\)/i)).toBeInTheDocument()

    const workerBtn = screen.getByRole('button', { name: /Outdoor Worker/i })
    expect(workerBtn).toHaveAttribute('aria-pressed', 'false')
    await user.click(workerBtn)
    expect(workerBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/3 Members/i)).toBeInTheDocument()
    expect(screen.getByText(/Member Details & Rule Provenance \(3\)/i)).toBeInTheDocument()
  })

  it('styles severity badges by protection severity rather than Good AQI color during forecast spikes', async () => {
    const user = userEvent.setup()
    const goodNowPollutants = buildPollutantReadings({
      pm2_5: 8.5,
      nitrogen_dioxide: 15.0,
      ozone: 42.0,
    })
    const spikeSnapshot: AirQualitySnapshot = {
      location: {
        id: 'preset-bengaluru',
        name: 'Bengaluru',
        subtitle: 'Karnataka, India',
        latitude: 12.9719,
        longitude: 77.5937,
      },
      current: {
        time: '2026-11-27T08:00',
        reportedUsAqi: 42,
        interpretation: interpretUsAqi(42),
        pollutants: goodNowPollutants,
        dominantPollutant: findDominantPollutant(goodNowPollutants),
      },
      hourly: [
        {
          time: '2026-11-27T08:00',
          usAqi: 42,
          pm2_5: 8.5,
          pm10: null,
          nitrogen_dioxide: null,
          ozone: null,
          sulphur_dioxide: null,
          carbon_monoxide: null,
        },
        {
          time: '2026-11-27T11:00',
          usAqi: 138,
          pm2_5: 49.0,
          pm10: null,
          nitrogen_dioxide: null,
          ozone: null,
          sulphur_dioxide: null,
          carbon_monoxide: null,
        },
      ],
      provenance: buildSnapshot().provenance,
    }

    render(
      <FamilyProtectionPanel
        snapshot={spikeSnapshot}
        selectedProfileIds={['children']}
        onToggleProfile={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: /Member Details/i }))
    await user.click(screen.getByRole('button', { name: /Indoor Air Intelligence/i }))

    const badges = screen.getAllByText(/Elevated Precaution/i)
    expect(badges.length).toBeGreaterThanOrEqual(2)
    for (const badge of badges) {
      expect(badge).toHaveClass('badge--severity-warning')
      expect(badge).not.toHaveClass('badge--aqi-good')
    }

    expect(screen.getByText(/Avoid Indoor Combustion/i)).toBeInTheDocument()
  })
})
