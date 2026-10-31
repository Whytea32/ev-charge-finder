import './ResultsBar.css'

// Title, result count, sort and "Clear filters" above the map and station list
function ResultsBar({
  count,
  total,
  hasActiveFilters,
  onClearFilters,
  sortBy,
  onSortChange,
  hasLocation,
}) {
  const countLabel = hasActiveFilters
    ? `${count} of ${total} stations match`
    : `${count} ${count === 1 ? 'station' : 'stations'} found`

  return (
    <div className="results-bar">
      <div>
        <h2 className="results-title">Charging stations</h2>
        <p className="results-count" aria-live="polite">
          {countLabel}
        </p>
      </div>

      <div className="results-actions">
        <label className="field-select">
          <span>Sort by</span>
          <select value={sortBy} onChange={(event) => onSortChange(event.target.value)}>
            <option value="default">Default</option>
            {hasLocation && <option value="distance">Nearest first</option>}
            <option value="price">Price: low to high</option>
            <option value="rating">Rating: high to low</option>
            <option value="power">Power: high to low</option>
          </select>
        </label>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onClearFilters}
          disabled={!hasActiveFilters}
        >
          Clear filters
        </button>
      </div>
    </div>
  )
}

export default ResultsBar
