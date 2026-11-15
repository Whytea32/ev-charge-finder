import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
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
import { isValidLocation } from '../utils/distance.js'
import { getEquipmentNoun } from '../data/stationAdapter.js'
import { groupMapStations } from '../utils/mapClusters.js'
import { formatSourceDate } from '../utils/sourceInfo.js'
import './MapView.css'

const LAUNCH_CENTER = [19.065, 72.975]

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

function fitToStations(map, stations, route) {
  // A map hidden by the phone List/Map toggle has no size to fit into
  const points = route?.points ?? stations
  if (points.length === 0 || map.getSize().x === 0 || map.getSize().y === 0) return
  map.fitBounds(
    points.map((s) => [s.lat, s.lng]),
    // No animation: a zoom animation still running when the map is removed
    // (the user changes a filter, then quickly opens a station) makes Leaflet
    // throw "Cannot read properties of undefined (reading '_leaflet_pos')".
    { padding: [48, 48], maxZoom: 14, animate: false },
  )
}

// Pans (instantly) so the selected marker and the popup above it fit inside the map.
// Does nothing while the map is hidden and has no size.
function revealSelection(map, station, showPopup = true) {
  const size = map.getSize()
  if (!station || size.x === 0) return
  const point = map.latLngToContainerPoint([station.lat, station.lng])
  const roomAbove = showPopup ? 260 : 70
  const roomSide = showPopup ? 130 : 40
  // The discovery preview occupies the lower map; keep its pin above the card.
  const roomBelow = showPopup ? 56 : Math.round(size.y * 0.73)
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
function MapViewport({ stations, selected, showPopups, route }) {
  const map = useMap()
  const latest = useRef(stations)
  const latestSelected = useRef(selected)
  const latestRoute = useRef(route)
  const fittedSignature = useRef(null)

  useEffect(() => {
    latestSelected.current = selected
  }, [selected])

  useEffect(() => {
    latest.current = stations
    latestRoute.current = route
    const signature = route?.key ?? stations.map((s) => `${s.id}:${s.lat}:${s.lng}`).join('|')
    if (signature === fittedSignature.current) return
    fittedSignature.current = signature
    fitToStations(map, stations, route)
    revealSelection(map, latestSelected.current, showPopups)
  }, [stations, map, showPopups, route])

  useEffect(() => {
    const container = map.getContainer()
    let frame
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        map.invalidateSize({ animate: false, pan: false })
        if (!container.clientWidth || !container.clientHeight) return
        fitToStations(map, latest.current, latestRoute.current)
        revealSelection(map, latestSelected.current, showPopups)
      })
    })
    observer.observe(container)
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [map, showPopups])

  return null
}

// When a station is selected, make sure its marker and popup fit inside the map.
// Moves the view instantly (no animation) for the same reason as above.
function SelectionView({ station, showPopups }) {
  const map = useMap()
  const id = station?.id ?? null
  const lat = station?.lat
  const lng = station?.lng

  useEffect(() => {
    if (id === null) {
      map.closePopup()
      return
    }
    revealSelection(map, { lat, lng }, showPopups)
  }, [id, lat, lng, map, showPopups])

  return null
}

function StationMarker({ station, selected, powerFilter, chargerFilters, onSelect, showPopups = true }) {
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
    matching.length !== chargers.length ? `matching ${getEquipmentNoun(matching)}` : getEquipmentNoun(matching),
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
      {showPopups && <Popup autoPan={false} minWidth={220} maxWidth={260}>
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
              Matching: {matching.length} of {chargers.length} {getEquipmentNoun(chargers) === 'chargers' ? pluralChargers(chargers.length) : 'connector options'} (
              {getPowerRatings(matching).join(' / ')} kW)
            </span>
          )}
          <span className="popup-line">{getPriceLabel(matching)}</span>
          <span className={`popup-line popup-status ${availability.tone}`}>{availability.text}</span>
          <span className="popup-line">{station.access?.type === 'public' ? 'Public access listed' : 'Confirm access with operator'}</span>
          <span className="popup-line popup-freshness">{station.sources?.[0]?.sourceUpdatedAt ? `Source updated ${formatSourceDate(station.sources[0].sourceUpdatedAt)}` : 'Source update date not provided'}</span>
          <Link to={getDetailPath(station.id, powerFilter, chargerFilters)} className="popup-link">
            View details
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
          <a className="popup-link" href={`https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}`} target="_blank" rel="noreferrer">Directions <ChevronRight size={16} aria-hidden="true" /><span className="visually-hidden"> to {station.name} on Google Maps (opens in a new tab)</span></a>
        </div>
      </Popup>}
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

function FitControl({ stations, route }) {
  const map = useMap()
  return <button type="button" className="map-fit-control btn btn-secondary btn-sm" disabled={!stations.length && !route} onClick={(event) => { event.stopPropagation(); fitToStations(map, stations, route) }} onMouseDown={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}><LocateFixed size={15} aria-hidden="true" />{route ? 'Fit route' : 'Fit stations'}</button>
}

function JourneyRoute({ route }) {
  const positions = useMemo(() => route.points.map((p) => [p.lat, p.lng]), [route])
  return <>
    <Polyline positions={positions} pathOptions={{ color: '#ffffff', weight: 9, opacity: .95 }} interactive={false} />
    <Polyline positions={positions} pathOptions={{ color: '#365dba', weight: 5, opacity: .95 }} interactive={false} />
    {[{ point: route.points[0], label: `Start: ${route.origin.label}` }, { point: route.points.at(-1), label: `Destination: ${route.destination.label}` }].map(({ point, label }) => <CircleMarker key={label} center={[point.lat, point.lng]} radius={8} pathOptions={{ color: '#ffffff', fillColor: '#365dba', fillOpacity: 1, weight: 3 }}><Popup>{label}</Popup></CircleMarker>)}
  </>
}

function TravelView({ location }) {
  const map = useMap()
  const { lat, lng } = location
  useEffect(() => { map.setView([lat, lng], Math.max(13, map.getZoom()), { animate: false }) }, [lat, lng, map])
  return null
}

function ClusterMarker({ group, map }) {
  const icon = useMemo(() => L.divIcon({ className: 'station-cluster-wrap', html: `<span class="station-cluster">${group.stations.length}</span>`, iconSize: [42, 42], iconAnchor: [21, 21] }), [group.stations.length])
  const expand = () => map.fitBounds(group.stations.map((s) => [s.lat, s.lng]), { padding: [55, 55], maxZoom: 17, animate: false })
  return <Marker position={[group.lat, group.lng]} icon={icon} title={`${group.stations.length} stations — zoom in to explore`} eventHandlers={{ click: expand, keydown: (event) => {
    if (['Enter', ' '].includes(event.originalEvent.key)) { event.originalEvent.preventDefault(); expand() }
  } }} />
}

function StationMarkers({ stations, selectedId, ...props }) {
  const map = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom?.() ?? 11)
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })
  const groups = useMemo(() => {
    const unselected = stations.filter((s) => s.id !== selectedId)
    if (zoom >= 17 || !map.project) return unselected.map((s) => ({ id: s.id, stations: [s] }))
    return groupMapStations(unselected, (s) => map.project([s.lat, s.lng], zoom))
  }, [stations, selectedId, map, zoom])
  const selected = stations.find((s) => s.id === selectedId)
  return <>{groups.map((group) => group.stations.length === 1 ? <StationMarker key={group.id} station={group.stations[0]} selected={false} {...props} /> : <ClusterMarker key={group.id} group={group} map={map} />)}{selected && <StationMarker key={`selected:${selected.id}`} station={selected} selected {...props} />}</>
}

function MapView({ stations, selectedId, onSelect, userLocation, followLocation = false, showPopups = true, locationLabel = 'your location', powerFilter = 'all', chargerFilters, route = null }) {
  const mappedStations = useMemo(() => stations.filter(isValidLocation), [stations])
  const hasUserLocation = isValidLocation(userLocation)
  // 'loading' until the first tiles arrive, 'ready' once any have, 'error' if none could load
  const [tileStatus, setTileStatus] = useState('loading')
  const tileLayerRef = useRef(null)
  const tileCounts = useRef({ loaded: 0, failed: 0 })
  const selectedStation = mappedStations.find((s) => s.id === selectedId) ?? null

  const tileHandlers = {
    loading: () => {
      tileCounts.current = { loaded: 0, failed: 0 }
      setTileStatus((status) => (status === 'ready' ? status : 'loading'))
    },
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
      <MapContainer center={LAUNCH_CENTER} zoom={11} className="map-canvas" zoomControl={false}>
        <ZoomControl position="bottomright" />
        <TileLayer
          ref={tileLayerRef}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={tileHandlers}
        />
        <MapViewport stations={mappedStations} selected={selectedStation} showPopups={showPopups} route={route} />
        <SelectionView station={selectedStation} showPopups={showPopups} />
        <FitControl stations={mappedStations} route={route} />
        {route && <JourneyRoute route={route} />}
        {hasUserLocation && <LocationControl location={userLocation} label={locationLabel} />}
        {hasUserLocation && followLocation && <TravelView location={userLocation} />}

        {hasUserLocation && (
          <CircleMarker
            center={[userLocation.lat, userLocation.lng]}
            radius={8}
            pathOptions={{ color: '#ffffff', fillColor: '#2563eb', fillOpacity: 1, weight: 3 }}
          >
            <Popup autoPan={false}>{locationLabel === 'your location' ? 'You are here' : locationLabel}</Popup>
          </CircleMarker>
        )}

        <StationMarkers stations={mappedStations} selectedId={selectedId} powerFilter={powerFilter} chargerFilters={chargerFilters} onSelect={onSelect} showPopups={showPopups} />
      </MapContainer>
      {mappedStations.length === 0 && !route && (
        <div className="map-empty" role="status">{stations.length ? 'Coordinates are unavailable for these stations. Use the station list.' : 'No stations match these filters. Try resetting filters.'}</div>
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
