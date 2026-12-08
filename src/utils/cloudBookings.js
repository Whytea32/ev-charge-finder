import { bookingDates, kolkataDate, slotTimestamp, validBookingRange } from './bookingTime.js'

export const SLOT_MS = 30 * 60000
export const REQUEST_NOTICE = 'Available slots are confirmed immediately in this app. No payment is collected, and no charging-provider reservation is made. Confirm physical equipment access with the station operator.'
export const DEVELOPMENT_NOTICE = 'Development booking — this is a test schedule, not a real charger reservation. Imported connector groups do not identify individual physical chargers.'
export const RESERVATION_STATUSES = ['confirmed', 'cancelled', 'pending', 'approved', 'rejected']
export const CONNECTORS = ['CCS2', 'CHAdeMO', 'Type 2', 'Bharat DC-001', 'Bharat AC-001', 'GB/T', 'Other']
export const settingIdFor = (stationId, chargerId) => encodeURIComponent(JSON.stringify([stationId, chargerId]))
export const resourceIdFor = (stationId, reference) => encodeURIComponent(JSON.stringify([stationId, reference.trim().toLowerCase()]))
export const canBookCharger = (charger) => Boolean(charger?.adminSetting?.bookingEnabled && (charger.adminSetting.developmentOnly ? charger.adminSetting.developmentModeActive : !charger.adminSetting.developmentModeActive))

export function validateChargerSetting(input) {
  if (!input || typeof input.stationId !== 'string' || typeof input.chargerId !== 'string' || !input.stationId || !input.chargerId ||
      settingIdFor(input.stationId, input.chargerId).length > 1400) throw new Error('Choose a published station and charger.')
  if (input.ratedPowerKw !== null && (!Number.isFinite(input.ratedPowerKw) || input.ratedPowerKw <= 0 || input.ratedPowerKw > 1000)) throw new Error('Power must be blank or between 0 and 1000 kW.')
  if (input.pricePerKwh !== null && (!Number.isFinite(input.pricePerKwh) || input.pricePerKwh < 0 || input.pricePerKwh > 1000)) throw new Error('Energy price must be blank or between ₹0 and ₹1000/kWh.')
  const validConnector = input.developmentOnly === true ? typeof input.connectorType === 'string' && input.connectorType.trim().length > 0 && input.connectorType.length <= 120 : CONNECTORS.includes(input.connectorType)
  if (!validConnector || !['unknown', 'operational', 'out-of-service'].includes(input.operationalStatus)) throw new Error('Choose valid connector and operating-status values.')
  if (typeof input.note !== 'string' || input.note.length > 500 || typeof input.equipmentReference !== 'string' || input.equipmentReference.length > 80 || [...input.equipmentReference].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127)) throw new Error('Use an equipment reference of up to 80 characters and a public note of up to 500 characters.')
  if (typeof input.bookingEnabled !== 'boolean' || typeof input.equipmentVerified !== 'boolean') throw new Error('Choose the booking and equipment-verification settings.')
  const developmentOnly = input.developmentOnly === true
  if(developmentOnly&&input.equipmentVerified)throw new Error('Development schedules cannot be labelled as verified physical equipment.')
  if (input.bookingEnabled && (!input.equipmentReference.trim() || (!developmentOnly && (!input.equipmentVerified || input.operationalStatus !== 'operational')))) throw new Error('Before enabling real-equipment bookings, verify a physical reference and mark it operational.')
  return { stationId: input.stationId, chargerId: input.chargerId, ratedPowerKw: input.ratedPowerKw,
    pricePerKwh: input.pricePerKwh, connectorType: input.connectorType, operationalStatus: input.operationalStatus,
    note: input.note.trim(), equipmentReference: input.equipmentReference.trim(), equipmentVerified: input.equipmentVerified,
    bookingEnabled: input.bookingEnabled, developmentOnly, resourceId: input.equipmentReference.trim() ? `${developmentOnly?'dev:':''}${resourceIdFor(input.stationId, input.equipmentReference)}` : '' }
}

export function developmentChargerSetting(station, charger) {
  return validateChargerSetting({stationId:station.id,chargerId:charger.id,ratedPowerKw:charger.ratedPowerKw,
    pricePerKwh:charger.pricePerKwh,connectorType:typeof charger.connectorType==='string'&&charger.connectorType.length<=120?charger.connectorType:'Other',
    operationalStatus:charger.operationalStatus?.state??'unknown',note:'Development test schedule; physical access and availability are not verified.',
    equipmentReference:charger.unitId||charger.id,equipmentVerified:false,bookingEnabled:true,developmentOnly:true})
}

export function shouldRefreshGeneratedConnector(existing, replacement) {
  if(existing?.schemaVersion!==1 || existing.revision!==1 || existing.connectorType!=='Other' || replacement.connectorType==='Other')return false
  try{
    const previous=validateChargerSetting(existing), next=validateChargerSetting(replacement)
    return previous.developmentOnly && next.developmentOnly && Object.keys(next).every(key=>key==='connectorType'||next[key]===previous[key])
  }catch{return false}
}

export function applyChargerSettings(stations, settings = [], developmentMode = false) {
  const byId = new Map()
  for (const setting of (Array.isArray(settings) ? settings : [])) {
    try {
      const safe = validateChargerSetting(setting)
      if (safe.developmentOnly && !developmentMode) continue
      if (setting.schemaVersion !== 1 || !Number.isSafeInteger(setting.revision) || setting.revision < 1 || setting.id !== settingIdFor(safe.stationId, safe.chargerId) || setting.resourceId !== safe.resourceId) continue
      byId.set(setting.id, { ...safe, id: setting.id, revision: setting.revision, developmentModeActive: developmentMode, updatedAt: setting.updatedAt?.toDate?.()?.toISOString() ?? null })
    } catch { /* Malformed settings never enable booking or break discovery. */ }
  }
  return stations.map((station) => station.archived || station.isDemoData ? station : ({ ...station,
    chargers: station.chargers.map((charger) => {
      const setting = byId.get(settingIdFor(station.id, charger.id))
      if (!setting) return charger
      return { ...charger, ratedPowerKw: setting.ratedPowerKw, connectorType: setting.connectorType, pricePerKwh: setting.pricePerKwh,
        tariff: { currency: 'INR', unit: 'kWh', amount: setting.pricePerKwh, notes: setting.note || null },
        operationalStatus: { state: setting.operationalStatus, observedAt: setting.updatedAt }, adminSetting: setting }
    }),
  }))
}

export function reservationRange(draft, now = Date.now()) {
  const startAtMs = slotTimestamp(draft.date, draft.time)
  const endAtMs = startAtMs === null ? null : startAtMs + Number(draft.durationMinutes) * 60000
  if (!bookingDates(now).includes(draft.date) || !validBookingRange(startAtMs, endAtMs) || startAtMs <= now) throw new Error('Choose a future slot in the next seven IST calendar days, fully within 06:00–22:00, for 30, 60, 90 or 120 minutes.')
  return { startAtMs, endAtMs }
}

export function reservationSlots(booking) {
  if (!validBookingRange(booking.startAtMs, booking.endAtMs)) throw new Error('Invalid reservation time range.')
  return Array.from({ length: (booking.endAtMs - booking.startAtMs) / SLOT_MS }, (_, index) => booking.startAtMs + index * SLOT_MS)
}
export const lockIdFor = (resourceId, slot) => `${resourceId}_${slot}`
export const reservationLabel = (b, now = Date.now()) => ['confirmed','approved'].includes(b.status) ? b.endAtMs <= now ? 'Completed in app' : b.startAtMs <= now ? 'In progress in app' : 'Confirmed in app' : ({ pending: 'Legacy pending request', rejected: 'Rejected', cancelled: 'Cancelled' }[b.status] || 'Unknown')
export function canCancelReservation(b, now = Date.now()) { return ['pending', 'approved','confirmed'].includes(b.status) && b.startAtMs > now }
export function requestDay(now) { return kolkataDate(now) }
