import { getDistanceKm, isValidLocation } from './distance.js'

export function getNearbyPicks(stations, location, { maxDistanceKm = 50, limit = 3 } = {}) {
  if (!isValidLocation(location) || !Number.isFinite(maxDistanceKm) || maxDistanceKm < 0 || !Number.isSafeInteger(limit) || limit < 1) return []
  return stations.filter((station) => !station.isDemoData && !station.archived && isValidLocation(station))
    .map((station) => ({ ...station, distanceKm: getDistanceKm(location, station) }))
    .filter((station) => station.distanceKm <= maxDistanceKm)
    .sort((a, b) => a.distanceKm - b.distanceKm || String(a.id).localeCompare(String(b.id)))
    .slice(0, limit)
}

export function readDevicePosition(position) {
  const lat = position?.coords?.latitude, lng = position?.coords?.longitude
  if (!isValidLocation({ lat, lng })) return null
  const accuracy = position.coords.accuracy
  return { lat, lng, accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null, observedAt: Number.isFinite(position.timestamp) ? position.timestamp : null }
}
