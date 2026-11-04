import { useMemo, useRef } from 'react'
import { List, Map as MapIcon, SearchX } from 'lucide-react'
import stations from '../data/stations.json'
import { filterStations } from '../utils/filterStations.js'
import { sortStations } from '../utils/sortStations.js'
import { getDistanceKm, isValidLocation, PUNE_REFERENCE } from '../utils/distance.js'
import { DEMO_NOTE, POWER_FILTER_OPTIONS, getConnectorTypes, getStationPrice } from '../utils/chargers.js'
import { useScrollSelectedIntoView } from '../hooks/useScrollSelectedIntoView.js'
import Hero from '../components/Hero.jsx'
import ResultsBar from '../components/ResultsBar.jsx'
import StationRow from '../components/StationRow.jsx'
import MapView from '../components/MapView.jsx'
import ChargerFilters from '../components/ChargerFilters.jsx'
import './Home.css'

const CONNECTORS = getConnectorTypes(stations.flatMap((station) => station.chargers ?? [])).sort()

function Home({ discovery, tools }) {
  const {
    selectedPower,
    setSelectedPower,
    searchQuery,
    setSearchQuery,
    selectedConnector,
    setSelectedConnector,
    availableOnly,
    setAvailableOnly,
    maxPrice,
    setMaxPrice,
    radiusKm,
    setRadiusKm,
    referenceMode,
    setReferenceMode,
    favoritesOnly,
    setFavoritesOnly,
    sortBy,
    setSortBy,
    selectedId,
    setSelectedId,
    mobileView,
    setMobileView,
    location,
    error,
    loading,
    requestLocation,
  } = discovery
  const listRef = useRef(null)
  const referenceLocation = referenceMode === 'pune' ? PUNE_REFERENCE : location
  const hasLocation = isValidLocation(referenceLocation)
  const referenceLabel = referenceMode === 'pune' ? 'Pune centre (demo reference)' : 'your location'

  // Reset every filter; keep sorting, location and the chosen view.
  function clearFilters() {
    setSearchQuery('')
    setSelectedPower('all')
    setSelectedConnector('all')
    setAvailableOnly(false)
    setMaxPrice('')
    setRadiusKm('all')
    setFavoritesOnly(false)
  }

  const chargerFilters = useMemo(
    () => ({
      connector: selectedConnector,
      availableOnly,
      maxPrice: maxPrice === '' ? null : Number(maxPrice),
      radiusKm: hasLocation && radiusKm !== 'all' ? Number(radiusKm) : null,
    }),
    [selectedConnector, availableOnly, maxPrice, radiusKm, hasLocation],
  )

  const withDistance = useMemo(
    () =>
      hasLocation
        ? stations.map((s) => ({ ...s, distanceKm: getDistanceKm(referenceLocation, s) }))
        : stations,
    [referenceLocation, hasLocation],
  )

  const discoveryStations = useMemo(
    () => favoritesOnly ? withDistance.filter((s) => tools.favoriteIds.includes(s.id)) : withDistance,
    [favoritesOnly, withDistance, tools.favoriteIds],
  )

  // One filtered list feeds the count, the map and the rows, so they can never disagree.
  // Sorting only changes the order of the rows.
  const filtered = useMemo(
    () => filterStations(discoveryStations, selectedPower, searchQuery, chargerFilters),
    [discoveryStations, selectedPower, searchQuery, chargerFilters],
  )
  const visibleStations = useMemo(() => sortStations(filtered, sortBy), [filtered, sortBy])

  // Power counts respect search, connector and availability too.
  const powerCounts = useMemo(
    () =>
      Object.fromEntries(
        ['all', ...POWER_FILTER_OPTIONS].map((option) => [
          option,
          filterStations(discoveryStations, option, searchQuery, chargerFilters).length,
        ]),
      ),
    [discoveryStations, searchQuery, chargerFilters],
  )

  // A station that a filter has removed from the results can't stay selected
  const activeId = filtered.some((s) => s.id === selectedId) ? selectedId : null
  useScrollSelectedIntoView(listRef, activeId)

  // Cheapest among the stations currently shown, judged by their matching chargers
  const prices = visibleStations.map(getStationPrice).filter((p) => p !== null)
  const cheapestPrice = prices.length > 0 ? Math.min(...prices) : null
  const activeFilters = [
    favoritesOnly && { key: 'favorites', label: 'Saved stations', onClear: () => setFavoritesOnly(false) },
    selectedPower !== 'all' && { key: 'power', label: `${selectedPower} kW`, onClear: () => setSelectedPower('all') },
    searchQuery.trim() && { key: 'search', label: `Search: ${searchQuery.trim()}`, onClear: () => setSearchQuery('') },
    selectedConnector !== 'all' && { key: 'connector', label: selectedConnector, onClear: () => setSelectedConnector('all') },
    availableOnly && { key: 'available', label: 'Available only (demo)', onClear: () => setAvailableOnly(false) },
    maxPrice !== '' && { key: 'price', label: `Max ₹${maxPrice}/kWh`, onClear: () => setMaxPrice('') },
    hasLocation && radiusKm !== 'all' && { key: 'radius', label: `Within ${radiusKm} km`, onClear: () => setRadiusKm('all') },
  ].filter(Boolean)

  return (
    <>
      <Hero
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedPower={selectedPower}
        onPowerChange={setSelectedPower}
        powerCounts={powerCounts}
        hasLocation={Boolean(location)}
        locating={loading}
        onUseLocation={() => requestLocation(() => { setReferenceMode('device'); setSortBy('distance') })}
        locationError={error}
      />

      <section id="stations" tabIndex={-1} className="container page">
        <ChargerFilters
          connectors={CONNECTORS}
          selectedConnector={selectedConnector}
          onConnectorChange={setSelectedConnector}
          availableOnly={availableOnly}
          onAvailableChange={setAvailableOnly}
          maxPrice={maxPrice}
          onMaxPriceChange={setMaxPrice}
          radiusKm={radiusKm}
          onRadiusChange={setRadiusKm}
          hasLocation={hasLocation}
          hasDeviceLocation={isValidLocation(location)}
          referenceMode={referenceMode}
          onReferenceChange={setReferenceMode}
          favoritesOnly={favoritesOnly}
          onFavoritesChange={setFavoritesOnly}
          favoriteCount={tools.favoriteIds.length}
        />
        <ResultsBar
          count={visibleStations.length}
          total={stations.length}
          activeFilters={activeFilters}
          onClearFilters={clearFilters}
          sortBy={sortBy}
          onSortChange={setSortBy}
          hasLocation={hasLocation}
          referenceLabel={referenceLabel}
        />
        {stations.some((s) => s.isDemoData) && <p className="demo-note">{DEMO_NOTE}</p>}

        <div className="view-toggle" role="group" aria-label="Show stations as">
          <button
            type="button"
            aria-pressed={mobileView === 'list'}
            onClick={() => setMobileView('list')}
          >
            <List size={18} aria-hidden="true" />
            List ({visibleStations.length})
          </button>
          <button
            type="button"
            aria-pressed={mobileView === 'map'}
            onClick={() => setMobileView('map')}
          >
            <MapIcon size={18} aria-hidden="true" />
            Map
          </button>
        </div>

        <div className="discovery-grid">
          <div
            ref={listRef}
            className="discovery-pane discovery-list"
            data-active={mobileView === 'list'}
          >
            {visibleStations.length === 0 ? (
              <div className="empty-state">
                <SearchX size={28} aria-hidden="true" />
                <h3>{favoritesOnly && !tools.favoriteIds.length ? 'No saved stations yet' : 'No stations match your search'}</h3>
                <p>
                  {favoritesOnly && !tools.favoriteIds.length ? 'Use the heart on a station to save it for later. Reset filters to browse all stations.' :
                    'Try another name or area, or relax your power, connector, price, radius or availability filters.'}
                  The demo stations are all in Pune.
                </p>
                <button type="button" className="btn btn-primary" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              <ul className="station-list">
                {visibleStations.map((s) => (
                  <li key={s.id} data-station-id={s.id}>
                    <StationRow
                      station={s}
                      tools={tools}
                      powerFilter={selectedPower}
                      chargerFilters={chargerFilters}
                      selected={s.id === activeId}
                      onSelect={setSelectedId}
                      isCheapest={cheapestPrice !== null && getStationPrice(s) === cheapestPrice}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="discovery-pane discovery-map" data-active={mobileView === 'map'}>
            <MapView
              stations={filtered}
              selectedId={activeId}
              onSelect={setSelectedId}
              userLocation={hasLocation ? referenceLocation : null}
              locationLabel={referenceLabel}
              powerFilter={selectedPower}
              chargerFilters={chargerFilters}
            />
          </div>
        </div>
      </section>
    </>
  )
}

export default Home
