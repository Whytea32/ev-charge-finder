import { Link, useLocation } from 'react-router-dom'
import { Calculator, GitCompareArrows, Heart, MapPin, Zap } from 'lucide-react'
import { scrollToId } from '../utils/scroll.js'
import './Navbar.css'

function Navbar({ onShowFavorites, favoriteCount, compareCount }) {
  const { pathname } = useLocation()
  const onHome = pathname === '/'

  // Already on the home page: scroll instead of navigating to the same URL
  function handleLogoClick() {
    if (onHome) window.scrollTo({ top: 0 })
  }
  function handleFindClick(event) {
    if (onHome) {
      event.preventDefault()
      scrollToId('stations')
    }
  }

  return (
    <header className="navbar on-dark">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={handleLogoClick}>
          <span className="brand-mark">
            <Zap size={18} strokeWidth={2.5} aria-hidden="true" />
          </span>
          <span className="brand-name">EV Charge Finder</span>
        </Link>

        <nav className="navbar-links" aria-label="Main navigation">
        <Link to="/#stations" className="btn btn-on-dark btn-sm" aria-label={`Favorites (${favoriteCount})`}
          onClick={(event) => { onShowFavorites(); handleFindClick(event) }}>
          <Heart size={16} aria-hidden="true" /><span className="nav-label">Saved ({favoriteCount})</span>
        </Link>
        <Link to="/calculator" className="btn btn-on-dark btn-sm" aria-label="Charging calculator">
          <Calculator size={16} aria-hidden="true" /><span className="nav-label">Calculator</span>
        </Link>
        <Link to="/compare" className="btn btn-on-dark btn-sm" aria-label={`Compare stations (${compareCount})`}>
          <GitCompareArrows size={16} aria-hidden="true" /><span className="nav-label">Compare ({compareCount})</span>
        </Link>
        <Link
          to="/#stations"
          className="btn btn-on-dark btn-sm"
          aria-label="Find chargers"
          onClick={handleFindClick}
        >
          <MapPin size={16} aria-hidden="true" />
          <span className="nav-label">Find chargers</span>
        </Link>
        </nav>
      </div>
    </header>
  )
}

export default Navbar
