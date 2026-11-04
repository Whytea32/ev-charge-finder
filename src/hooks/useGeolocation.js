import { useState } from 'react'
import { isValidLocation } from '../utils/distance.js'

// What to tell the user for each way finding their location can fail
const MESSAGES = {
  denied:
    'Location access is blocked. Allow location for this site in your browser settings, then choose Near me again.',
  unavailable:
    "We couldn't work out where you are. Check your connection or GPS, then try again.",
  timeout: 'Finding your location took too long. Try again.',
  unsupported: "This browser doesn't support location.",
}

// GeolocationPositionError codes: 1 = permission denied, 2 = unavailable, 3 = timeout
const CODE_TO_MESSAGE = { 1: MESSAGES.denied, 2: MESSAGES.unavailable, 3: MESSAGES.timeout }

export function useGeolocation() {
  const [location, setLocation] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function requestLocation(onSuccess) {
    if (!navigator.geolocation) {
      setError(MESSAGES.unsupported)
      return
    }
    setLoading(true)
    setError('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        if (!isValidLocation(next)) {
          setError(MESSAGES.unavailable)
          setLoading(false)
          return
        }
        setLocation(next)
        setLoading(false)
        onSuccess?.()
      },
      (err) => {
        setError(CODE_TO_MESSAGE[err.code] ?? MESSAGES.unavailable)
        setLoading(false)
      },
      { timeout: 10000 },
    )
  }

  return { location, error, loading, requestLocation }
}
