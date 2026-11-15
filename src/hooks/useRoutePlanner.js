import { useEffect, useState } from 'react'
import { routeServices } from '../utils/routeServices.js'

// Owned by App's discovery state: details/back retains the trip; refresh clears it.
export function useRoutePlanner() {
  const [open, setOpen] = useState(false)
  const [origin, setOrigin] = useState(null)
  const [destination, setDestination] = useState(null)
  const [corridorKm, setCorridorKm] = useState(2)
  const [outcome, setOutcome] = useState(null)
  const [attempt, setAttempt] = useState(0)
  // Never display a previous route against newly edited trip endpoints.
  const settled = outcome?.origin === origin && outcome?.destination === destination && outcome?.attempt === attempt
  const route = settled ? outcome.route : null
  const error = settled ? outcome.error : ''
  const loading = Boolean(origin && destination && !settled)
  useEffect(() => {
    if (!origin || !destination) return
    const controller = new AbortController()
    routeServices.getRoute(origin, destination, controller.signal).then((value) => {
      if (!controller.signal.aborted) setOutcome({ origin, destination, attempt, route: value, error: '' })
    }).catch((failure) => {
      if (!controller.signal.aborted) setOutcome({ origin, destination, attempt, route: null, error: failure.message || 'Could not plan this route. Try again.' })
    })
    return () => controller.abort()
  }, [origin, destination, attempt])
  function clear() { setOrigin(null); setDestination(null); setOutcome(null) }
  return { open, setOpen, origin, setOrigin, destination, setDestination, corridorKm, setCorridorKm, route, error, loading,
    retry: () => setAttempt((value) => value + 1), clear }
}
