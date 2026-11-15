import { Link } from 'react-router-dom'
import { getNearbyStations } from '../utils/stationTools.js'
import { getPowerRatings, getPriceLabel, getDetailPath } from '../utils/chargers.js'
import './NearbyStations.css'

function NearbyStations({ station, stations }) {
  const nearby = getNearbyStations(station, stations)
  if (!nearby.length) return null
  return (
    <section className="nearby-section" aria-labelledby="nearby-heading">
      <h2 id="nearby-heading" className="section-title">{station.isDemoData && nearby.every((other) => other.isDemoData) ? 'Nearby demo stations' : 'Nearby stations'}</h2>
      <p className="nearby-note">Straight-line distances from this station. All charger options shown.</p>
      <ul className="nearby-list">
        {nearby.map((other) => (
          <li key={other.id}>
            <h3><Link to={getDetailPath(other.id)}>{other.name}</Link></h3>
            <p>{other.area || other.address}</p>
            <p>{other.distanceKm.toFixed(1)} km from this station</p>
            <p>{getPowerRatings(other.chargers).join(' / ')} kW</p>
            <p>{other.isDemoData ? 'Sample price' : 'Energy price'} · {getPriceLabel(other.chargers)}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default NearbyStations
