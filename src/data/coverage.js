// Discovery windows, not administrative boundaries. Legacy metro IDs stay stable.
export const MAHARASHTRA_BOUNDS = { south: 15.6, north: 22.1, west: 72.6, east: 80.9 }
export const REGIONS = [
  { id: 'mumbai', name: 'Mumbai', center: { lat: 19.076, lng: 72.8777 }, bounds: { south: 18.89, north: 19.30, west: 72.775, east: 72.975 } },
  { id: 'navi-mumbai', name: 'Navi Mumbai', center: { lat: 19.033, lng: 73.0297 }, bounds: { south: 18.88, north: 19.21, west: 72.975, east: 73.18 } },
  { id: 'pune', name: 'Pune area', center: { lat: 18.52, lng: 73.8567 }, bounds: { south: 18.3, north: 18.85, west: 73.6, east: 74.15 } },
  { id: 'nashik', name: 'Nashik area', center: { lat: 19.9975, lng: 73.7898 }, bounds: { south: 19.8, north: 20.2, west: 73.6, east: 74.05 } },
  { id: 'nagpur', name: 'Nagpur area', center: { lat: 21.1458, lng: 79.0882 }, bounds: { south: 20.9, north: 21.35, west: 78.85, east: 79.35 } },
  { id: 'chhatrapati-sambhajinagar', name: 'Chhatrapati Sambhajinagar area', center: { lat: 19.8762, lng: 75.3433 }, bounds: { south: 19.7, north: 20.1, west: 75.1, east: 75.6 } },
  { id: 'kolhapur', name: 'Kolhapur area', center: { lat: 16.705, lng: 74.2433 }, bounds: { south: 16.5, north: 16.9, west: 74.05, east: 74.5 } },
  { id: 'solapur', name: 'Solapur area', center: { lat: 17.6599, lng: 75.9064 }, bounds: { south: 17.45, north: 17.9, west: 75.65, east: 76.15 } },
  { id: 'amravati', name: 'Amravati area', center: { lat: 20.9374, lng: 77.7796 }, bounds: { south: 20.75, north: 21.15, west: 77.55, east: 78.05 } },
  { id: 'maharashtra', name: 'Other Maharashtra locations', center: { lat: 19.4, lng: 76 }, bounds: MAHARASHTRA_BOUNDS },
]

export function withinBounds(location, b = MAHARASHTRA_BOUNDS) {
  return Number.isFinite(location?.lat) && Number.isFinite(location?.lng) && location.lat >= b.south && location.lat <= b.north && location.lng >= b.west && location.lng <= b.east
}

export function regionForLocation(location) {
  return REGIONS.find(({ bounds: b }) => withinBounds(location, b) && location.lng < b.east) ?? null
}

// State labels complement the broad retrieval envelope; it is not a state polygon.
export const isMaharashtraState = value => ['maharashtra', 'mh', 'mahrashtra', 'maharshtra'].includes(typeof value === 'string' ? value.trim().toLowerCase() : '')
