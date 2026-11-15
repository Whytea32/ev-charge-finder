import './PowerBadges.css'
import { getPowerRatings, matchesRatedPower } from '../utils/chargers.js'

// One badge per distinct power rating at a station. When a power filter is
// active, the matching rating gets `match` and the others are faded (`dim`).
function PowerBadges({ chargers = [], powerFilter = 'all' }) {
  const ratings = getPowerRatings(chargers)
  const isFiltered = powerFilter !== 'all'

  return (
    <div className="badge-group">
      {ratings.length === 0 && <span className="power-badge dim">Power N/A</span>}
      {ratings.map((kw) => {
        const state = isFiltered ? (matchesRatedPower(kw, powerFilter) ? 'match' : 'dim') : ''
        return (
          <span key={kw} className={`power-badge ${state}`}>
            {kw} kW
          </span>
        )
      })}
    </div>
  )
}

export default PowerBadges
