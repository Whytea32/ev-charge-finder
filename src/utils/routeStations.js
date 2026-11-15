import { getDistanceKm, isValidLocation } from './distance.js'

const radians = Math.PI / 180
const wrap = (lng) => ((lng + 540) % 360) - 180

// Project onto every road segment, rather than onto the straight line between
// the trip endpoints. The corridor is geometric proximity, not driving detour.
export function getStationsAlongRoute(stations, route, corridorKm = 2) {
  if (!Array.isArray(route?.points) || route.points.length < 2 ||
      !route.points.every(isValidLocation) || !Number.isFinite(corridorKm) || corridorKm < 0) return []
  let travelled = 0
  const segments = route.points.slice(1).map((b, i) => {
    const a = route.points[i]
    const length = getDistanceKm(a, b)
    const segment = { a, b, length, start: travelled }
    travelled += length
    return segment
  })
  if (travelled === 0) return []
  const scale = Number.isFinite(route.distanceKm) && route.distanceKm > 0 ? route.distanceKm / travelled : 1
  return stations.filter((s) => !s.isDemoData && isValidLocation(s)).flatMap((station) => {
    let best = { distance: Infinity, progress: Infinity }
    const cosLat = Math.max(0.000001, Math.cos(station.lat * radians))
    for (const { a, b, length, start } of segments) {
      const x = wrap(station.lng - a.lng) * cosLat
      const y = station.lat - a.lat
      const dx = wrap(b.lng - a.lng) * cosLat
      const dy = b.lat - a.lat
      const fraction = dx * dx + dy * dy === 0 ? 0 : Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)))
      const closest = { lat: a.lat + fraction * dy, lng: wrap(a.lng + fraction * wrap(b.lng - a.lng)) }
      const distance = getDistanceKm(station, closest)
      const progress = start + length * fraction
      if (distance < best.distance - 0.000001 || (Math.abs(distance - best.distance) <= 0.000001 && progress < best.progress)) {
        best = { distance, progress }
      }
    }
    return best.distance <= corridorKm + 0.000001 ? [{ ...station, routeOffsetKm: best.distance, routeProgressKm: best.progress * scale }] : []
  }).sort((a, b) => a.routeProgressKm - b.routeProgressKm || a.routeOffsetKm - b.routeOffsetKm || String(a.id).localeCompare(String(b.id)))
}
