import { Link } from 'react-router-dom'
import { getNearbyStations } from '../utils/stationTools.js'
import { getPowerRatings, getPriceLabel } from '../utils/chargers.js'
import './NearbyStations.css'

function NearbyStations({ station, stations }) {
  const nearby = getNearbyStations(station, stations)
  if (!nearby.length) return null
  return (
    <section className="nearby-section" aria-labelledby="nearby-heading">
      <h2 id="nearby-heading" className="section-title">Nearby demo stations</h2>
      <p className="nearby-note">Straight-line distances from this station. All charger options shown.</p>
      <ul className="nearby-list">
        {nearby.map((other) => (
          <li key={other.id}>
            <h3><Link to={`/station/${other.id}`}>{other.name}</Link></h3>
            <p>{other.area || other.address}</p>
            <p>{other.distanceKm.toFixed(1)} km from this station</p>
            <p>{getPowerRatings(other.chargers).join(' / ')} kW</p>
            <p>Sample price: {getPriceLabel(other.chargers)}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default NearbyStations
