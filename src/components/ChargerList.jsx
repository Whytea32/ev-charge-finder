import { Check, Plug } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getCalculatorPath } from '../utils/chargingCalculator.js'
import { getBookingPath } from '../utils/bookings.js'
import { canBookCharger } from '../utils/cloudBookings.js'
import {
  getTariffLabel,
  formatPower,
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
function ChargerList({ chargers = [], powerFilter = 'all', chargerFilters, stationId, allowDemoBooking = false, bookingSettingsReady = true }) {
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
              {charger.recordKind === 'aggregate' && <span className="charger-group-note">{charger.quantity === null ? 'Reported quantity unknown' : `Reported connections: ${charger.quantity}`} · Individual units unknown</span>}
              {isFiltered && matches && (
                <span className="match-tag">
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                  Matches filters
                </span>
              )}
            </span>
            <span className="charger-power">
              {hasNumber(charger.ratedPowerKw) && charger.ratedPowerKw > 0 ? (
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
              <span>{getTariffLabel(charger)}</span>
              {charger.operationalStatus?.state !== 'unknown' && charger.operationalStatus && <span>{charger.adminSetting?.developmentOnly?'Test setting: ':''}{charger.operationalStatus.state === 'operational' ? 'Reported operational' : 'Reported out of service'}</span>}
              {charger.tariff?.notes && <span>{charger.tariff.notes}</span>}
              {charger.adminSetting && <span className="charger-setting-note">{charger.adminSetting.developmentOnly?'Development test schedule; no physical charger is reserved.':'Admin-maintained charger details; original source record retained.'}</span>}
              {stationId && <Link className="charger-calc-link" to={getCalculatorPath(stationId, charger.id)}>Estimate time &amp; cost</Link>}
              {stationId && allowDemoBooking && charger.recordKind !== 'aggregate' && charger.canBookDemo !== false && <Link
                className="charger-book-link" to={getBookingPath(stationId, charger.id)}
                aria-label={`Book demo slot for ${charger.label || charger.id}, ${formatPower(charger.ratedPowerKw)}`}
              >Book demo slot</Link>}
              {stationId && bookingSettingsReady && canBookCharger(charger) && <Link className="charger-book-link" to={`/reserve?${new URLSearchParams({station:String(stationId),charger:charger.id})}`} aria-label={`Book slot for ${charger.adminSetting.equipmentReference}, ${formatPower(charger.ratedPowerKw)}`}>{charger.adminSetting.developmentOnly?'Book test slot':'Book slot'}</Link>}
              {stationId && charger.isDemoData === false && (!bookingSettingsReady || !canBookCharger(charger)) && <span className="charger-group-note">{bookingSettingsReady?'Booking is disabled for this schedule':'Booking settings have not loaded'}</span>}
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
