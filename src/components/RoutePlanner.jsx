import { useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, LocateFixed, Route, Search, X } from 'lucide-react'
import { routeServices } from '../utils/routeServices.js'
import './RoutePlanner.css'

function PlaceSearch({ label, placeholder, value, onChange }) {
  const inputId = useId()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const pending = useRef(null)
  useEffect(() => () => pending.current?.abort(), [])
  useEffect(() => { if (value) pending.current?.abort() }, [value])
  function edit(text) {
    pending.current?.abort()
    setQuery(text); onChange(null); setResults(null); setError(''); setLoading(false)
  }
  async function search(event) {
    event.preventDefault()
    if (value || loading || query.trim().length < 3) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setLoading(true); setError(''); setResults(null)
    try {
      const matches = await routeServices.searchPlaces(query, controller.signal)
      if (!controller.signal.aborted) setResults(matches)
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message || 'Place search failed. Try again.')
    } finally { if (!controller.signal.aborted) setLoading(false) }
  }
  return (
    <div className="route-place">
      <form onSubmit={search} aria-busy={loading}>
        <label htmlFor={inputId}>{label}</label><div className="route-input"><input id={inputId} type="search" autoComplete="off" maxLength={150} placeholder={placeholder} value={value?.label ?? query} onChange={(event) => edit(event.target.value)} /><button className="icon-button" type="submit" disabled={loading || Boolean(value) || query.trim().length < 3} aria-label={`Search ${label.toLowerCase()}`}><Search size={18} aria-hidden="true" /></button></div>
      </form>
      {value && <span className="route-place-selected">Selected · edit to change</span>}
      {!value && loading && <p role="status">Searching places…</p>}
      {!value && error && <p className="route-error" role="alert">{error}</p>}
      {!value && results && <div className="route-place-results" aria-live="polite">{results.length ? <><p>Choose your {label.toLowerCase()}:</p><ul>{results.map((place) => <li key={`${place.lat},${place.lng}`}><button type="button" onClick={() => { pending.current?.abort(); onChange(place); setResults(null); setError('') }}>{place.label}<ArrowRight size={16} aria-hidden="true" /></button></li>)}</ul></> : <p>No places found in India. Try a nearby landmark and include the city.</p>}</div>}
    </div>
  )
}

export default function RoutePlanner({ planner: p, discovery: d, count, onActivate }) {
  const [resetKey, setResetKey] = useState(0)
  const active = Boolean(p.route)
  function choose(setter, place) { setter(place); if (place) onActivate() }
  function clear() { p.clear(); setResetKey((key) => key + 1); d.setSelectedId(null) }
  return (
    <section className={`route-planner${active ? ' has-route' : ''}`} aria-label="Route planner">
      <div className="route-planner-heading">
        <button className="route-toggle" type="button" aria-expanded={p.open} aria-controls="route-planner-fields" onClick={() => p.setOpen(!p.open)}><span className="route-symbol"><Route size={20} aria-hidden="true" /></span><span><strong>{active ? 'Your charging route' : 'Find chargers on your route'}</strong><small>{active ? `${p.route.distanceKm.toFixed(1)} km · about ${Math.ceil(p.route.durationMinutes)} min · ${count} matching stops` : 'Choose a destination. Discover charging stops along the way.'}</small></span><span className="route-toggle-label">{p.open ? 'Hide' : active ? 'Edit trip' : 'Plan a route'} <ArrowRight size={16} aria-hidden="true" /></span></button>
        {(p.origin || p.destination) && <button type="button" className="icon-button" onClick={clear} aria-label="Clear route"><X size={18} aria-hidden="true" /></button>}
      </div>
      {p.open && <div id="route-planner-fields" className="route-planner-fields">
        <p className="route-privacy">Place searches go to Photon (Komoot); selected trip coordinates go to the FOSSGIS routing service. Your trip stays in memory in this app and clears on reload.</p>
        <div className="route-fields-grid" key={resetKey}>
          <div><PlaceSearch label="Start point" placeholder="e.g. Dadar, Mumbai" value={p.origin} onChange={(place) => choose(p.setOrigin, place)} /><button className="text-button route-gps" type="button" disabled={d.loading} onClick={() => d.requestLocation((point) => { if (point) choose(p.setOrigin, { ...point, label: 'My current location' }) })}><LocateFixed size={15} aria-hidden="true" />{d.loading ? 'Finding your location…' : 'Use my location as start'}</button></div>
          <PlaceSearch label="Destination" placeholder="e.g. Pune, Maharashtra" value={p.destination} onChange={(place) => choose(p.setDestination, place)} />
          <label className="route-corridor">Charger search corridor<select value={p.corridorKm} onChange={(event) => p.setCorridorKm(Number(event.target.value))}>{[1, 2, 5].map((km) => <option key={km} value={km}>Within {km} km of route</option>)}</select><small>Straight-line proximity, not driving detour.</small></label>
        </div>
        {!p.origin && <p className="route-help">Search for a start point or use your location, then search for and select a destination. The route loads automatically.</p>}
      </div>}
      {p.loading && <p className="route-feedback" role="status">Finding your driving route and charging stops…</p>}
      {p.error && <p className="route-feedback route-error" role="alert">{p.error} <button className="text-button" type="button" onClick={p.retry}>Retry route</button></p>}
      {active && <><div className="route-summary" role="status"><strong>{p.route.origin.label} → {p.route.destination.label}</strong><span>{count} matching locations within {p.corridorKm} km of the route. {count === 0 ? 'Try a wider corridor or fewer filters. ' : ''}Catalogue coverage: Maharashtra source listings; some stations may be missing. Times exclude live traffic; charger occupancy is unknown.</span></div><a className="route-directions text-button" href={`https://www.google.com/maps/dir/?api=1&origin=${p.route.origin.lat},${p.route.origin.lng}&destination=${p.route.destination.lat},${p.route.destination.lng}&travelmode=driving`} target="_blank" rel="noreferrer">Open trip directions on Google Maps<span className="visually-hidden"> (opens in a new tab; Google may choose a different route)</span> <ArrowRight size={14} aria-hidden="true" /></a></>}
      {(p.open || active) && <p className="route-attribution">Search: <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon / Komoot</a> · Routes: <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">OSRM / FOSSGIS</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a>. Public services may be unavailable.</p>}
    </section>
  )
}
