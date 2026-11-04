import { Link } from 'react-router-dom'
import { ChevronRight, MapPin, Plug, Star } from 'lucide-react'
import PowerBadges from './PowerBadges.jsx'
import StationActions from './StationActions.jsx'
import {
  getAvailabilitySummary,
  getChargerFilterLabels,
  getConnectorTypes,
  getDetailPath,
  getMaxPower,
  getPowerRatings,
  getPriceLabel,
  getRelevantChargers,
  hasNumber,
  pluralChargers,
} from '../utils/chargers.js'
import './StationRow.css'

// One station in the results list. The large kW figure on the left is the
// signature element; it shows the highest rated power among the chargers that
// match the current filter. Clicking the row selects it (and highlights its map
// marker); "View details" opens the station page.
function StationRow({ station, tools, isCheapest, powerFilter = 'all', chargerFilters, selected, onSelect }) {
  const { id, name, address, rating, distanceKm, chargers = [] } = station
  const filterLabels = getChargerFilterLabels(powerFilter, chargerFilters)
  const isFiltered = filterLabels.length > 0
  const matching = getRelevantChargers(station)
  const power = getMaxPower(matching)
  const ratings = getPowerRatings(chargers)
  const connectors = getConnectorTypes(matching)
  const availability = getAvailabilitySummary(
    matching,
    isFiltered ? 'matching chargers' : 'chargers',
  )

  // Links inside the row keep their own behaviour; everything else selects
  function handleClick(event) {
    if (event.target.closest('a, button')) return
    onSelect(id)
  }

  return (
    <article
      className={`station-row${selected ? ' is-selected' : ''}`}
      aria-current={selected ? 'true' : undefined}
      onClick={handleClick}
    >
      <div className="row-power">
        <span className="visually-hidden">
          {getPowerRatings(matching).length > 1 ? 'Rated power up to ' : 'Rated power '}
        </span>
        <span className="row-power-value">{power ?? '–'}</span>
        <span className="row-power-unit">kW</span>
      </div>

      <div className="row-body">
        <div className="row-head">
          <h3 className="row-name">
            <button type="button" className="row-select" aria-pressed={selected} onClick={() => onSelect(id)}>
              {name}
            </button>
          </h3>
          {isCheapest && <span className="tag-cheapest">Cheapest</span>}
        </div>

        <p className="row-address">{address}</p>

        {(ratings.length > 1 || isFiltered) && (
          <div className="row-ratings">
            {ratings.length > 1 && <PowerBadges chargers={chargers} powerFilter={powerFilter} />}
            {isFiltered && (
              <span className="row-match">
                {matching.length} of {chargers.length} {pluralChargers(chargers.length)} match{' '}
                {filterLabels.join(', ')}
              </span>
            )}
          </div>
        )}

        <ul className="row-meta">
          <li>
            <Plug size={14} aria-hidden="true" />
            {connectors.length > 0 ? connectors.join(', ') : 'Connector N/A'}
          </li>
          <li>{getPriceLabel(matching)}</li>
          {hasNumber(rating) && (
            <li>
              <Star size={14} fill="currentColor" aria-hidden="true" />
              Demo {rating}
              <span className="visually-hidden"> out of 5</span>
            </li>
          )}
          {distanceKm !== undefined && (
            <li>
              <MapPin size={14} aria-hidden="true" />
              {distanceKm.toFixed(1)} km away
            </li>
          )}
        </ul>

        <div className="row-foot">
          <span className={`row-status ${availability.tone}`}>
            <span className="status-dot" aria-hidden="true" />
            {availability.text}
          </span>
          <Link to={getDetailPath(id, powerFilter, chargerFilters)} className="row-link">
            View details
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
        {tools && <StationActions station={station} tools={tools} />}
      </div>
    </article>
  )
}

export default StationRow
