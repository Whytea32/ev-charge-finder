import { getDistanceKm } from './distance.js'

export const FAVORITES_KEY = 'ev-charge-finder:favorites:v1'
export const COMPARE_LIMIT = 3

export function normalizeStationIds(value, validIds, limit = Infinity) {
  if (!Array.isArray(value)) return []
  const valid = new Set(validIds)
  return [...new Set(value.filter((id) => (Number.isSafeInteger(id) || (typeof id === 'string' && id.trim() !== '')) && valid.has(id)))].slice(0, limit)
}

export function toggleStationId(ids, id, validIds, limit = Infinity) {
  const clean = normalizeStationIds(ids, validIds, limit)
  if (!validIds.includes(id)) return clean
  return clean.includes(id) ? clean.filter((item) => item !== id) :
    clean.length < limit ? [...clean, id] : clean
}

export function loadFavorites(storage, validIds, preserveUnresolved = false) {
  try {
    const raw = storage.getItem(FAVORITES_KEY)
    const value = raw ? JSON.parse(raw) : []
    const safeUnresolved = preserveUnresolved && Array.isArray(value) ? value.filter((id) => {
      if (typeof id === 'number') return Number.isSafeInteger(id) && id > 0
      if (typeof id !== 'string' || id !== id.trim() || !id || id.length > 256 || [...id].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) return false
      try { encodeURIComponent(id); return true } catch { return false }
    }) : []
    return { ids: normalizeStationIds(value, [...new Set([...validIds, ...safeUnresolved])]), error: '' }
  } catch {
    return { ids: [], error: 'Saved favorites could not be read. You can still save stations for this visit.' }
  }
}

export function storeFavorites(storage, ids) {
  try {
    storage.setItem(FAVORITES_KEY, JSON.stringify(ids))
    return ''
  } catch {
    return 'Browser storage is unavailable. Favorites will last for this visit only.'
  }
}

// Recommendations use unfiltered demo data and straight-line distance.
export function getNearbyStations(station, stations, limit = 3) {
  return stations.filter((other) => other.id !== station.id)
    .map((other) => ({ ...other, distanceKm: getDistanceKm(station, other) }))
    .filter((other) => Number.isFinite(other.distanceKm))
    .sort((a, b) => a.distanceKm - b.distanceKm || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }))
    .slice(0, limit)
}
