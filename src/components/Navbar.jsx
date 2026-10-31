import { Link, useLocation } from 'react-router-dom'
import { MapPin, Zap } from 'lucide-react'
import { scrollToId } from '../utils/scroll.js'
import './Navbar.css'

function Navbar() {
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

        <Link
          to="/#stations"
          className="btn btn-on-dark btn-sm"
          aria-label="Find chargers"
          onClick={handleFindClick}
        >
          <MapPin size={16} aria-hidden="true" />
          <span className="nav-label">Find chargers</span>
        </Link>
      </div>
    </header>
  )
}

export default Navbar
