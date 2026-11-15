import { useCallback, useEffect, useRef, useState } from 'react'
import { readDevicePosition } from '../utils/nearbyDiscovery.js'

const messages = { 1: 'Location access is blocked. Allow it in your browser settings, then choose Near me again.', 2: 'Your location is unavailable. Check GPS and try again.', 3: 'Finding your location took too long. Try again.' }
export function useGeolocation() {
  const [location, setLocation] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [travelling, setTravelling] = useState(false)
  const lastUpdate = useRef(0)
  const mounted = useRef(true)
  const accept = useCallback((position, force = false) => {
    if (!mounted.current) return false
    const next = readDevicePosition(position)
    if (!next) { setError(messages[2]); setLoading(false); return false }
    if (!force && Date.now() - lastUpdate.current < 15000) return false
    lastUpdate.current = Date.now()
    setLocation(next); setError(''); setLoading(false)
    return true
  }, [])
  const requestLocation = useCallback((onSuccess) => {
    if (!navigator.geolocation) { setError('This browser does not support location.'); return }
    setLoading(true); setError('')
    navigator.geolocation.getCurrentPosition((position) => { if (accept(position, true)) onSuccess?.(readDevicePosition(position)) }, (failure) => {
      if (!mounted.current) return
      setError(messages[failure.code] || messages[2]); setLoading(false)
    }, { timeout: 10000, maximumAge: 30000, enableHighAccuracy: false })
  }, [accept])
  useEffect(() => {
    mounted.current = true
    navigator.permissions?.query({ name: 'geolocation' }).then((permission) => {
      if (mounted.current && permission.state === 'granted') requestLocation()
    }).catch(() => {})
    return () => { mounted.current = false }
  }, [requestLocation])
  useEffect(() => {
    if (!travelling || !navigator.geolocation) return
    let watch
    const stop = () => { if (watch !== undefined) navigator.geolocation.clearWatch(watch); watch = undefined }
    const start = () => {
      stop()
      if (document.hidden) return
      watch = navigator.geolocation.watchPosition((position) => accept(position), (failure) => {
        setError(messages[failure.code] || messages[2])
        if (failure.code === 1) setTravelling(false)
      }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 })
    }
    start(); document.addEventListener('visibilitychange', start)
    return () => { stop(); document.removeEventListener('visibilitychange', start) }
  }, [travelling, accept])
  return { location, error, loading, requestLocation, travelling, setTravelling }
}
