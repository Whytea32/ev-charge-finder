import { GitCompareArrows, Heart } from 'lucide-react'
import './StationActions.css'

function StationActions({ station, tools }) {
  const saved = tools.favoriteIds.includes(station.id)
  const compared = tools.compareIds.includes(station.id)
  return (
    <div className="station-actions">
      <button
        type="button" className="btn btn-secondary btn-sm" aria-pressed={saved}
        aria-label={`${saved ? 'Remove' : 'Save'} ${station.name} ${saved ? 'from' : 'to'} favorites`}
        onClick={(event) => { event.stopPropagation(); tools.toggleFavorite(station.id) }}
      >
        <Heart size={16} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        {saved ? 'Saved' : 'Save'}
      </button>
      <button
        type="button" className="btn btn-secondary btn-sm" aria-pressed={compared}
        disabled={!compared && tools.comparisonFull}
        title={!compared && tools.comparisonFull ? 'Remove a station to compare another (limit 3)' : undefined}
        aria-label={`${compared ? 'Remove' : 'Add'} ${station.name} ${compared ? 'from' : 'to'} comparison`}
        onClick={(event) => { event.stopPropagation(); tools.toggleCompare(station.id) }}
      >
        <GitCompareArrows size={16} aria-hidden="true" />{compared ? 'Added' : 'Compare'}
      </button>
    </div>
  )
}

export default StationActions
