import { Link, useLocation } from 'react-router-dom'
import { CalendarDays, Calculator, GitCompareArrows, Heart, MapPin, UserRound, Zap } from 'lucide-react'
import { useAccount } from '../hooks/useAccount.jsx'
import { scrollToId } from '../utils/scroll.js'
import './Navbar.css'

function Navbar({ onShowFavorites, onShowDiscovery, favoriteCount, compareCount }) {
  const { pathname } = useLocation()
  const account = useAccount()
  const onHome = pathname === '/'

  // Already on the home page: scroll instead of navigating to the same URL
  function handleLogoClick() {
    onShowDiscovery?.()
    if (onHome) window.scrollTo({ top: 0 })
  }
  function handleFindClick(event) {
    onShowDiscovery?.()
    scrollToStations(event)
  }
  function scrollToStations(event) {
    if (onHome) {
      event.preventDefault()
      scrollToId('stations')
    }
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" aria-label="Volt Grid home" onClick={handleLogoClick}>
          <span className="brand-mark">
            <Zap size={18} strokeWidth={2.5} aria-hidden="true" />
          </span>
          <span className="brand-name">Volt Grid</span>
        </Link>

        <nav className="navbar-links" aria-label="Main navigation">
        <Link to="/bookings" className="btn btn-on-dark btn-sm" aria-label="My Bookings" aria-current={pathname === '/bookings' ? 'page' : undefined}>
          <CalendarDays size={16} aria-hidden="true" /><span className="nav-label">My Bookings</span>
        </Link>
        <Link to="/#stations" className="btn btn-on-dark btn-sm" aria-label={`Favorites (${favoriteCount})`}
          onClick={(event) => { onShowFavorites(); scrollToStations(event) }}>
          <Heart size={16} aria-hidden="true" /><span className="nav-label">Saved ({favoriteCount})</span>
        </Link>
        <Link to="/calculator" className="btn btn-on-dark btn-sm nav-secondary" aria-label="Charging calculator">
          <Calculator size={16} aria-hidden="true" /><span className="nav-label">Calculator</span>
        </Link>
        <Link to="/compare" className="btn btn-on-dark btn-sm nav-secondary" aria-label={`Compare stations (${compareCount})`}>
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
        <details className="nav-account" onKeyDown={(event)=>{if(event.key==='Escape')event.currentTarget.removeAttribute('open')}}>
          <summary className="btn btn-on-dark btn-sm" aria-label="Account menu"><UserRound size={16} aria-hidden="true"/><span className="nav-label">Account</span></summary>
          <div className="nav-account-links" onClick={(event)=>{if(event.target.closest('a'))event.currentTarget.closest('details').removeAttribute('open')}}>
            <Link to="/account">{account.user?'Your account':'Sign in'}</Link>
            <Link className="mobile-account-entry" to="/calculator">Charging calculator</Link>
            <Link className="mobile-account-entry" to="/compare">Compare stations ({compareCount})</Link>
            {account.admin&&<Link to="/admin">Admin panel</Link>}
          </div>
        </details>
        </nav>
      </div>
    </header>
  )
}

export default Navbar
