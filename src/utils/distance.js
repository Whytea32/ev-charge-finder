export const PUNE_REFERENCE = Object.freeze({ lat: 18.5204, lng: 73.8567 })

export function isValidLocation(point) {
  return Boolean(point && Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180)
}

// Straight-line distance between two {lat, lng} points, in km (haversine).
export function getDistanceKm(a, b) {
  if (!isValidLocation(a) || !isValidLocation(b)) return null
  const R = 6371
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))))
}
