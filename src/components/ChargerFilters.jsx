import './ChargerFilters.css'

function ChargerFilters({
  connectors,
  selectedConnector,
  onConnectorChange,
  availableOnly,
  onAvailableChange,
  maxPrice,
  onMaxPriceChange,
  radiusKm,
  onRadiusChange,
  hasLocation,
  hasDeviceLocation,
  referenceMode,
  onReferenceChange,
  favoritesOnly,
  onFavoritesChange,
  favoriteCount,
}) {
  return (
    <fieldset className="charger-filters" aria-describedby="charger-filters-note">
      <legend>Refine your search</legend>
      <div className="charger-filter-controls">
        <label className="availability-toggle">
          <input type="checkbox" checked={favoritesOnly} onChange={(event) => onFavoritesChange(event.target.checked)} />
          <span>Saved stations only ({favoriteCount})</span>
        </label>
        <label className="field-select connector-select">
          <span>Connector</span>
          <select
            value={selectedConnector}
            onChange={(event) => onConnectorChange(event.target.value)}
          >
            <option value="all">All connectors</option>
            {connectors.map((connector) => (
              <option key={connector} value={connector}>
                {connector}
              </option>
            ))}
          </select>
        </label>
        <label className="field-select">
          <span>Max ₹/kWh</span>
          <input
            type="number" min="0" step="any" placeholder="Any price"
            value={maxPrice}
            onChange={(event) => onMaxPriceChange(event.target.value)}
            aria-invalid={maxPrice !== '' && (!Number.isFinite(Number(maxPrice)) || Number(maxPrice) < 0)}
          />
        </label>
        <label className="field-select">
          <span>Distance from</span>
          <select value={referenceMode} onChange={(event) => onReferenceChange(event.target.value)}>
            <option value="device" disabled={!hasDeviceLocation}>
              {hasDeviceLocation ? 'My location' : 'My location (use Near me)'}
            </option>
            <option value="pune">Pune centre (demo reference)</option>
          </select>
        </label>
        <label className="field-select">
          <span>Radius</span>
          <select
            value={hasLocation ? radiusKm : 'all'} disabled={!hasLocation}
            onChange={(event) => onRadiusChange(event.target.value)}
          >
            <option value="all">All distances</option>
            {[5, 10, 25, 50].map((km) => <option key={km} value={km}>{km} km</option>)}
          </select>
        </label>
        <label className="availability-toggle">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(event) => onAvailableChange(event.target.checked)}
          />
          <span>Available chargers only <small>(demo)</small></span>
        </label>
      </div>
      <p id="charger-filters-note" className="charger-filter-note">
        Power, connector, price and availability apply to the same charger. Prices and status are sample data.
        {!hasLocation && ' Use Near me or select Pune centre to enable radius filtering.'}
        {maxPrice !== '' && Number(maxPrice) < 0 && ' Enter a non-negative maximum price.'}
      </p>
    </fieldset>
  )
}

export default ChargerFilters
