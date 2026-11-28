import { ArrowRight, Compass, MapPin, Search, X } from 'lucide-react'
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { StatusBanner } from '../../components/StatusBanner'
import { useGeocodingSearch } from '../../hooks/useGeocodingSearch'
import {
  FEATURED_CITIES,
  toLocationSelection,
} from '../../services/openMeteoGeocoding'
import type { LocationSelection } from '../../types/location'

interface LocationSearchPanelProps {
  selectedLocation: LocationSelection
  onSelectLocation: (location: LocationSelection) => void
}

export function LocationSearchPanel({
  selectedLocation,
  onSelectLocation,
}: LocationSearchPanelProps) {
  const inputId = useId()
  const listboxId = useId()
  const comboboxRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [isLocating, setIsLocating] = useState(false)

  const { data: results = [], isFetching, isError, error } =
    useGeocodingSearch(query)

  const showDropdown = isOpen && query.trim().length >= 2

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (
        comboboxRef.current &&
        !comboboxRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [])

  const handleSelectCity = (location: LocationSelection) => {
    onSelectLocation(location)
    setQuery('')
    setIsOpen(false)
    setActiveIndex(-1)
    setGeoError(null)
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown) {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (results.length > 0) {
        setActiveIndex((prev) => (prev + 1) % results.length)
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (results.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1))
      }
    } else if (event.key === 'Enter') {
      if (activeIndex >= 0 && results[activeIndex]) {
        event.preventDefault()
        handleSelectCity(toLocationSelection(results[activeIndex]))
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setIsOpen(false)
      setActiveIndex(-1)
    }
  }

  const handleUseCurrentCoordinates = () => {
    if (!('geolocation' in navigator)) {
      setGeoError('Browser geolocation is unavailable in this environment.')
      return
    }
    setIsLocating(true)
    setGeoError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false)
        handleSelectCity({
          id: `coords-${position.coords.latitude.toFixed(3)}-${position.coords.longitude.toFixed(3)}`,
          name: 'Current Coordinates',
          subtitle: `${position.coords.latitude.toFixed(3)}°, ${position.coords.longitude.toFixed(3)}°`,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        })
      },
      (err) => {
        setIsLocating(false)
        setGeoError(
          err.message || 'Unable to access your device location coordinates.',
        )
      },
      { timeout: 8000, maximumAge: 60000 },
    )
  }

  const activeOptionId =
    activeIndex >= 0 && results[activeIndex]
      ? `${listboxId}-opt-${results[activeIndex].id}`
      : undefined

  return (
    <section className="location-bento-bar" aria-label="Monitoring location selection">
      <div className="location-bar-top">
        <div className="location-heading-group">
          <h1 className="location-main-title">Clean-Air Command</h1>
          <span className="active-location-pill">
            <MapPin size={13} aria-hidden="true" />
            <span>
              {selectedLocation.name}
              {selectedLocation.subtitle ? ` · ${selectedLocation.subtitle}` : ''}
            </span>
          </span>
        </div>

        <div className="preset-strip" aria-label="Quick city presets">
          {FEATURED_CITIES.map((city) => {
            const isActive =
              Math.abs(city.latitude - selectedLocation.latitude) < 0.01 &&
              Math.abs(city.longitude - selectedLocation.longitude) < 0.01
            return (
              <button
                key={city.id}
                type="button"
                className={`city-preset-pill ${isActive ? 'city-preset-pill--active' : ''}`}
                onClick={() => handleSelectCity(city)}
              >
                <span>{city.name}</span>
                {isActive ? <ArrowRight size={12} aria-hidden="true" /> : null}
              </button>
            )
          })}
        </div>
      </div>

      <div className="search-row">
        <div className="search-combobox" ref={comboboxRef}>
          <label htmlFor={inputId} className="sr-only">
            Search city name
          </label>
          <div className="search-input-wrap">
            <Search size={16} className="search-icon" aria-hidden="true" />
            <input
              id={inputId}
              type="text"
              role="combobox"
              aria-expanded={showDropdown}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={activeOptionId}
              className="search-input"
              placeholder="Search any city worldwide (e.g., Delhi, Tokyo, London)..."
              value={query}
              onFocus={() => setIsOpen(true)}
              onClick={() => setIsOpen(true)}
              onKeyDown={handleInputKeyDown}
              onChange={(e) => {
                setQuery(e.target.value)
                setActiveIndex(-1)
                setIsOpen(true)
              }}
            />
            {query.length > 0 ? (
              <button
                type="button"
                className="search-clear-btn"
                aria-label="Clear city search"
                onClick={() => {
                  setQuery('')
                  setActiveIndex(-1)
                  setIsOpen(false)
                }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {showDropdown ? (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Matching cities"
              className="search-dropdown"
            >
              {isFetching ? (
                <li className="search-status-item">
                  Searching Open-Meteo Geocoding…
                </li>
              ) : isError ? (
                <li className="search-status-item search-status-item--error">
                  {error instanceof Error
                    ? error.message
                    : 'Failed to search cities.'}
                </li>
              ) : results.length === 0 ? (
                <li className="search-status-item">
                  No matching cities found for “{query.trim()}”.
                </li>
              ) : (
                results.map((city, idx) => {
                  const selection = toLocationSelection(city)
                  const isHighlighted = idx === activeIndex
                  return (
                    <li
                      key={city.id}
                      id={`${listboxId}-opt-${city.id}`}
                      role="option"
                      aria-selected={isHighlighted}
                    >
                      <button
                        type="button"
                        className={`search-option ${isHighlighted ? 'search-option--active' : ''}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => handleSelectCity(selection)}
                      >
                        <span>
                          <strong>{city.name}</strong>
                          {selection.subtitle ? (
                            <span style={{ opacity: 0.72 }}>
                              {' '}
                              · {selection.subtitle}
                            </span>
                          ) : null}
                        </span>
                        <span className="search-option-coords tabular-nums">
                          {city.latitude.toFixed(2)}°,{' '}
                          {city.longitude.toFixed(2)}°
                        </span>
                      </button>
                    </li>
                  )
                })
              )}
            </ul>
          ) : null}
        </div>

        <button
          type="button"
          className="btn btn--secondary locate-btn"
          onClick={handleUseCurrentCoordinates}
          disabled={isLocating}
        >
          <Compass size={16} aria-hidden="true" />
          {isLocating ? 'Locating…' : 'Use My Location'}
        </button>
      </div>

      {geoError ? (
        <StatusBanner
          tone="warning"
          title="Location Access Notice"
          message={geoError}
        />
      ) : null}
    </section>
  )
}
