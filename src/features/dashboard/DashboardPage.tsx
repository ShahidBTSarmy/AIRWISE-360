import { useMemo, useRef } from 'react'
import { Card } from '../../components/Card'
import { StatusBanner } from '../../components/StatusBanner'
import { evaluateHouseholdIntelligence } from '../../engine/safetyRules'
import { useAirQuality } from '../../hooks/useAirQuality'
import { useHouseholdMembers } from '../../hooks/useFamilyProfile'
import { useNearbyStations } from '../../hooks/useNearbyStations'
import { useSelectedLocation } from '../../hooks/useSelectedLocation'
import {
  useCityComparisons,
  useFiveDayOutlook,
  useWeather,
} from '../../hooks/useWeatherAndOutlook'
import { AirwiseAdvisor } from '../ai-advisor/AirwiseAdvisor'
import { AirQualityOverview } from '../air-quality-overview/AirQualityOverview'
import { CityCompareAndFacts } from '../air-quality-overview/CityCompareAndFacts'
import { GroundStationComparison } from '../air-quality-overview/GroundStationComparison'
import { FamilyProtectionPanel } from '../family-protection/FamilyProtectionPanel'
import { ForecastTimelinePanel } from '../forecast-timeline/ForecastTimelinePanel'
import { LocationSearchPanel } from '../location-search/LocationSearchPanel'
import { LandingHeroBanner } from './LandingHeroBanner'

function buildHouseholdReport(
  snapshot: NonNullable<ReturnType<typeof useAirQuality>['data']> | undefined,
  selectedProfileIds: ReturnType<typeof useHouseholdMembers>['selectedProfileIds'],
) {
  if (!snapshot) {
    return null
  }
  return evaluateHouseholdIntelligence({
    selectedProfileIds,
    interpretation: snapshot.current.interpretation,
    pollutants: snapshot.current.pollutants,
    hourly: snapshot.hourly,
    isStale: snapshot.provenance.isStale,
  })
}

export function DashboardPage() {
  const { location, setLocation } = useSelectedLocation()
  const { selectedProfileIds, toggleProfile } = useHouseholdMembers()
  const {
    data: snapshot,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useAirQuality(location)
  const weatherQuery = useWeather(location)
  const fiveDayQuery = useFiveDayOutlook(location)
  const cityComparisonsQuery = useCityComparisons()
  const stationsQuery = useNearbyStations(location)

  const monitorRef = useRef<HTMLDivElement>(null)

  const householdReport = useMemo(
    () => buildHouseholdReport(snapshot, selectedProfileIds),
    [selectedProfileIds, snapshot],
  )

  const handleScrollToMonitor = () => {
    monitorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="dashboard-bento-flow">
      <LandingHeroBanner
        locationName={location.name}
        currentAqi={snapshot?.current.interpretation.aqi ?? null}
        onScrollToMonitor={handleScrollToMonitor}
      />

      <div ref={monitorRef} style={{ scrollMarginTop: '76px' }}>
        <LocationSearchPanel
          selectedLocation={location}
          onSelectLocation={setLocation}
        />
      </div>

      {isLoading ? (
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="skeleton" style={{ height: 28, width: '42%' }} />
            <div className="skeleton" style={{ height: 180, width: '100%' }} />
            <div className="skeleton" style={{ height: 84, width: '100%' }} />
          </div>
        </Card>
      ) : isError ? (
        <StatusBanner
          tone="error"
          title="Unable to Load Environmental Data"
          message={
            error instanceof Error
              ? error.message
              : 'An unexpected error occurred while fetching air quality data.'
          }
          action={
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => void refetch()}
            >
              Retry Fetch
            </button>
          }
        />
      ) : snapshot && householdReport ? (
        <>
          <AirQualityOverview
            snapshot={snapshot}
            weather={weatherQuery.data}
            isRefreshing={isFetching}
            onRefresh={() => void refetch()}
          />

          <FamilyProtectionPanel
            snapshot={snapshot}
            selectedProfileIds={selectedProfileIds}
            onToggleProfile={toggleProfile}
            report={householdReport}
          />

          <ForecastTimelinePanel
            hourly={snapshot.hourly}
            timezoneAbbreviation={snapshot.provenance.timezoneAbbreviation}
            baselineAqi={snapshot.current.interpretation.aqi}
            fiveDayOutlook={fiveDayQuery.data}
          />

          <CityCompareAndFacts
            selectedLocation={location}
            currentAqi={snapshot.current.interpretation.aqi}
            currentCategoryId={snapshot.current.interpretation.categoryId}
            cityComparisons={cityComparisonsQuery.data ?? []}
            isLoadingComparisons={cityComparisonsQuery.isLoading}
            onSelectCity={setLocation}
          />

          <AirwiseAdvisor
            snapshot={snapshot}
            householdReport={householdReport}
          />

          <GroundStationComparison
            data={stationsQuery.data}
            isLoading={stationsQuery.isLoading}
            isError={stationsQuery.isError}
          />
        </>
      ) : null}
    </div>
  )
}
