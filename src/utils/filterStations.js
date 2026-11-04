import { getChargerFilterLabels, matchesChargerFilters } from './chargers.js'

// Keeps a station when it passes all selected filters:
//   powerKw:     'all' or a number (60, 90, 120). The station must contain at
//                least one charger with exactly that ratedPowerKw.
//   searchQuery: free text matched against station name + address. Every word
//                typed must appear somewhere in name + address, so
//                "baner pune" and "pune baner" both find GreenVolt Hub.
//   chargerFilters: { connector: 'all' | connector type, availableOnly: boolean }
//                Power, connector and availability must match the same unit.
//
// Each returned station is a copy with `matchingChargers` added: the chargers
// that satisfy all charger filters. Missing status never counts as available.
export function filterStations(stations, powerKw = 'all', searchQuery = '', chargerFilters = {}) {
  const terms = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const result = []
  const hasChargerFilters = getChargerFilterLabels(powerKw, chargerFilters).length > 0

  for (const station of stations) {
    const radius = chargerFilters.radiusKm
    if (radius !== undefined && radius !== null &&
      (!Number.isFinite(radius) || radius < 0 || !Number.isFinite(station.distanceKm) ||
        station.distanceKm < 0 || station.distanceKm > radius)) continue
    const chargers = station.chargers ?? []
    const matchingChargers = chargers.filter((c) => matchesChargerFilters(c, powerKw, chargerFilters))

    if (hasChargerFilters && matchingChargers.length === 0) continue

    if (terms.length > 0) {
      const haystack = `${station.name} ${station.area ?? ''} ${station.address}`.toLowerCase()
      if (!terms.every((term) => haystack.includes(term))) continue
    }

    result.push({ ...station, matchingChargers })
  }

  return result
}
