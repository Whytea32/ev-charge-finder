import { getDistanceKm } from './distance.js'

export const FAVORITES_KEY = 'ev-charge-finder:favorites:v1'
export const COMPARE_LIMIT = 3

export function normalizeStationIds(value, validIds, limit = Infinity) {
  if (!Array.isArray(value)) return []
  const valid = new Set(validIds)
  return [...new Set(value.filter((id) => Number.isSafeInteger(id) && valid.has(id)))].slice(0, limit)
}

export function toggleStationId(ids, id, validIds, limit = Infinity) {
  const clean = normalizeStationIds(ids, validIds, limit)
  if (!validIds.includes(id)) return clean
  return clean.includes(id) ? clean.filter((item) => item !== id) :
    clean.length < limit ? [...clean, id] : clean
}

export function loadFavorites(storage, validIds) {
  try {
    const raw = storage.getItem(FAVORITES_KEY)
    return { ids: normalizeStationIds(raw ? JSON.parse(raw) : [], validIds), error: '' }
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
    .sort((a, b) => a.distanceKm - b.distanceKm || a.id - b.id)
    .slice(0, limit)
}
