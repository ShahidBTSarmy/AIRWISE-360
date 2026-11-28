import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildPollutantReadings, findDominantPollutant, interpretUsAqi } from '../engine/aqi'
import { evaluateHouseholdIntelligence } from '../engine/safetyRules'
import { AirwiseAdvisor } from '../features/ai-advisor/AirwiseAdvisor'
import { buildMinimizedEnvironmentalContext } from '../services/assistantContextBuilder'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { AssistantResponsePayload } from '../types/assistant'

function makeSnapshot(): AirQualitySnapshot {
  const pollutants = buildPollutantReadings({
    pm2_5: 19.5,
    pm10: 42.0,
    nitrogen_dioxide: 36.0,
    ozone: 58.0,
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
      reportedUsAqi: 68,
      interpretation: interpretUsAqi(68),
      pollutants,
      dominantPollutant: findDominantPollutant(pollutants),
    },
    hourly: [
      {
        time: '2026-11-27T18:00',
        usAqi: 68,
        pm2_5: 19.5,
        pm10: 42.0,
        nitrogen_dioxide: 36.0,
        ozone: 58.0,
        sulphur_dioxide: null,
        carbon_monoxide: null,
      },
    ],
    provenance: {
      provider: 'Open-Meteo Air Quality API (CAMS Atmospheric Composition Model)',
      sourceType: 'atmospheric_model_forecast',
      modelResolutionNote: 'Gridded atmospheric forecast.',
      observationTimestamp: '2026-11-27T18:00',
      fetchedAt: '2026-11-27T12:35:00.000Z',
      timezone: 'Asia/Kolkata',
      timezoneAbbreviation: 'IST',
      gridLatitude: 12.975,
      gridLongitude: 77.6,
      elevationMeters: 912,
      isStale: false,
      staleAgeMinutes: 5,
    },
  }
}

function renderAdvisor(snapshot: AirQualitySnapshot) {
  const report = evaluateHouseholdIntelligence({
    selectedProfileIds: ['children', 'general'],
    interpretation: snapshot.current.interpretation,
    pollutants: snapshot.current.pollutants,
    hourly: snapshot.hourly,
    isStale: snapshot.provenance.isStale,
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <AirwiseAdvisor snapshot={snapshot} householdReport={report} />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AirwiseAdvisor Frontend Integration', () => {
  it('minimizes context without leaking exact coordinates or personal identifiers', () => {
    const minimized = buildMinimizedEnvironmentalContext(makeSnapshot())
    const serialized = JSON.stringify(minimized)
    expect(serialized).not.toContain('12.9719')
    expect(serialized).not.toContain('77.5937')
    expect(minimized.locationName).toBe('Bengaluru')
  })

  it('renders briefing loading state, AI response, evidence references, empty chat state, and question flow', async () => {
    const user = userEvent.setup()
    const snapshot = makeSnapshot()
    const report = evaluateHouseholdIntelligence({
      selectedProfileIds: ['children', 'general'],
      interpretation: snapshot.current.interpretation,
      pollutants: snapshot.current.pollutants,
      hourly: snapshot.hourly,
      isStale: false,
    })

    const aiBriefing: AssistantResponsePayload = {
      headline: 'Moderate caution for children in Bengaluru today',
      answer: 'US AQI is 68 with PM2.5 at 19.5 ug/m3.',
      evidence: [
        {
          evidenceId: 'ev-current-aqi',
          ruleId: 'AQI-BAND-MOD-SENSITIVE',
          explanation: 'Moderate AQI 68 triggers early precaution for children.',
        },
      ],
      actionIds: [report.dailyActionPlan[0].id],
      limitations: ['Modeled CAMS forecast, not a local ground station.'],
      generatedAt: '2026-11-27T17:00:00.000Z',
      responseSource: 'ai',
      providerName: 'gemini:gemini-2.5-flash',
    }

    const aiAnswer: AssistantResponsePayload = {
      headline: 'Keep windows latched until air quality improves',
      answer: 'PM2.5 is 19.5 ug/m3 (>15 ug/m3 safeguard), so keep windows closed.',
      evidence: [
        {
          evidenceId: 'ev-indoor-indoor-ventilation',
          ruleId: 'INDOOR-VENT-VERIFY',
          explanation: 'Borderline PM2.5 prevents verified window opening.',
        },
      ],
      actionIds: [],
      limitations: ['Not a medical diagnosis.'],
      generatedAt: '2026-11-27T17:01:00.000Z',
      responseSource: 'ai',
      providerName: 'gemini:gemini-2.5-flash',
    }

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(aiBriefing), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(aiAnswer), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )

    renderAdvisor(snapshot)

    // Empty chat state with suggested questions
    expect(screen.getByText(/Try asking/i)).toBeInTheDocument()

    // Briefing renders with evidence & provider badge
    await waitFor(() => {
      expect(
        screen.getByText(/Moderate caution for children in Bengaluru today/i),
      ).toBeInTheDocument()
    })
    // Evidence is behind progressive disclosure; click to show
    const showEvidenceBtn = screen.getByRole('button', { name: /Show Evidence/i })
    await user.click(showEvidenceBtn)
    expect(screen.getByText('ev-current-aqi')).toBeInTheDocument()
    expect(screen.getByText('AQI-BAND-MOD-SENSITIVE')).toBeInTheDocument()

    // Submit a suggested question
    await user.click(
      screen.getByRole('button', { name: /When should I open the windows\?/i }),
    )

    await waitFor(() => {
      expect(
        screen.getByText(/Keep windows latched until air quality improves/i),
      ).toBeInTheDocument()
    })
    // Evidence in chat answers is also behind progressive disclosure
    const evidenceBtns = screen.getAllByRole('button', { name: /Evidence/i })
    const chatEvidenceBtn = evidenceBtns[evidenceBtns.length - 1]
    await user.click(chatEvidenceBtn)
    expect(screen.getByText('INDOOR-VENT-VERIFY')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('renders error state with working retry and clearly distinguishes deterministic fallback', async () => {
    const user = userEvent.setup()
    const snapshot = makeSnapshot()

    const fallbackPayload: AssistantResponsePayload = {
      headline:
        'AI unavailable — showing verified AIRWISE recommendations. (Bengaluru Daily Briefing)',
      answer: 'Verified AIRWISE rules active.',
      evidence: [
        {
          evidenceId: 'ev-current-aqi',
          ruleId: null,
          explanation: 'Current modeled US AQI is 68.',
        },
      ],
      actionIds: [],
      limitations: ['AI unavailable — showing verified AIRWISE recommendations.'],
      generatedAt: '2026-11-27T17:02:00.000Z',
      responseSource: 'deterministic_fallback',
      fallbackReason: 'No external AI provider credentials configured.',
      providerName: null,
    }

    vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(fallbackPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )

    renderAdvisor(snapshot)

    await waitFor(() => {
      expect(
        screen.getByText(/Unable to Load Daily Briefing/i),
      ).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /Retry Briefing/i }))

    await waitFor(() => {
      expect(
        screen.getByText(/Verified Fallback/i),
      ).toBeInTheDocument()
    })
    expect(
      screen.getAllByText(
        /AI unavailable — showing verified AIRWISE recommendations\./i,
      ).length,
    ).toBeGreaterThanOrEqual(1)
  })
})
