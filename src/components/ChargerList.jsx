import { Check, Plug } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getCalculatorPath } from '../utils/chargingCalculator.js'
import {
  formatPrice,
  getChargerFilterLabels,
  getStatusKey,
  getStatusLabel,
  hasNumber,
  matchesChargerFilters,
} from '../utils/chargers.js'
import './ChargerList.css'

// Every charger unit at a station. The rated power is the large figure on the
// left, matching the results list. When any charger filter is active the matching
// units get a "Matches" tag and a tinted row; the others stay readable but quiet.
function ChargerList({ chargers = [], powerFilter = 'all', chargerFilters, stationId }) {
  if (chargers.length === 0) {
    return <p className="charger-empty">No charger details listed for this station.</p>
  }

  const isFiltered = getChargerFilterLabels(powerFilter, chargerFilters).length > 0

  return (
    <ul className="charger-list">
      {chargers.map((charger, index) => {
        const matches = matchesChargerFilters(charger, powerFilter, chargerFilters)
        const state = isFiltered ? (matches ? 'match' : 'no-match') : ''
        const status = getStatusKey(charger)

        return (
          <li key={charger.id ?? index} className={`charger-row ${state}`}>
            <span className="charger-name">
              {charger.label ?? `Charger ${index + 1}`}
              {isFiltered && matches && (
                <span className="match-tag">
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                  Matches filters
                </span>
              )}
            </span>
            <span className="charger-power">
              {hasNumber(charger.ratedPowerKw) ? (
                <>
                  <b>{charger.ratedPowerKw}</b>
                  <small>kW</small>
                </>
              ) : (
                <small>Power N/A</small>
              )}
            </span>
            <span className="charger-meta">
              <span className="charger-connector">
                <Plug size={14} aria-hidden="true" />
                {charger.connectorType ?? 'Connector N/A'}
              </span>
              <span>{formatPrice(charger.pricePerKwh)}</span>
              {stationId && <Link className="charger-calc-link" to={getCalculatorPath(stationId, charger.id)}>Estimate time &amp; cost</Link>}
            </span>
            <span className={`status-chip ${status}`}>
              <span className="status-dot" aria-hidden="true" />
              {getStatusLabel(charger)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export default ChargerList
