import { useState } from 'react'
import { useGeolocation } from './useGeolocation.js'

// App owns this state so visiting a station doesn't reset discovery. Keep
// location in memory only; a page refresh starts a new discovery session.
export function useDiscoveryState() {
  const [selectedPower, setSelectedPower] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedConnector, setSelectedConnector] = useState('all')
  const [availableOnly, setAvailableOnly] = useState(false)
  const [maxPrice, setMaxPrice] = useState('')
  const [radiusKm, setRadiusKm] = useState('all')
  const [referenceMode, setReferenceMode] = useState('device')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [sortBy, setSortBy] = useState('default')
  const [selectedId, setSelectedId] = useState(null)
  const [mobileView, setMobileView] = useState('list')
  const geolocation = useGeolocation()

  return {
    selectedPower,
    setSelectedPower,
    searchQuery,
    setSearchQuery,
    selectedConnector,
    setSelectedConnector,
    availableOnly,
    setAvailableOnly,
    maxPrice,
    setMaxPrice,
    radiusKm,
    setRadiusKm,
    referenceMode,
    setReferenceMode,
    favoritesOnly,
    setFavoritesOnly,
    sortBy,
    setSortBy,
    selectedId,
    setSelectedId,
    mobileView,
    setMobileView,
    ...geolocation,
  }
}
