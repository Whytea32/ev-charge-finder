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
export const DISCOVERY_POWER_OPTIONS = [
  { value: 'fast', label: 'All fast', description: '30 kW and above' },
  { value: 30, label: '30 kW' },
  { value: 60, label: '60 kW' },
  { value: 90, label: '90 kW' },
  { value: '120plus', label: '120+ kW' },
]

export function matchesRatedPower(ratedPowerKw, filter = 'all') {
  if (filter === 'all') return true
  if (!Number.isFinite(ratedPowerKw) || ratedPowerKw <= 0) return false
  if (filter === 'fast') return ratedPowerKw >= 30
  if (filter === '120plus') return ratedPowerKw >= 120
  return ratedPowerKw === filter
}

export function getPowerFilterLabel(filter) {
  if (filter === 'fast') return '30 kW and above'
  if (filter === '120plus') return '120 kW and above'
  return filter === 'all' ? 'All power ratings' : `${filter} kW`
}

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
  const status = charger?.recordKind === 'aggregate' || charger?.isDemoData === false ? 'unknown' : charger?.demoStatus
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
    matchesRatedPower(charger.ratedPowerKw, powerFilter) &&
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
    powerFilter !== 'all' ? getPowerFilterLabel(powerFilter) : null,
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
      ['fast', '120plus'].includes(rawPower) ? rawPower :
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
  return [...new Set(chargers.map((c) => c.ratedPowerKw).filter((value) => isNum(value) && value > 0))].sort((a, b) => a - b)
}

export function getMaxPower(chargers = []) {
  const ratings = getPowerRatings(chargers)
  return ratings.length ? ratings[ratings.length - 1] : null
}

export function getMinPrice(chargers = []) {
  const prices = chargers.map((c) => c.pricePerKwh).filter((value) => isNum(value) && value >= 0)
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
  return isNum(kw) && kw > 0 ? `${kw} kW` : 'Power N/A'
}

export function formatPrice(price) {
  return isNum(price) && price >= 0 ? `₹${price}/kWh` : 'Price N/A'
}

// "₹18/kWh" when all prices agree, "from ₹18/kWh" when they differ, "Price N/A" when none
export function getPriceLabel(chargers = []) {
  const prices = chargers.map((c) => c.pricePerKwh).filter((value) => isNum(value) && value >= 0)
  if (prices.length === 0) return 'Price N/A'
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return min === max ? `₹${min}/kWh` : `from ₹${min}/kWh`
}

export function getTariffLabel(charger) {
  const tariff = charger.tariff
  if (isNum(charger.pricePerKwh) && charger.pricePerKwh >= 0) return formatPrice(charger.pricePerKwh)
  if (tariff && isNum(tariff.amount) && tariff.amount >= 0 && tariff.currency && tariff.unit) {
    return `${tariff.currency} ${tariff.amount}/${tariff.unit}`
  }
  return 'Price N/A'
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
    text: `Demo: ${available} of ${chargers.length} ${noun} available${known.length < chargers.length ? ` · ${chargers.length - known.length} unknown` : ''}`,
    tone: available > 0 ? 'ok' : known.length < chargers.length ? 'unknown' : 'busy',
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
  return `/station/${encodeURIComponent(stationId)}${query ? `?${query}` : ''}`
}
