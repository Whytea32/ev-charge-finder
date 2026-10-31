import { CircleAlert, Info, LocateFixed, Search } from 'lucide-react'
import PowerFilter from './PowerFilter.jsx'
import { scrollToId } from '../utils/scroll.js'
import './Hero.css'

function Hero({
  searchQuery,
  onSearchChange,
  selectedPower,
  onPowerChange,
  powerCounts,
  hasLocation,
  locating,
  onUseLocation,
  locationError,
}) {
  // Results already update as you type, so "Search" jumps to them
  function handleSubmit(event) {
    event.preventDefault()
    scrollToId('stations')
  }

  return (
    <section className="hero on-dark" aria-labelledby="hero-title">
      <div className="container hero-inner">
        <div className="hero-copy">
          <h1 id="hero-title" className="hero-title">
            Find the right charger for your trip
          </h1>
          <p className="hero-lead">
            Filter charging stations by rated power, then compare price, connector and distance
            before you set off.
          </p>
        </div>

        <form className="hero-search" role="search" onSubmit={handleSubmit}>
          <div className="search-field">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search stations by name or area"
              placeholder="Station name or area, e.g. Baner"
              autoComplete="off"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-light btn-lg">
            Search
          </button>
          <button
            type="button"
            className="btn btn-on-dark btn-lg"
            onClick={onUseLocation}
            disabled={locating}
            aria-busy={locating}
          >
            <LocateFixed size={18} aria-hidden="true" />
            {locating ? 'Locating…' : hasLocation ? 'Update location' : 'Near me'}
          </button>
        </form>

        {locationError && (
          <p className="hero-alert" role="alert">
            <CircleAlert size={18} aria-hidden="true" />
            {locationError}
          </p>
        )}

        <PowerFilter selected={selectedPower} onChange={onPowerChange} counts={powerCounts} />

        <p className="hero-note">
          <Info size={16} aria-hidden="true" />
          Rated power is a charger&rsquo;s maximum output. Your vehicle may charge more slowly.
        </p>
      </div>
    </section>
  )
}

export default Hero
