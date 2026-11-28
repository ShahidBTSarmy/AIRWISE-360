import { ArrowRight, Globe2, Lightbulb, Map as MapIcon, RefreshCw } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Badge } from '../../components/Badge'
import type { CityComparisonItem } from '../../hooks/useWeatherAndOutlook'
import type { UsAqiCategoryId } from '../../types/airQuality'
import type { LocationSelection } from '../../types/location'

const LazyAqiMapPanel = lazy(() =>
  import('../../components/AqiMapPanel').then((m) => ({ default: m.AqiMapPanel })),
)

interface CityCompareAndFactsProps {
  selectedLocation: LocationSelection
  currentAqi: number | null
  currentCategoryId: UsAqiCategoryId
  cityComparisons: CityComparisonItem[]
  isLoadingComparisons: boolean
  onSelectCity: (location: LocationSelection) => void
}

const AIR_FACTS = [
  {
    tag: 'PARTICLE PHYSICS',
    title: 'Why PM2.5 is 30× smaller than a human hair',
    body: 'Fine particulate matter (<2.5 micrometers) bypasses nasal filtration and enters deep alveoli—making N95/FFP2 electrostatic filtration critical above AQI 150.',
  },
  {
    tag: 'VENTILATION TIMING',
    title: 'Cross-ventilation works best during diurnal troughs',
    body: 'Urban PM2.5 often dips in early afternoon when boundary-layer mixing peaks, while evening temperature inversions trap traffic emissions close to ground level.',
  },
  {
    tag: 'INDOOR SOURCES',
    title: 'Cooking & incense can spike indoor PM2.5 above outdoor haze',
    body: 'When outdoor AQI forces windows shut, running a range hood and avoiding candles or incense keeps indoor air cleaner than ambient conditions.',
  },
]

export function CityCompareAndFacts({
  selectedLocation,
  currentAqi,
  currentCategoryId,
  cityComparisons,
  isLoadingComparisons,
  onSelectCity,
}: CityCompareAndFactsProps) {
  const [factIdx, setFactIdx] = useState(0)
  const fact = AIR_FACTS[factIdx]

  return (
    <div className="bento-dual-grid">
      {/* Interactive Leaflet Map Bento */}
      <section className="bento-frame bento-map-box" aria-label="Interactive air quality map">
        <div className="bento-section-head">
          <div>
            <span className="micro-sticker">
              <MapIcon size={12} aria-hidden="true" />
              INTERACTIVE MAP
            </span>
            <h2 className="bento-title-light">Global &amp; Regional Markers</h2>
          </div>
        </div>

        <div className="bento-cutout-card" style={{ padding: '12px' }}>
          <Suspense fallback={<div className="skeleton" style={{ height: 290, width: '100%' }} />}>
            <LazyAqiMapPanel
              selectedLocation={selectedLocation}
              currentAqi={currentAqi}
              currentCategoryId={currentCategoryId}
              cityComparisons={cityComparisons}
              onSelectCity={onSelectCity}
            />
          </Suspense>
        </div>
      </section>

      {/* City Comparison + Did You Know Bento */}
      <div className="bento-right-stack">
        <section className="bento-frame" aria-label="Live city comparison">
          <div className="bento-section-head">
            <div>
              <span className="micro-sticker">
                <Globe2 size={12} aria-hidden="true" />
                CITY COMPARISON
              </span>
              <h2 className="bento-title-light">Live Metro Benchmark</h2>
            </div>
          </div>

          <div className="bento-cutout-card">
            {isLoadingComparisons && cityComparisons.length === 0 ? (
              <div className="skeleton" style={{ height: 140, width: '100%' }} />
            ) : (
              <div className="city-compare-list">
                {cityComparisons.map((item) => {
                  const isCurrent =
                    Math.abs(item.location.latitude - selectedLocation.latitude) < 0.01 &&
                    Math.abs(item.location.longitude - selectedLocation.longitude) < 0.01
                  return (
                    <button
                      key={item.location.id}
                      type="button"
                      className={`city-compare-row ${isCurrent ? 'city-compare-row--active' : ''}`}
                      onClick={() => onSelectCity(item.location)}
                    >
                      <div className="city-compare-info">
                        <strong>{item.location.name}</strong>
                        <span>{item.location.subtitle}</span>
                      </div>
                      <div className="city-compare-metrics">
                        <span className="tabular-nums city-compare-aqi">
                          {item.aqi !== null ? item.aqi : '—'}
                        </span>
                        <Badge variant={`aqi-${item.categoryId}`}>
                          {item.categoryLabel}
                        </Badge>
                        <span className="circle-action-btn circle-action-btn--sm" aria-hidden="true">
                          <ArrowRight size={13} />
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* Did You Know? Education Bento */}
        <section className="bento-frame bento-education" aria-label="Air quality science facts">
          <div className="bento-section-head" style={{ marginBottom: '12px' }}>
            <span className="micro-sticker">
              <Lightbulb size={12} aria-hidden="true" />
              DID YOU KNOW? · {fact.tag}
            </span>
            <button
              type="button"
              className="circle-action-btn"
              onClick={() => setFactIdx((prev) => (prev + 1) % AIR_FACTS.length)}
              aria-label="Next air quality fact"
              title="Next fact"
            >
              <RefreshCw size={14} aria-hidden="true" />
            </button>
          </div>
          <div className="bento-cutout-card">
            <h3 className="education-title">{fact.title}</h3>
            <p className="education-body">{fact.body}</p>
          </div>
        </section>
      </div>
    </div>
  )
}
