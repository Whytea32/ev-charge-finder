// Discovery windows, not administrative boundaries. Keep expansion explicit.
export const REGIONS = [
  { id: 'mumbai', name: 'Mumbai', center: { lat: 19.076, lng: 72.8777 }, bounds: { south: 18.89, north: 19.30, west: 72.775, east: 72.975 } },
  { id: 'navi-mumbai', name: 'Navi Mumbai', center: { lat: 19.033, lng: 73.0297 }, bounds: { south: 18.88, north: 19.21, west: 72.975, east: 73.18 } },
]

export function regionForLocation(location) {
  return REGIONS.find(({ bounds: b }) => location.lat >= b.south && location.lat <= b.north && location.lng >= b.west && location.lng < b.east) ?? null
}
