import { useMemo, useRef, useState } from 'react'
import { COMPARE_LIMIT, loadFavorites, storeFavorites, toggleStationId } from '../utils/stationTools.js'

export function useStationTools(stations) {
  const validIds = useMemo(() => stations.map((station) => station.id), [stations])
  const [saved, setSaved] = useState(() => {
    try { return loadFavorites(window.localStorage, validIds) }
    catch { return { ids: [], error: 'Browser storage is unavailable. Favorites will last for this visit only.' } }
  })
  const latestFavorites = useRef(saved.ids)
  const [compareIds, setCompareIds] = useState([])

  function toggleFavorite(id) {
    const ids = toggleStationId(latestFavorites.current, id, validIds)
    latestFavorites.current = ids
    let error
    try { error = storeFavorites(window.localStorage, ids) }
    catch { error = 'Browser storage is unavailable. Favorites will last for this visit only.' }
    setSaved({ ids, error })
  }

  return {
    favoriteIds: saved.ids,
    compareIds,
    storageError: saved.error,
    comparisonFull: compareIds.length >= COMPARE_LIMIT,
    toggleFavorite,
    toggleCompare: (id) => setCompareIds((ids) => toggleStationId(ids, id, validIds, COMPARE_LIMIT)),
    clearComparison: () => setCompareIds([]),
  }
}
