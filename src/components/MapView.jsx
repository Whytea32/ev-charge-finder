import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import {
  CircleMarker,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
} from 'react-leaflet'
import { ChevronRight, LoaderCircle, LocateFixed, RefreshCw, TriangleAlert } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import {
  getAvailabilitySummary,
  getConnectorTypes,
  getDetailPath,
  getMaxPower,
  getPowerRatings,
  getPriceLabel,
  getRelevantChargers,
  pluralChargers,
} from '../utils/chargers.js'
import './MapView.css'

const PUNE_CENTER = [18.5204, 73.8567]

// A marker is a small tag showing the station's rated power, so the map reads
// the same way as the list. The number is always a plain integer, never user text.
function createPowerIcon(label, selected) {
  return L.divIcon({
    className: 'power-marker-wrap',
    html: `<span class="power-marker${selected ? ' is-selected' : ''}"><b>${label}</b><i>kW</i></span>`,
    iconSize: [54, 40],
    iconAnchor: [27, 40],
    popupAnchor: [0, -38],
  })
}

function fitToStations(map, stations) {
  // A map hidden by the phone List/Map toggle has no size to fit into
  if (stations.length === 0 || map.getSize().x === 0) return
  map.fitBounds(
    stations.map((s) => [s.lat, s.lng]),
    // No animation: a zoom animation still running when the map is removed
    // (the user changes a filter, then quickly opens a station) makes Leaflet
    // throw "Cannot read properties of undefined (reading '_leaflet_pos')".
    { padding: [48, 48], maxZoom: 14, animate: false },
  )
}

// Pans (instantly) so the selected marker and the popup above it fit inside the map.
// Does nothing while the map is hidden and has no size.
function revealSelection(map, station) {
  const size = map.getSize()
  if (!station || size.x === 0) return
  const point = map.latLngToContainerPoint([station.lat, station.lng])
  const roomAbove = 260 // the popup (about 180px tall) opens above the marker, which is 40px tall
  const roomSide = 130
  const roomBelow = 56
  let dx = 0
  let dy = 0
  if (point.y < roomAbove) dy = point.y - roomAbove
  else if (point.y > size.y - roomBelow) dy = point.y - (size.y - roomBelow)
  if (point.x < roomSide) dx = point.x - roomSide
  else if (point.x > size.x - roomSide) dx = point.x - (size.x - roomSide)
  if (dx !== 0 || dy !== 0) map.panBy([dx, dy], { animate: false })
}

// Keeps the view in step with the data and the layout:
//  - re-fits when the set of stations changes
//  - re-sizes when the container changes, and re-fits when it becomes visible
//    again (phone List/Map toggle)
// After each re-fit the selected station is brought back into view, because a
// re-fit can push its popup against the edge of the map.
function MapViewport({ stations, selected }) {
  const map = useMap()
  const latest = useRef(stations)
  const latestSelected = useRef(selected)

  useEffect(() => {
    latestSelected.current = selected
  }, [selected])

  useEffect(() => {
    latest.current = stations
    fitToStations(map, stations)
    revealSelection(map, latestSelected.current)
  }, [stations, map])

  useEffect(() => {
    const container = map.getContainer()
    let wasHidden = container.clientWidth === 0
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false })
      const hidden = container.clientWidth === 0
      if (wasHidden && !hidden) {
        fitToStations(map, latest.current)
        revealSelection(map, latestSelected.current)
      }
      wasHidden = hidden
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [map])

  return null
}

// When a station is selected, make sure its marker and popup fit inside the map.
// Moves the view instantly (no animation) for the same reason as above.
function SelectionView({ station }) {
  const map = useMap()
  const id = station?.id ?? null
  const lat = station?.lat
  const lng = station?.lng

  useEffect(() => {
    if (id === null) {
      map.closePopup()
      return
    }
    revealSelection(map, { lat, lng })
  }, [id, lat, lng, map])

  return null
}

function StationMarker({ station, selected, powerFilter, chargerFilters, onSelect }) {
  const markerRef = useRef(null)
  const chargers = station.chargers ?? []
  const matching = getRelevantChargers(station)
  const power = getMaxPower(matching)
  const label = power === null ? '–' : String(power)
  const icon = useMemo(() => createPowerIcon(label, selected), [label, selected])

  // Selecting from the list opens the popup here too
  useEffect(() => {
    if (selected) markerRef.current?.openPopup()
  }, [selected])

  const ratings = getPowerRatings(chargers)
  const connectors = getConnectorTypes(matching)
  const availability = getAvailabilitySummary(
    matching,
    matching.length !== chargers.length ? 'matching chargers' : 'chargers',
  )
  // Only mention "matching" when filters have narrowed the chargers.
  const isNarrowed = matching.length !== chargers.length

  return (
    <Marker
      ref={markerRef}
      position={[station.lat, station.lng]}
      icon={icon}
      zIndexOffset={selected ? 1000 : 0}
      title={`${station.name}, ${power === null ? 'power not listed' : `${power} kW`}`}
      eventHandlers={{
        click: () => onSelect(station.id),
        // Leaflet doesn't turn Enter/Space on a focused marker into a click, so do it here
        keydown: (event) => {
          const key = event.originalEvent.key
          if (key === 'Enter' || key === ' ') {
            event.originalEvent.preventDefault()
            onSelect(station.id)
          }
        },
      }}
    >
      <Popup autoPan={false} minWidth={220} maxWidth={260}>
        <div className="popup-card">
          <strong className="popup-name">{station.name}</strong>
          <span className="popup-address">{station.address}</span>
          <span className="popup-line">
            {ratings.length > 0 ? `${ratings.join(' / ')} kW` : 'Power N/A'}
            {'  '}
            {connectors.length > 0 ? connectors.join(', ') : 'Connector N/A'}
          </span>
          {isNarrowed && (
            <span className="popup-line popup-match">
              Matching: {matching.length} of {chargers.length} {pluralChargers(chargers.length)} (
              {getPowerRatings(matching).join(' / ')} kW)
            </span>
          )}
          <span className="popup-line">{getPriceLabel(matching)}</span>
          <span className={`popup-line popup-status ${availability.tone}`}>{availability.text}</span>
          <Link to={getDetailPath(station.id, powerFilter, chargerFilters)} className="popup-link">
            View details
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </Popup>
    </Marker>
  )
}

function LocationControl({ location, label }) {
  const map = useMap()
  return (
    <button
      type="button" className="map-location-control btn btn-secondary btn-sm"
      onClick={(event) => {
        event.stopPropagation()
        map.setView([location.lat, location.lng], Math.max(13, map.getZoom()), { animate: false })
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
      aria-label={`Return map to ${label}`}
    >
      <LocateFixed size={16} aria-hidden="true" /> Recenter
    </button>
  )
}

function MapView({ stations, selectedId, onSelect, userLocation, locationLabel = 'your location', powerFilter = 'all', chargerFilters }) {
  // 'loading' until the first tiles arrive, 'ready' once any have, 'error' if none could load
  const [tileStatus, setTileStatus] = useState('loading')
  const tileLayerRef = useRef(null)
  const tileCounts = useRef({ loaded: 0, failed: 0 })
  const selectedStation = stations.find((s) => s.id === selectedId) ?? null

  const tileHandlers = {
    loading: () => setTileStatus((status) => (status === 'ready' ? status : 'loading')),
    tileload: () => {
      tileCounts.current.loaded += 1
    },
    tileerror: () => {
      tileCounts.current.failed += 1
    },
    load: () => {
      const { loaded, failed } = tileCounts.current
      setTileStatus(loaded === 0 && failed > 0 ? 'error' : 'ready')
    },
  }

  function retryTiles() {
    tileCounts.current = { loaded: 0, failed: 0 }
    setTileStatus('loading')
    tileLayerRef.current?.redraw()
  }

  return (
    <div className="map-shell">
      {/* Zoom buttons sit bottom-right: popups open above their markers and would hide them top-left */}
      <MapContainer center={PUNE_CENTER} zoom={12} className="map-canvas" zoomControl={false}>
        <ZoomControl position="bottomright" />
        <TileLayer
          ref={tileLayerRef}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={tileHandlers}
        />
        <MapViewport stations={stations} selected={selectedStation} />
        <SelectionView station={selectedStation} />
        {userLocation && <LocationControl location={userLocation} label={locationLabel} />}

        {userLocation && (
          <CircleMarker
            center={[userLocation.lat, userLocation.lng]}
            radius={8}
            pathOptions={{ color: '#ffffff', fillColor: '#2563eb', fillOpacity: 1, weight: 3 }}
          >
            <Popup autoPan={false}>{locationLabel === 'your location' ? 'You are here' : locationLabel}</Popup>
          </CircleMarker>
        )}

        {stations.map((station) => (
          <StationMarker
            key={station.id}
            station={station}
            selected={station.id === selectedId}
            powerFilter={powerFilter}
            chargerFilters={chargerFilters}
            onSelect={onSelect}
          />
        ))}
      </MapContainer>
      {stations.length === 0 && (
        <div className="map-empty" role="status">No stations match these filters. Try resetting filters.</div>
      )}

      {tileStatus === 'loading' && (
        <div className="map-status" role="status">
          <LoaderCircle className="spin" size={16} aria-hidden="true" />
          Loading map…
        </div>
      )}
      {tileStatus === 'error' && (
        <div className="map-alert" role="alert">
          <TriangleAlert size={18} aria-hidden="true" />
          <span>Map tiles couldn&rsquo;t load. Stations are still listed.</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={retryTiles}>
            <RefreshCw size={14} aria-hidden="true" />
            Retry
          </button>
        </div>
      )}
    </div>
  )
}

export default MapView
