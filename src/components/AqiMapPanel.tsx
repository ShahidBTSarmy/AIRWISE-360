import L from 'leaflet'
import { useEffect, useRef } from 'react'
import type { CityComparisonItem } from '../hooks/useWeatherAndOutlook'
import type { UsAqiCategoryId } from '../types/airQuality'
import type { LocationSelection } from '../types/location'

interface AqiMapPanelProps {
  selectedLocation: LocationSelection
  currentAqi: number | null
  currentCategoryId: UsAqiCategoryId
  cityComparisons: CityComparisonItem[]
  onSelectCity: (location: LocationSelection) => void
}

const BAND_HEX: Record<UsAqiCategoryId, string> = {
  good: '#16a34a',
  moderate: '#eab308',
  sensitive: '#f97316',
  unhealthy: '#ef4444',
  very_unhealthy: '#9333ea',
  hazardous: '#be185d',
  unavailable: '#64748b',
}

export function AqiMapPanel({
  selectedLocation,
  currentAqi,
  currentCategoryId,
  cityComparisons,
  onSelectCity,
}: AqiMapPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const initialCenterRef = useRef<[number, number]>([
    selectedLocation.latitude,
    selectedLocation.longitude,
  ])

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: initialCenterRef.current,
      zoom: 4,
      scrollWheelZoom: false,
      attributionControl: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map)

    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const layerGroup = layerRef.current
    if (!map || !layerGroup) return

    map.setView([selectedLocation.latitude, selectedLocation.longitude], 5, {
      animate: true,
    })
    layerGroup.clearLayers()

    // Plot comparison cities
    for (const item of cityComparisons) {
      const color = BAND_HEX[item.categoryId]
      const marker = L.circleMarker(
        [item.location.latitude, item.location.longitude],
        {
          radius: 10,
          color: '#ffffff',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.9,
        },
      )
      marker.bindPopup(
        `<strong>${item.location.name}</strong><br/>US AQI: ${item.aqi ?? '—'} (${item.categoryLabel})`,
      )
      marker.on('click', () => onSelectCity(item.location))
      marker.addTo(layerGroup)
    }

    // Highlight active location
    const activeColor = BAND_HEX[currentCategoryId]
    const activeMarker = L.circleMarker(
      [selectedLocation.latitude, selectedLocation.longitude],
      {
        radius: 14,
        color: '#08363a',
        weight: 3,
        fillColor: activeColor,
        fillOpacity: 0.95,
      },
    )
    activeMarker.bindPopup(
      `<strong>${selectedLocation.name} (Active)</strong><br/>US AQI: ${currentAqi ?? '—'}`,
    )
    activeMarker.addTo(layerGroup)
  }, [selectedLocation, currentAqi, currentCategoryId, cityComparisons, onSelectCity])

  return (
    <div className="leaflet-bento-wrap">
      <div
        ref={containerRef}
        className="leaflet-map-canvas"
        aria-label="Interactive regional air quality map"
      />
      <div className="map-legend" aria-label="AQI map legend">
        <span><i style={{ background: '#16a34a' }} /> Good (0–50)</span>
        <span><i style={{ background: '#eab308' }} /> Moderate (51–100)</span>
        <span><i style={{ background: '#f97316' }} /> Sensitive (101–150)</span>
        <span><i style={{ background: '#ef4444' }} /> Unhealthy (151–200)</span>
        <span><i style={{ background: '#9333ea' }} /> Very Unhealthy (201+)</span>
      </div>
    </div>
  )
}
