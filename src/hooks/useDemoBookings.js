import { useCallback, useEffect, useRef, useState } from 'react'
import { BOOKINGS_KEY, cancelDemoBooking, createDemoBooking, loadBookings } from '../utils/bookingStorage.js'

export function useDemoBookings(stations) {
  const read = useCallback(() => {
    try { return loadBookings(window.localStorage, stations) }
    catch { return { bookings: [], ready: false, warning: '', error: 'Browser storage is unavailable. Demo bookings cannot be saved. Enable storage and retry.' } }
  }, [stations])
  const [snapshot, setSnapshot] = useState(read)
  const [pending, setPending] = useState(false)
  const busy = useRef(false)

  const apply = useCallback((next) => {
    setSnapshot((previous) => next.ready ? next : { ...previous, ready: false, error: next.error })
  }, [])
  const refresh = useCallback(() => apply(read()), [apply, read])

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === BOOKINGS_KEY || event.key === null) refresh()
    }
    const onVisibility = () => { if (!document.hidden) refresh() }
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh])

  async function run(operation) {
    if (busy.current) return { ok: false, errors: { form: 'A booking change is already being saved. Please wait.' } }
    busy.current = true
    setPending(true)
    try {
      // Fresh storage reads, conflict checks and writes all occur inside this
      // same-origin lock when the browser supports it. No server reservation.
      const task = () => operation(window.localStorage)
      const result = globalThis.navigator?.locks?.request ?
        await navigator.locks.request(BOOKINGS_KEY, task) : task()
      if (result.snapshot) apply(result.snapshot)
      return result
    } catch {
      const next = read()
      const error = 'The demo booking could not be saved. Check browser storage and retry.'
      apply({ ...next, error })
      return { ok: false, errors: { form: error } }
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return {
    ...snapshot, pending, refresh,
    create: (draft) => run((storage) => createDemoBooking(storage, stations, draft)),
    cancel: (id) => run((storage) => cancelDemoBooking(storage, stations, id)),
  }
}
