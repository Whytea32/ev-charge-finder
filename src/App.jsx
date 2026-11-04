import { Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import ScrollToHash from './components/ScrollToHash.jsx'
import Home from './pages/Home.jsx'
import StationDetail from './pages/StationDetail.jsx'
import { useDiscoveryState } from './hooks/useDiscoveryState.js'
import { useStationTools } from './hooks/useStationTools.js'
import stations from './data/stations.json'
import Calculator from './pages/Calculator.jsx'
import Compare from './pages/Compare.jsx'
import CompareTray from './components/CompareTray.jsx'
import { PUNE_REFERENCE } from './utils/distance.js'

function App() {
  const discovery = useDiscoveryState()
  const tools = useStationTools(stations)

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <ScrollToHash />
      <Navbar onShowFavorites={() => discovery.setFavoritesOnly(true)} favoriteCount={tools.favoriteIds.length} compareCount={tools.compareIds.length} />
      {tools.storageError && <p className="container demo-note" role="status">{tools.storageError}</p>}
      <CompareTray stations={stations} tools={tools} />
      <main id="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home discovery={discovery} tools={tools} />} />
          <Route path="/station/:id" element={<StationDetail tools={tools} />} />
          <Route path="/calculator" element={<Calculator />} />
          <Route path="/compare" element={<Compare
            stations={stations} tools={tools}
            referenceLocation={discovery.referenceMode === 'pune' ? PUNE_REFERENCE : discovery.location}
            referenceLabel={discovery.referenceMode === 'pune' ? 'Pune centre (demo reference)' : 'your location'}
          />} />
        </Routes>
      </main>
    </>
  )
}

export default App
