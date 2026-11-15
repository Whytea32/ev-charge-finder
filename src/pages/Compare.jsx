import { Link } from 'react-router-dom'
import { GitCompareArrows } from 'lucide-react'
import { getConnectorTypes, getPowerRatings, getPriceLabel, hasNumber, getDetailPath } from '../utils/chargers.js'
import { getDistanceKm, isValidLocation } from '../utils/distance.js'
import { getEquipmentCountLabel } from '../data/stationAdapter.js'
import './Compare.css'

function Compare({ stations, tools, referenceLocation, referenceLabel }) {
  const selected = tools.compareIds.map((id) => stations.find((s) => s.id === id)).filter(Boolean)
  const allDemo = selected.every((station) => station.isDemoData)
  const hasLocation = isValidLocation(referenceLocation)
  const rows = [
    ['Area', (s) => s.area || s.address || 'Area not listed'],
    [`Distance${hasLocation ? ` from ${referenceLabel}` : ''}`, (s) => {
      const distance = hasLocation ? getDistanceKm(referenceLocation, s) : null
      return distance === null ? (hasLocation ? 'Coordinates not listed' : 'Choose a location in discovery') : `${distance.toFixed(1)} km (straight-line)`
    }],
    ['Charger power', (s) => getPowerRatings(s.chargers).map((kw) => `${kw} kW`).join(' / ') || 'Power not listed'],
    ['Connectors', (s) => getConnectorTypes(s.chargers).join(', ') || 'Not listed'],
    [allDemo ? 'Example energy price' : 'Energy price', (s) => getPriceLabel(s.chargers)],
    ['Charger units', getEquipmentCountLabel],
    [allDemo ? 'Demo rating' : 'Rating', (s) => hasNumber(s.rating) ? `${s.rating} / 5${s.isDemoData ? ' (sample)' : ''}` : 'No rating listed'],
  ]
  return (
    <section className="container page compare-page">
      <Link className="back-link" to="/#stations">Back to discovery</Link>
      <h1>Compare charging stations</h1>
      <p className="tool-intro">Compare up to three stations. This view shows all listed equipment at each station. {allDemo && 'Locations, ratings and prices are demo data.'}</p>
      {!selected.length ? (
        <div className="empty-state">
          <GitCompareArrows size={28} aria-hidden="true" />
          <h2>Choose stations to compare</h2>
          <p>Use Compare on station rows or details, then return here.</p>
          <Link className="btn btn-primary" to="/#stations">Find stations</Link>
        </div>
      ) : (
        <>
          {selected.length === 1 && <p className="tool-intro">Add another station from discovery to compare it alongside this one.</p>}
          <div className="compare-scroll" role="region" aria-label="Station comparison, scroll horizontally on narrow screens" tabIndex={0}>
            <table className="compare-table">
              <caption className="visually-hidden">{allDemo ? 'Demo charging station comparison' : 'Charging station comparison'}</caption>
              <thead><tr><th scope="col">Compare</th>{selected.map((s) => (
                <th scope="col" key={s.id}>
                  <Link to={getDetailPath(s.id)}>{s.name}</Link>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => tools.toggleCompare(s.id)} aria-label={`Remove ${s.name} from comparison`}>Remove</button>
                </th>
              ))}</tr></thead>
              <tbody>{rows.map(([label, render]) => (
                <tr key={label}><th scope="row">{label}</th>{selected.map((s) => <td key={s.id}>{render(s)}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

export default Compare
