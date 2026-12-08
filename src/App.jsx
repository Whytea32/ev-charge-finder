import { Routes, Route } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import Navbar from './components/Navbar.jsx'
import ScrollToHash from './components/ScrollToHash.jsx'
import Home from './pages/Home.jsx'
import StationDetail from './pages/StationDetail.jsx'
import { useDiscoveryState } from './hooks/useDiscoveryState.js'
import { useStationTools } from './hooks/useStationTools.js'
import { useStationCatalog } from './hooks/useStationCatalog.jsx'
import Compare from './pages/Compare.jsx'
import CompareTray from './components/CompareTray.jsx'
import { PUNE_REFERENCE } from './utils/distance.js'
import { useDemoBookings } from './hooks/useDemoBookings.js'

const Calculator = lazy(() => import('./pages/Calculator.jsx'))
const Booking = lazy(() => import('./pages/Booking.jsx'))
const MyBookings = lazy(() => import('./pages/MyBookings.jsx'))
const BookingCenter = lazy(() => import('./pages/BookingCenter.jsx'))
const RequestSlot = lazy(() => import('./pages/RequestSlot.jsx'))
const AccountPage = lazy(() => import('./pages/Account.jsx'))
const AdminPage = lazy(() => import('./pages/Admin.jsx'))

function App() {
  const discovery = useDiscoveryState()
  const { knownStations } = useStationCatalog()
  const tools = useStationTools(knownStations)
  const bookings = useDemoBookings(knownStations)

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <ScrollToHash />
      <Navbar onShowFavorites={() => discovery.setFavoritesOnly(true)} onShowDiscovery={() => { discovery.setFavoritesOnly(false); discovery.setSelectedPower('fast') }} favoriteCount={tools.favoriteIds.length} compareCount={tools.compareIds.length} />
      {tools.storageError && <p className="container demo-note" role="status">{tools.storageError}</p>}
      <CompareTray stations={knownStations} tools={tools} />
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<section className="container page" role="status">Loading page…</section>}>
        <Routes>
          <Route path="/" element={<Home discovery={discovery} tools={tools} />} />
          <Route path="/station/:id" element={<StationDetail tools={tools} />} />
          <Route path="/calculator" element={<Calculator />} />
          <Route path="/booking" element={<Booking manager={bookings} />} />
          <Route path="/bookings" element={<BookingCenter demoCount={bookings.bookings.length} />} />
          <Route path="/demo-bookings" element={<MyBookings manager={bookings} />} />
          <Route path="/reserve" element={<RequestSlot />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/compare" element={<Compare
            stations={knownStations} tools={tools}
            referenceLocation={discovery.referenceMode === 'pune' ? PUNE_REFERENCE : discovery.location}
            referenceLabel={discovery.referenceMode === 'pune' ? 'Pune centre (demo reference)' : 'your location'}
          />} />
          <Route path="*" element={<section className="container page empty-state"><h1>Page not found</h1><a className="btn btn-primary" href="/">Find charging stations</a></section>} />
        </Routes>
        </Suspense>
      </main>
    </>
  )
}

export default App
