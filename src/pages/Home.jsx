import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ArrowRight, ChevronLeft, ChevronRight, Database, Heart, List, LocateFixed, Map as MapIcon, MapPin, Maximize2, Minimize2, Navigation, PlugZap, Search, SearchX, SlidersHorizontal, X, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useStationCatalog } from '../hooks/useStationCatalog.jsx'
import { getArchivedStations } from '../data/stationRepository.js'
import { REGIONS } from '../data/coverage.js'
import { getNearbyPicks } from '../utils/nearbyDiscovery.js'
import { getStationsAlongRoute } from '../utils/routeStations.js'
import { filterStations } from '../utils/filterStations.js'
import { sortStations } from '../utils/sortStations.js'
import { getDistanceKm, isValidLocation } from '../utils/distance.js'
import { DISCOVERY_POWER_OPTIONS, formatPower, getConnectorTypes, getDetailPath, getMaxPower, getRelevantChargers } from '../utils/chargers.js'
import { useScrollSelectedIntoView } from '../hooks/useScrollSelectedIntoView.js'
import { scrollToId } from '../utils/scroll.js'
import { stationListPage } from '../utils/discoveryPaging.js'
import StationActions from '../components/StationActions.jsx'
import StationRow from '../components/StationRow.jsx'
import MapView from '../components/MapView.jsx'
import RoutePlanner from '../components/RoutePlanner.jsx'
import './Home.css'

const PAGE_SIZE = 20

function ChargeIllustration() {
  return (
    <svg viewBox="0 0 400 220" fill="none" aria-hidden="true" className="charge-illustration">
      <path d="M4 181 167 87l217 96M45 209l163-94M94 218l158-91M143 220l153-88M192 220l149-86M4 132l165 95M31 100l209 120M83 70l259 150" stroke="currentColor" opacity=".16" />
      <path className="charge-route" d="m40 181 102-59 57 33 109-63 65 37" stroke="#c8f169" strokeWidth="2" strokeDasharray="6 6" />
      <path d="m178 169 54-31 48 28-54 31-48-28Z" fill="#092e23" stroke="#68917a" />
      <path d="M204 69 237 50l29 17v91l-33 19-29-17V69Z" fill="#edf3e7" />
      <path d="m237 50 29 17-33 19-29-17 33-19Z" fill="#fff" />
      <path d="M233 86v91l33-19V67l-33 19Z" fill="#bbceb4" />
      <path d="m211 82 15 9v27l-15-9V82Z" fill="#153f32" />
      <path d="m219 89-5 10 6 1-4 9 8-12-6-1 1-7Z" fill="#c8f169" />
      <path d="m245 93 10-6v30l-10 6V93Z" fill="#35543b" />
      <path d="M260 111c22-12 35-2 35 20v26c0 25-18 34-24 14l-6-18" stroke="#c8f169" strokeWidth="5" strokeLinecap="round" />
      <path d="m261 143 8-5 7 14-8 5-7-14Z" fill="#d6e5cc" />
      <circle cx="141" cy="122" r="5" fill="#c8f169" />
      <circle cx="308" cy="92" r="5" fill="#c8f169" />
    </svg>
  )
}

function SelectedStation({ station, index, count, tools, powerFilter, chargerFilters, onClose, onPrevious, onNext }) {
  const chargers = getRelevantChargers(station)
  return (
    <section className="selected-station" aria-label="Selected charging station">
      <div className="selected-topline">
        <span><span className="selection-dot" /> Selected on map</span>
        <button type="button" className="icon-button" aria-label="Close selected station" onClick={onClose}><X size={17} aria-hidden="true" /></button>
      </div>
      <h3 aria-live="polite">{station.name}</h3>
      <p className="selected-address"><MapPin size={14} aria-hidden="true" />{station.address}</p>
      <div className="selected-specs"><strong><Zap size={15} aria-hidden="true" />{formatPower(getMaxPower(chargers))}</strong><span>{getConnectorTypes(chargers).join(' · ') || 'Connector unlisted'}</span></div>
      <p className="selected-disclosure">Confirm access and tariff. Live occupancy unavailable.</p>
      <div className="selected-links">
        <Link className="btn btn-primary" to={getDetailPath(station.id, powerFilter, chargerFilters)}>Station details <ArrowUpRight size={16} aria-hidden="true" /></Link>
        {isValidLocation(station) && <a className="btn btn-secondary" href={`https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}`} target="_blank" rel="noreferrer">Directions<span className="visually-hidden"> on Google Maps (opens in a new tab)</span></a>}
      </div>
      <div className="selected-bottom">
        <StationActions station={station} tools={tools} />
        <div className="station-stepper"><button type="button" aria-label="Previous station" onClick={onPrevious} disabled={count < 2}><ChevronLeft size={17} aria-hidden="true" /></button><span>{index + 1} / {count}</span><button type="button" aria-label="Next station" onClick={onNext} disabled={count < 2}><ChevronRight size={17} aria-hidden="true" /></button></div>
      </div>
    </section>
  )
}

function Home({ discovery: d, tools }) {
  const catalog = useStationCatalog()
  const route = d.routePlanner?.route ?? null
  const regionId = d.regionId ?? 'all'
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [page, setPage] = useState({ key: '', count: PAGE_SIZE })
  const listRef = useRef(null)
  const autoLocated = useRef(null)
  const hasLocation = isValidLocation(d.location)
  // Saved items retain access to slower/unknown equipment without filling discovery with it.
  const powerFilter = d.favoritesOnly && d.selectedPower === 'fast' ? 'all' : d.selectedPower
  const stations = useMemo(() => catalog.stations.filter((s) => route || regionId === 'all' || s.regionId === regionId), [catalog.stations, regionId, route])
  const connectors = useMemo(() => getConnectorTypes(stations.flatMap((s) => s.chargers ?? [])).sort(), [stations])
  const chargerFilters = useMemo(() => ({ connector: d.selectedConnector, availableOnly: d.availableOnly, maxPrice: d.maxPrice === '' ? null : Number(d.maxPrice), radiusKm: hasLocation && d.radiusKm !== 'all' ? Number(d.radiusKm) : null }), [d.selectedConnector, d.availableOnly, d.maxPrice, d.radiusKm, hasLocation])
  const withDistance = useMemo(() => hasLocation ? stations.map((s) => ({ ...s, distanceKm: getDistanceKm(d.location, s) })) : stations, [stations, d.location, hasLocation])
  const corridorKm = d.routePlanner?.corridorKm ?? 2
  const routeCandidates = useMemo(() => route ? getStationsAlongRoute(withDistance, route, corridorKm) : withDistance, [withDistance, route, corridorKm])
  const candidates = useMemo(() => d.favoritesOnly ? routeCandidates.filter((s) => tools.favoriteIds.includes(s.id)) : routeCandidates, [routeCandidates, d.favoritesOnly, tools.favoriteIds])
  const filtered = useMemo(() => filterStations(candidates, powerFilter, d.searchQuery, chargerFilters), [candidates, powerFilter, d.searchQuery, chargerFilters])
  const visible = useMemo(() => route && d.sortBy === 'default' ? filtered : sortStations(filtered, d.sortBy === 'default' ? 'power' : d.sortBy), [filtered, d.sortBy, route])
  const nearest = useMemo(() => getNearbyPicks(filtered, d.location), [filtered, d.location])
  const fastTotal = useMemo(() => filterStations(catalog.stations, 'fast').length, [catalog.stations])
  const powerCounts = useMemo(() => Object.fromEntries(DISCOVERY_POWER_OPTIONS.map(({ value }) => [value, filterStations(candidates, d.favoritesOnly && value === 'fast' ? 'all' : value, d.searchQuery, chargerFilters).length])), [candidates, d.favoritesOnly, d.searchQuery, chargerFilters])
  const nearestId = nearest[0]?.id
  const { location, setSelectedId } = d
  useEffect(() => {
    if (route || !hasLocation || nearestId == null) return
    if (autoLocated.current && getDistanceKm(autoLocated.current, location) < 0.5) return
    autoLocated.current = location
    setSelectedId(nearestId)
  }, [location, hasLocation, nearestId, setSelectedId, route])
  useEffect(() => {
    if (!expanded) return
    const close = (event) => { if (event.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [expanded])
  const selectedIndex = visible.findIndex((s) => s.id === d.selectedId)
  const selectedStation = visible[selectedIndex]
  const activeId = selectedStation?.id ?? null
  const resultKey = JSON.stringify([regionId, powerFilter, d.searchQuery, d.selectedConnector, d.maxPrice, d.radiusKm, d.availableOnly, d.favoritesOnly, d.sortBy, route?.key, corridorKm])
  const shownCount = Math.min(visible.length, page.key === resultKey ? page.count : PAGE_SIZE)
  const listStations=stationListPage(visible,shownCount,activeId)
  useEffect(() => { listRef.current?.scrollTo({ top: 0 }) }, [resultKey])
  useScrollSelectedIntoView(listRef, activeId, `${resultKey}:${shownCount}`)
  const activeCount = [d.selectedConnector !== 'all', d.availableOnly, d.maxPrice !== '', hasLocation && d.radiusKm !== 'all'].filter(Boolean).length
  const archive = getArchivedStations().filter((s) => tools.favoriteIds.includes(s.id))
  const unresolved = tools.favoriteIds.filter((id) => !catalog.knownStations.some((s) => s.id === id))

  function clearFilters() {
    d.setSearchQuery(''); d.setSelectedPower('fast'); d.setSelectedConnector('all'); d.setAvailableOnly(false)
    d.setMaxPrice(''); d.setRadiusKm('all'); d.setFavoritesOnly(false); d.setSelectedId(null)
  }
  function selectStation(id) {
    d.setSelectedId(id); d.setMobileView('map')
    if (d.mobileView === 'list' && window.matchMedia('(max-width: 900px)').matches) {
      requestAnimationFrame(() => scrollToId('charging-map'))
    }
  }
  function choosePower(value) { d.setSelectedPower(value); d.setSelectedId(null) }
  function locate() {
    autoLocated.current = null
    d.requestLocation(() => { d.setReferenceMode('device'); d.setSortBy('distance'); d.setMobileView('map') })
  }
  function stepStation(offset) {
    const next = (selectedIndex + offset + visible.length) % visible.length
    selectStation(visible[next].id)
  }
  function activateRoute() {
    d.setRegionId?.('all'); d.setSearchQuery(''); d.setFavoritesOnly(false); d.setRadiusKm('all')
    d.setSortBy('default'); d.setSelectedId(null); d.setMobileView('map'); d.setTravelling?.(false)
  }

  return (
    <div className="explore-page">
      <section className="explore-intro" aria-labelledby="explore-title">
        <div className="intro-copy">
          <p className="eyebrow"><Zap size={14} aria-hidden="true" /> MAHARASHTRA. YOUR NEXT STOP.</p>
          <h1 id="explore-title">Less searching.<br /><span>More going.</span></h1>
          <p>Find a faster charge, compare your options, and get back to the journey.</p>
          <div className="intro-actions"><button type="button" className="btn btn-primary" onClick={() => { d.setFavoritesOnly(false); d.setSelectedPower('fast'); scrollToId('stations') }}>Find a fast charger <ArrowUpRight size={18} aria-hidden="true" /></button><button type="button" className="intro-link" onClick={() => { d.routePlanner?.setOpen(true); scrollToId('stations') }}>Plan my route <ArrowRight size={17} aria-hidden="true" /></button></div>
        </div>
        <div className="intro-visual">
          <div className="intro-visual-label"><PlugZap size={17} aria-hidden="true" /><span>GOOD ENERGY. BETTER JOURNEYS.</span></div>
          <ChargeIllustration />
          <div className="intro-metrics"><div><strong>{fastTotal}</strong><span>listed fast-charge locations</span></div><div><strong>30–120<span>+</span></strong><span>kW discovery filters</span></div></div>
        </div>
      </section>

      <section id="stations" tabIndex={-1} className={`explorer${expanded ? ' is-expanded' : ''}`} aria-label="Find charging stations">
        {catalog.developmentMode&&<p className="explore-message" role="status">Development booking mode: test schedules are open across the catalogue. No physical charger is reserved.</p>}
        <div className="explore-toolbar">
          <label className="region-picker"><MapPin size={19} aria-hidden="true" /><span className="visually-hidden">Coverage area</span><select value={route ? 'all' : regionId} disabled={Boolean(route)} onChange={(e) => { d.setRegionId?.(e.target.value); d.setSelectedId(null) }}><option value="all">All Maharashtra</option>{REGIONS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="station-search"><Search size={19} aria-hidden="true" /><span className="visually-hidden">Search stations or neighbourhoods</span><input type="search" placeholder="Station name or neighbourhood" value={d.searchQuery} onChange={(e) => d.setSearchQuery(e.target.value)} /></label>
          <button className={`btn btn-secondary filter-trigger${filtersOpen ? ' active' : ''}`} type="button" aria-expanded={filtersOpen} aria-controls="explore-filters" onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={17} aria-hidden="true" /> Filters {activeCount > 0 && <span className="filter-count">{activeCount}</span>}</button>
          <button className="btn btn-primary locate-button" type="button" onClick={locate} disabled={d.loading}><LocateFixed size={18} aria-hidden="true" />{d.loading ? 'Locating…' : 'Near me'}</button>
        </div>
        {d.routePlanner && <RoutePlanner planner={d.routePlanner} discovery={d} count={visible.length} onActivate={activateRoute} />}
        <div className="power-shortcuts" role="group" aria-label="Charger power">
          <span className="power-shortcuts-label"><Zap size={16} aria-hidden="true" /> Choose your power</span>
          <div>{DISCOVERY_POWER_OPTIONS.map(({ value, label, description }) => <button type="button" key={value} aria-pressed={powerFilter === value || (d.favoritesOnly && value === 'fast' && powerFilter === 'all')} onClick={() => choosePower(value)} title={description || label}>{d.favoritesOnly && value === 'fast' ? 'All saved' : label}<span>{powerCounts[value]}</span></button>)}</div>
          <span className="power-shortcuts-note">{d.favoritesOnly && powerFilter === 'all' ? 'Saved items include all power ratings' : powerFilter==='all'?'All listed power ratings':'Fast charging from 30 kW'}</span>
        </div>
        {!d.favoritesOnly&&<div className="coverage-toggle"><label><input type="checkbox" checked={powerFilter==='all'} onChange={event=>d.setSelectedPower(event.target.checked?'all':'fast')}/>Show all power ratings</label><span>Includes low-power and light-EV equipment. Check connector compatibility.</span></div>}
        {filtersOpen && <fieldset id="explore-filters" className="explore-filters">
          <legend className="visually-hidden">Refine your search</legend>
          <label>Connector<select value={d.selectedConnector} onChange={(e) => d.setSelectedConnector(e.target.value)}><option value="all">All connectors</option>{connectors.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Maximum ₹/kWh<input type="number" min="0" step="any" placeholder="Any listed price" value={d.maxPrice} onChange={(e) => d.setMaxPrice(e.target.value)} aria-invalid={d.maxPrice !== '' && (!Number.isFinite(Number(d.maxPrice)) || Number(d.maxPrice) < 0)} /></label>
          <label>Distance from me<select value={hasLocation ? d.radiusKm : 'all'} disabled={!hasLocation} onChange={(e) => d.setRadiusKm(e.target.value)}><option value="all">Any distance</option>{[5, 10, 25, 50].map((km) => <option key={km} value={km}>Within {km} km</option>)}</select></label>
          <label className="checkbox-field"><input type="checkbox" checked={d.availableOnly} onChange={(e) => d.setAvailableOnly(e.target.checked)} />Available only</label>
          <button type="button" className="text-button" onClick={clearFilters}>Reset filters</button>
          <p className="filter-disclosure">Live occupancy is not connected. “Available only” returns no results until a provider supplies it. Unlisted prices are excluded from a price ceiling. {hasLocation ? 'Distances are straight-line estimates.' : 'Choose Near me to filter by distance.'}</p>
        </fieldset>}
        {(d.error || catalog.error) && <div className="explore-message" role="status">{d.error || catalog.error}{catalog.error && <button className="text-button" type="button" onClick={catalog.refresh}>Retry data</button>}</div>}
        {hasLocation && d.location.accuracy > 1000 && <p className="explore-message" role="status">Location is approximate (within about {Math.ceil(d.location.accuracy / 1000)} km). Nearby distances may be inaccurate.</p>}
        {!route && hasLocation && !nearest.length && <p className="explore-message" role="status">No matching stations within 50 km. Try fewer filters or explore the city map.</p>}

        <div className="mobile-view-toggle" role="group" aria-label="Show stations as"><button type="button" aria-pressed={d.mobileView === 'list'} onClick={() => d.setMobileView('list')}><List size={17} aria-hidden="true" />List ({visible.length})</button><button type="button" aria-pressed={d.mobileView === 'map'} onClick={() => d.setMobileView('map')}><MapIcon size={17} aria-hidden="true" />Map</button></div>
        <div className="explorer-layout">
          <div className="explorer-sidebar" data-active={d.mobileView === 'list'}>
            <div className="list-heading"><div><p className="eyebrow">FIND. COMPARE. GO.</p><h2>{d.favoritesOnly ? 'Your saved stops' : route ? 'Stops along your route' : 'Charging stops'} <span>{visible.length}</span></h2></div><button className={`icon-button${d.favoritesOnly ? ' active' : ''}`} type="button" onClick={() => d.setFavoritesOnly(!d.favoritesOnly)} aria-pressed={d.favoritesOnly} aria-label="Show saved stations only"><Heart size={19} fill={d.favoritesOnly ? 'currentColor' : 'none'} aria-hidden="true" /></button></div>
            <div className="list-options"><p aria-live="polite">Showing {listStations.length} of {visible.length}</p><label><span className="visually-hidden">Sort stations</span><select value={d.sortBy} onChange={(e) => d.setSortBy(e.target.value)}><option value="default">{route ? 'Journey order' : 'Fastest first'}</option><option value="distance" disabled={!hasLocation}>Nearest first</option><option value="power">Highest power</option><option value="price">Lowest energy price</option><option value="rating">Highest rating</option></select></label></div>
            <div className="station-scroll" ref={listRef} tabIndex={0} role="region" aria-label="Scrollable charging station results">
              {!route && nearest.length > 0 && <section className="nearby-picks" aria-label="Nearest matching stations"><div><Navigation size={16} aria-hidden="true" /><strong>Closest to you</strong>{d.travelling && <span>Travel mode on</span>}</div>{nearest.map((s) => <button type="button" key={s.id} onClick={() => selectStation(s.id)}><span>{s.name}</span><b>{s.distanceKm.toFixed(1)} km</b><ArrowUpRight size={15} aria-hidden="true" /></button>)}<p>Straight-line distance. Confirm access before travelling.</p></section>}
              {visible.length ? <>
                <ul className="station-list">{listStations.map((station) => <li key={station.id} data-station-id={station.id}><StationRow station={station} tools={tools} powerFilter={powerFilter} chargerFilters={chargerFilters} selected={station.id === activeId} onSelect={selectStation} /></li>)}</ul>
                {shownCount < visible.length && <div className="load-more"><button type="button" className="btn btn-secondary" onClick={() => setPage({ key: resultKey, count: shownCount + PAGE_SIZE })}>Show {Math.min(PAGE_SIZE, visible.length - shownCount)} more stations <ChevronRight size={16} aria-hidden="true" /></button></div>}
              </> : <div className="empty-state"><SearchX size={28} aria-hidden="true" /><h3>{d.favoritesOnly ? 'A place for your favourites' : route ? 'No matching stops on this route' : 'No stations match yet'}</h3><p>{d.favoritesOnly ? 'Save a station to keep your next stop close.' : route ? 'Try a wider route corridor or reset your filters. Our Maharashtra catalogue is source-listed and incomplete; a blank stretch does not mean there are no chargers.' : powerFilter === 90 || powerFilter === '120plus' ? 'This area may not have a source-listed charger at that power. Try All fast or another area.' : 'Try another neighbourhood or reset your filters.'}</p><button className="btn btn-primary" onClick={clearFilters} type="button">{route ? 'Reset charger filters' : 'Explore all stations'} <ArrowRight size={16} aria-hidden="true" /></button></div>}
              {d.favoritesOnly && archive.length > 0 && <details className="archive-saved"><summary>Archived Pune demo favourites ({archive.length})</summary><p>Fictional demo locations, retained for your saved history.</p>{archive.map((s) => <div key={s.id}><Link to={getDetailPath(s.id)}>{s.name}</Link><button type="button" className="text-button" onClick={() => tools.toggleFavorite(s.id)}>Remove</button></div>)}</details>}
              {d.favoritesOnly && unresolved.length > 0 && <p className="catalogue-note">{unresolved.length} saved station(s) are temporarily unavailable. Their saved IDs are retained.</p>}
              <p className="catalogue-note">Source-listed locations. Confirm access, tariff and operating status with the operator before travelling.</p>
            </div>
            <div className="catalogue-status"><Database size={13} aria-hidden="true" /><span>{catalog.status === 'cloud' && catalog.sourceStatus === 'cloud' ? 'Station data connected' : catalog.status === 'loading' ? 'Refreshing cloud data…' : 'Using saved station data'}</span><button type="button" className="text-button" onClick={catalog.refreshSources || catalog.refresh} disabled={catalog.status === 'loading'} aria-label="Refresh station data">Refresh</button></div>
          </div>
          <div id="charging-map" tabIndex={-1} className="explorer-map" data-active={d.mobileView === 'map'}>
            <MapView stations={filtered} selectedId={activeId} onSelect={selectStation} userLocation={hasLocation ? d.location : null} followLocation={d.travelling && !route} route={route} showPopups={false} powerFilter={powerFilter} chargerFilters={chargerFilters} />
            <div className="map-tools"><button type="button" className="icon-button" aria-label={expanded ? 'Restore map size' : 'Expand map'} aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? <Minimize2 size={19} aria-hidden="true" /> : <Maximize2 size={19} aria-hidden="true" />}</button>{hasLocation && !route && <button type="button" className={`travel-toggle${d.travelling ? ' active' : ''}`} aria-pressed={d.travelling} onClick={() => d.setTravelling(!d.travelling)}><Navigation size={16} aria-hidden="true" />{d.travelling ? 'Stop travel mode' : 'Follow my journey'}</button>}</div>
            {selectedStation ? <SelectedStation station={selectedStation} index={selectedIndex} count={visible.length} tools={tools} powerFilter={powerFilter} chargerFilters={chargerFilters} onClose={() => d.setSelectedId(null)} onPrevious={() => stepStation(-1)} onNext={() => stepStation(1)} /> : <div className="map-caption"><PlugZap size={22} aria-hidden="true" /><div><strong>Your next stop is a click away.</strong><span>Select a station or zoom into a cluster to explore.</span></div></div>}
          </div>
        </div>
      </section>

      <section className="journey-tools" aria-label="Make your next charging stop easier">
        <Link to="/compare"><span>01 / PICK YOUR STOP</span><h2>A little comparison.<br />A better decision.</h2><p>Save up to three stations to compare connectors and rated power.</p><ArrowUpRight aria-hidden="true" /></Link>
        <Link to="/calculator"><span>02 / PLAN YOUR CHARGE</span><h2>Know the time.<br />Estimate the cost.</h2><p>Use your battery, charging target and tariff to plan ahead.</p><ArrowUpRight aria-hidden="true" /></Link>
        <button type="button" onClick={() => { d.setFavoritesOnly(true); scrollToId('stations') }}><span>03 / KEEP IT CLOSE</span><h2>Your favourite stops.<br />Ready when you are.</h2><p>Keep your regular charging locations saved in this browser.</p><ArrowUpRight aria-hidden="true" /></button>
      </section>
      <footer className="explore-footer"><span>Volt Grid / Built for the road ahead.</span><p>Station data: <a href="https://openchargemap.org/about/terms" target="_blank" rel="noreferrer">Open Charge Map contributors · CC BY 4.0</a> · <a href="https://www.beeindia.gov.in/" target="_blank" rel="noreferrer">Bureau of Energy Efficiency, India</a></p><p>Live occupancy unavailable. Listings are not independently field verified.</p></footer>
    </div>
  )
}
export default Home
