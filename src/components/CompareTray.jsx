import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import './CompareTray.css'

function CompareTray({ stations, tools }) {
  if (!tools.compareIds.length) return null
  return (
    <aside className="comparison-tray" aria-label="Selected stations for comparison">
      <div className="container comparison-tray-inner">
        <span role="status">{tools.compareIds.length}/3 selected</span>
        <ul className="comparison-selections">
          {tools.compareIds.map((id) => {
            const station = stations.find((s) => s.id === id)
            return station && (
              <li key={id}>
                <button className="chip" type="button" onClick={() => tools.toggleCompare(id)} aria-label={`Remove ${station.name} from comparison`}>
                  {station.name}<X size={14} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
        <Link className="btn btn-primary btn-sm" to="/compare">View comparison</Link>
        <button className="btn btn-secondary btn-sm" type="button" onClick={tools.clearComparison}>Clear</button>
      </div>
    </aside>
  )
}

export default CompareTray
