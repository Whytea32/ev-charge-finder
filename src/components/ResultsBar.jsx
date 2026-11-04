import { LocateFixed, X } from 'lucide-react'
import './ResultsBar.css'

function ResultsBar({ count, total, activeFilters = [], onClearFilters, sortBy, onSortChange, hasLocation, referenceLabel }) {
  return (
    <div className="results-bar">
      <div className="results-summary">
        <h2 className="results-title">Charging stations</h2>
        <p className="results-count" aria-live="polite">
          {activeFilters.length ? count + ' of ' + total + ' stations match' :
            count + (count === 1 ? ' station found' : ' stations found')}
        </p>
        {sortBy === 'power' && <p className="results-note">Sorted by the highest rated power among matching charger units.</p>}
        {activeFilters.length > 0 && (
          <ul className="filter-chips" aria-label="Active filters">
            {activeFilters.map(({ key, label, onClear }) => (
              <li key={key}>
                <button type="button" className="chip" onClick={onClear} aria-label={'Remove ' + label + ' filter'}>
                  {label}<X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {hasLocation && (
          <p className="results-note">
            <LocateFixed size={14} aria-hidden="true" />
            Straight-line distances from {referenceLabel}; road distances may differ.
          </p>
        )}
      </div>
      <div className="results-actions">
        <label className="field-select">
          <span>Sort by</span>
          <select value={sortBy} onChange={(event) => onSortChange(event.target.value)}>
            <option value="default">Default</option>
            <option value="distance" disabled={!hasLocation}>
              {hasLocation ? 'Nearest first' : 'Nearest first (choose location)'}
            </option>
            <option value="price">Price: low to high</option>
            <option value="rating">Demo rating: high to low</option>
            <option value="power">Power: high to low</option>
          </select>
        </label>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClearFilters} disabled={!activeFilters.length}>
          Reset filters
        </button>
      </div>
    </div>
  )
}

export default ResultsBar
