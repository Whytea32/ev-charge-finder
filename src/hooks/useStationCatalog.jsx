import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getStations, getKnownStations, setPublishedStations, snapshotGeneratedAt } from '../data/stationRepository.js'

const Catalog = createContext(null)
export function StationCatalogProvider({ children }) {
  const [state, setState] = useState(() => ({ stations: getStations(), knownStations: getKnownStations(), status: 'loading', error: '', updatedAt: snapshotGeneratedAt }))
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const request = ++sequence.current
    setState((s) => ({ ...s, status: 'loading', error: '' }))
    try {
      const fetcher = import('../data/firebaseStations.js').then(({ fetchPublishedStations }) => fetchPublishedStations())
      let timer
      const records = await Promise.race([fetcher, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Connection timed out')), 12000) })]).finally(() => clearTimeout(timer))
      if (request !== sequence.current) return
      // An unexpectedly empty database should never silently erase the last good catalogue.
      if (!records.length && getStations().length) throw new Error('Cloud catalogue is empty')
      const stations = setPublishedStations(records)
      setState({ stations, knownStations: getKnownStations(), status: 'cloud', error: '', updatedAt: new Date().toISOString() })
    } catch {
      if (request !== sequence.current) return
      setState((s) => ({ ...s, status: s.stations.length ? 'snapshot' : 'error', error: 'Could not refresh station data. Showing the saved catalogue when available.' }))
    }
  }, [])
  useEffect(() => {
    let active = true
    queueMicrotask(() => { if (active) refresh() })
    const requests = sequence
    return () => { active = false; requests.current++ }
  }, [refresh])
  const value = useMemo(() => ({ ...state, refresh }), [state, refresh])
  return <Catalog.Provider value={value}>{children}</Catalog.Provider>
}

// This context module intentionally exports its matching hook.
// oxlint-disable-next-line react/only-export-components
export function useStationCatalog() {
  return useContext(Catalog) ?? { stations: getStations(), knownStations: getKnownStations(), status: 'snapshot', error: '', updatedAt: snapshotGeneratedAt, refresh() {} }
}
