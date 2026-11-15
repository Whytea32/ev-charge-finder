// Small viewport-grid grouping keeps dense city maps legible without an extra library.
// Input is already location validated; the caller supplies Leaflet's projection.
export function groupMapStations(stations, project, size = 72) {
  const groups = new Map()
  for (const station of stations) {
    const point = project(station)
    const key = `${Math.floor(point.x / size)}:${Math.floor(point.y / size)}`
    const group = groups.get(key) ?? { id: key, stations: [], lat: 0, lng: 0 }
    group.stations.push(station)
    group.lat += station.lat; group.lng += station.lng
    groups.set(key, group)
  }
  return [...groups.values()].map((group) => ({ ...group, lat: group.lat / group.stations.length, lng: group.lng / group.stations.length }))
}
