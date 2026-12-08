import { useCallback, useEffect, useRef, useState } from 'react'
import { bookingError } from '../data/reservationStore.js'

export function useReservations({ ownerUid, adminUid, status = 'all', enabled }) {
  const key = `${ownerUid || adminUid || ''}:${status}`
  const sequence = useRef({ value: 0 })
  const [state, setState] = useState({ key: '', records: [], loading: false, error: '', hasMore: false, cursor: null })
  const load = useCallback(async (append = false, cursor = null) => {
    if (!enabled) return
    const request = ++sequence.current.value
    setState((s) => s.key === key ? { ...s, loading: true, error: '' } : { key, records: [], loading: true, error: '', hasMore: false, cursor: null })
    try {
      const { getReservationStore } = await import('../data/reservationClient.js')
      const result = await getReservationStore().listRequests({ ownerUid, status, cursor: append ? cursor : null })
      if (sequence.current.value !== request) return
      setState((s) => ({ ...result, key, loading: false, error: '', records: append && s.key === key ? [...new Map([...s.records, ...result.records].map(b=>[b.id,b])).values()] : result.records }))
    } catch (error) { if (sequence.current.value === request) setState((s) => ({ ...s, loading: false, error: bookingError(error) })) }
  }, [enabled, key, ownerUid, status])
  useEffect(() => {
    let alive = true
    const version = sequence.current
    queueMicrotask(() => { if (alive) load() })
    return () => { alive = false; version.value++ }
  }, [load])
  const current = enabled && state.key === key
  return { records: current ? state.records : [], loading: Boolean(enabled && (!current || state.loading)), error: current ? state.error : '',
    hasMore: current && state.hasMore, refresh: () => load(), loadMore: () => load(true, current ? state.cursor : null) }
}
