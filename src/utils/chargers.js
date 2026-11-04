// Shared helpers for the station -> chargers data model.
//
// Station:  { id, name, address, lat, lng, rating?, isDemoData?, chargers: [...] }
// Charger:  { id, ratedPowerKw, connectorType, pricePerKwh?, demoStatus? }
//
// After filtering, a station also carries `matchingChargers`: the chargers that
// satisfy power, connector and availability together.
// Every component reads charger info through these helpers so that missing
// optional fields (price, status, rating, connector) are handled in one place.

export const DEMO_NOTE =
  'Demo data: fictional stations, sample prices and ratings, and approximate area locations. Charger status is not live.'

// The power ratings offered as quick filters (the app's signature feature)
export const POWER_FILTER_OPTIONS = [60, 90, 120]

export const STATUS_LABELS = {
  available: 'Available',
  occupied: 'In use',
  offline: 'Offline',
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)

export function hasNumber(value) {
  return isNum(value)
}

export function getStatusKey(charger) {
  const status = charger?.demoStatus
  return Object.hasOwn(STATUS_LABELS, status) ? status : 'unknown'
}

export function getStatusLabel(charger) {
  const label = STATUS_LABELS[getStatusKey(charger)]
  return label ? `${label} (demo)` : 'Status unknown'
}

// All selected criteria must hold for the SAME charger unit.
export function matchesChargerFilters(
  charger,
  powerFilter = 'all',
  { connector = 'all', availableOnly = false, maxPrice = null } = {},
) {
  return (
    (powerFilter === 'all' || charger.ratedPowerKw === powerFilter) &&
    (connector === 'all' || charger.connectorType === connector) &&
    (!availableOnly || getStatusKey(charger) === 'available') &&
    (maxPrice === null || (isNum(maxPrice) && maxPrice >= 0 &&
      isNum(charger.pricePerKwh) && charger.pricePerKwh >= 0 && charger.pricePerKwh <= maxPrice))
  )
}

export function getChargerFilterLabels(
  powerFilter = 'all',
  { connector = 'all', availableOnly = false, maxPrice = null } = {},
) {
  return [
    powerFilter !== 'all' ? `${powerFilter} kW` : null,
    connector !== 'all' ? connector : null,
    availableOnly ? 'available chargers (demo)' : null,
    maxPrice !== null ? `${formatPrice(maxPrice)} max` : null,
  ].filter(Boolean)
}

export function readChargerFilters(searchParams) {
  const rawPower = searchParams.get('power')
  const rawPrice = searchParams.get('maxPrice')
  const maxPrice = rawPrice !== null && rawPrice.trim() !== '' &&
    isNum(Number(rawPrice)) && Number(rawPrice) >= 0 ? Number(rawPrice) : null
  return {
    powerFilter:
      rawPower !== null && rawPower.trim() !== '' && Number.isFinite(Number(rawPower))
        ? Number(rawPower)
        : 'all',
    chargerFilters: {
      connector: searchParams.get('connector')?.trim() || 'all',
      availableOnly: searchParams.get('available') === 'true',
      ...(maxPrice === null ? {} : { maxPrice }),
    },
  }
}

// The chargers that count for this station right now (matching the filter if one is applied)
export function getRelevantChargers(station) {
  return station?.matchingChargers ?? station?.chargers ?? []
}

// Distinct power ratings, ascending, e.g. [60, 90, 120]
export function getPowerRatings(chargers = []) {
  return [...new Set(chargers.map((c) => c.ratedPowerKw).filter(isNum))].sort((a, b) => a - b)
}

export function getMaxPower(chargers = []) {
  const ratings = getPowerRatings(chargers)
  return ratings.length ? ratings[ratings.length - 1] : null
}

export function getMinPrice(chargers = []) {
  const prices = chargers.map((c) => c.pricePerKwh).filter(isNum)
  return prices.length ? Math.min(...prices) : null
}

// Lowest price among the chargers that matter for this station (used by sort + Cheapest badge)
export function getStationPrice(station) {
  return getMinPrice(getRelevantChargers(station))
}

export function getConnectorTypes(chargers = []) {
  return [...new Set(chargers.map((c) => c.connectorType).filter(Boolean))]
}

export function formatPower(kw) {
  return isNum(kw) ? `${kw} kW` : 'Power N/A'
}

export function formatPrice(price) {
  return isNum(price) ? `₹${price}/kWh` : 'Price N/A'
}

// "₹18/kWh" when all prices agree, "from ₹18/kWh" when they differ, "Price N/A" when none
export function getPriceLabel(chargers = []) {
  const prices = chargers.map((c) => c.pricePerKwh).filter(isNum)
  if (prices.length === 0) return 'Price N/A'
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return min === max ? `₹${min}/kWh` : `from ₹${min}/kWh`
}

export function pluralChargers(count) {
  return count === 1 ? 'charger' : 'chargers'
}

// { text, tone } where tone is 'ok' | 'busy' | 'unknown' (matches the .status CSS classes)
export function getAvailabilitySummary(chargers = [], noun = 'chargers') {
  if (chargers.length === 0) return { text: 'No charger details', tone: 'unknown' }
  const known = chargers.filter((c) => getStatusKey(c) !== 'unknown')
  if (known.length === 0) return { text: 'Availability unknown', tone: 'unknown' }
  const available = chargers.filter((c) => getStatusKey(c) === 'available').length
  return {
    text: `Demo: ${available} of ${chargers.length} ${noun} available`,
    tone: available > 0 ? 'ok' : 'busy',
  }
}

// Carry all charger filters so details highlight the same units as discovery.
export function getDetailPath(
  stationId,
  powerFilter = 'all',
  { connector = 'all', availableOnly = false, maxPrice = null } = {},
) {
  const params = new URLSearchParams()
  if (powerFilter !== 'all') params.set('power', String(powerFilter))
  if (connector !== 'all') params.set('connector', connector)
  if (availableOnly) params.set('available', 'true')
  if (isNum(maxPrice) && maxPrice >= 0) params.set('maxPrice', String(maxPrice))
  const query = params.toString()
  return `/station/${stationId}${query ? `?${query}` : ''}`
}
