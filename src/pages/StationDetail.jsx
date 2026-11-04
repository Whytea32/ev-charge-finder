import { useEffect } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import { ArrowLeft, ExternalLink, Info, MapPin, SearchX, Star } from 'lucide-react'
import stations from '../data/stations.json'
import ChargerList from '../components/ChargerList.jsx'
import PowerBadges from '../components/PowerBadges.jsx'
import StationActions from '../components/StationActions.jsx'
import NearbyStations from '../components/NearbyStations.jsx'
import {
  DEMO_NOTE,
  getAvailabilitySummary,
  getChargerFilterLabels,
  getConnectorTypes,
  getMaxPower,
  getPriceLabel,
  hasNumber,
  matchesChargerFilters,
  pluralChargers,
  readChargerFilters,
} from '../utils/chargers.js'
import './StationDetail.css'

const BACK_TO_LIST = '/#stations'

// Each page names itself in the browser tab; the previous title is restored on leaving
function useDocumentTitle(title) {
  useEffect(() => {
    const previous = document.title
    document.title = title
    return () => {
      document.title = previous
    }
  }, [title])
}

function NotFound() {
  useDocumentTitle('Station not found · EV Charge Finder')
  return (
    <section className="container page not-found">
      <SearchX size={32} aria-hidden="true" />
      <h1>Station not found</h1>
      <p>We couldn&rsquo;t find that station. The link may be wrong, or the station may have been removed.</p>
      <Link to={BACK_TO_LIST} className="btn btn-primary">
        View all stations
      </Link>
    </section>
  )
}

function StationDetail({ tools }) {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const station = stations.find((s) => s.id === Number(id))

  if (!station) return <NotFound />
  return <StationView station={station} searchParams={searchParams} tools={tools} />
}

function StationView({ station, searchParams, tools }) {
  const { name, address, lat, lng, rating, isDemoData, chargers = [] } = station
  useDocumentTitle(`${name} · EV Charge Finder`)

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`

  // Detail links carry every criterion used in discovery.
  const { powerFilter, chargerFilters } = readChargerFilters(searchParams)
  const filterLabels = getChargerFilterLabels(powerFilter, chargerFilters)
  const isFiltered = filterLabels.length > 0
  const matching = chargers.filter((c) => matchesChargerFilters(c, powerFilter, chargerFilters))

  const connectors = getConnectorTypes(chargers)
  const availability = getAvailabilitySummary(chargers)
  const maxPower = getMaxPower(chargers)
  const mixedPower = new Set(chargers.map((c) => c.ratedPowerKw)).size > 1

  const directions = (
    <>
      Get directions
      <ExternalLink size={16} aria-hidden="true" />
      <span className="visually-hidden"> (opens Google Maps in a new tab)</span>
    </>
  )

  return (
    <div className="container page station-page">
      <Link to={BACK_TO_LIST} className="back-link">
        <ArrowLeft size={18} aria-hidden="true" />
        All stations
      </Link>

      <article className="detail">
        <header className="detail-head">
          {isDemoData && <span className="tag-demo">Demo data</span>}
          <h1 className="detail-title">{name}</h1>
          <p className="detail-area">{station.area || address}</p>
          <p className="detail-address">
            <MapPin size={16} aria-hidden="true" />
            {address}
          </p>
          <PowerBadges chargers={chargers} powerFilter={powerFilter} />
          <StationActions station={station} tools={tools} />
        </header>

        <div className="detail-layout">
          <aside className="detail-aside" aria-label="Station summary">
            <dl className="glance">
              <div className="glance-hero">
                <dt>{mixedPower ? 'Highest rated power' : 'Rated power'}</dt>
                <dd>
                  <span className="glance-value">{maxPower ?? '–'}</span>
                  {maxPower !== null && <span className="glance-unit">kW</span>}
                </dd>
              </div>
              <div className="glance-row">
                <dt>Chargers</dt>
                <dd>{chargers.length}</dd>
              </div>
              <div className="glance-row">
                <dt>Connectors</dt>
                <dd>{connectors.length > 0 ? connectors.join(', ') : 'N/A'}</dd>
              </div>
              <div className="glance-row">
                <dt>Example price</dt>
                <dd>{getPriceLabel(chargers)}</dd>
              </div>
              <div className="glance-row">
                <dt>Sample availability</dt>
                <dd className={`glance-status ${availability.tone}`}>
                  <span className="status-dot" aria-hidden="true" />
                  {availability.text}
                </dd>
              </div>
              <div className="glance-row">
                <dt>Demo rating</dt>
                <dd>
                  {hasNumber(rating) ? (
                    <span className="glance-rating">
                      <Star size={14} fill="currentColor" aria-hidden="true" />
                      {rating}
                      <span className="visually-hidden"> out of 5</span>
                    </span>
                  ) : (
                    'No rating yet'
                  )}
                </dd>
              </div>
            </dl>

            <a
              className="btn btn-primary btn-lg directions-inline"
              href={directionsUrl}
              target="_blank"
              rel="noreferrer"
            >
              {directions}
            </a>
            <p className="aside-note">
              Opens Google Maps with directions from your current location. Distance and travel
              time are shown there.
            </p>
            {isDemoData && <p className="demo-note">{DEMO_NOTE}</p>}
          </aside>

          <section className="detail-main" aria-labelledby="chargers-heading">
            <h2 id="chargers-heading" className="section-title">
              Charger units <span className="section-count">({chargers.length})</span>
            </h2>
            {isFiltered && (
              <p className="match-summary" aria-live="polite">
                {matching.length} of {chargers.length} {pluralChargers(chargers.length)} match{' '}
                {filterLabels.join(', ')}
              </p>
            )}
            <ChargerList
              chargers={chargers}
              powerFilter={powerFilter}
              chargerFilters={chargerFilters}
              stationId={station.id}
            />
            <p className="power-note">
              <Info size={16} aria-hidden="true" />
              Rated power is a charger&rsquo;s maximum output. Your vehicle may charge more slowly.
            </p>
            <section className="detail-location" aria-labelledby="location-heading">
              <h2 id="location-heading" className="section-title">Demo location</h2>
              <p>{station.area || address} · {lat.toFixed(4)}, {lng.toFixed(4)}</p>
              <p>This approximate demonstration point is not a verified charging site.</p>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm"
              >
                View location <ExternalLink size={14} aria-hidden="true" />
                <span className="visually-hidden"> on Google Maps (opens in a new tab)</span>
              </a>
            </section>
          </section>
        </div>
      </article>
      <NearbyStations station={station} stations={stations} />

      <div className="action-bar">
        <a className="btn btn-primary btn-lg" href={directionsUrl} target="_blank" rel="noreferrer">
          {directions}
        </a>
      </div>
    </div>
  )
}

export default StationDetail
