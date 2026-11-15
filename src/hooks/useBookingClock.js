import { useEffect, useState } from 'react'

// Refresh slot/status labels as time passes and after returning to the tab.
// Every save/cancellation still validates against a fresh Date.now().
export function useBookingClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const onVisibility = () => { if (!document.hidden) update() }
    const timer = window.setInterval(update, 30_000)
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
  return now
}
