import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// Global styles first: component stylesheets are imported by App below, and must
// come after these in the final CSS so a component rule can override a base rule
import './styles/tokens.css'
import './styles/base.css'
import App from './App.jsx'
import { StationCatalogProvider } from './hooks/useStationCatalog.jsx'
import './styles/refinement.css'
import AppErrorBoundary from './components/AppErrorBoundary.jsx'
import { AccountProvider } from './hooks/useAccount.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AppErrorBoundary><AccountProvider><StationCatalogProvider><App /></StationCatalogProvider></AccountProvider></AppErrorBoundary>
    </BrowserRouter>
  </StrictMode>,
)
