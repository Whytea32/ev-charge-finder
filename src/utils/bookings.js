import { canBookDemoCharger } from '../data/stationAdapter.js'
import { BOOKING_DURATIONS, bookingDates, isTimestamp, slotTimestamp, validBookingRange } from './bookingTime.js'

export function findBookingCharger(stations, stationId, chargerId) {
  const station = stations.find((s) => s.id === stationId)
  const charger = station?.chargers?.find((c) => c.id === chargerId)
  return { station, charger }
}

export function hasBookingConflict(bookings, stationId, chargerId, start, end, stations = []) {
  const unitId = (id) => findBookingCharger(stations, stationId, id).charger?.unitId ?? id
  const selectedUnit = unitId(chargerId)
  return bookings.some((booking) => booking.status === 'active' && booking.stationId === stationId &&
    unitId(booking.chargerId) === selectedUnit && start < Date.parse(booking.endAt) && end > Date.parse(booking.startAt))
}

export function validateBooking(draft, bookings, stations, now = Date.now()) {
  const errors = {}
  const { station, charger } = findBookingCharger(stations, draft.stationId, draft.chargerId)
  if (!canBookDemoCharger(station, charger)) errors.charger = 'Choose an individually identified charger at a demo station. Demo booking is unavailable for this equipment.'
  if (!isTimestamp(now)) errors.form = 'The browser clock is invalid. Check the device date and time.'
  if (!bookingDates(now).includes(draft.date)) errors.date = 'Choose today or one of the next six dates in Asia/Kolkata.'
  if (!BOOKING_DURATIONS.includes(draft.durationMinutes)) errors.duration = 'Choose a duration of 30, 60, 90 or 120 minutes.'
  const start = slotTimestamp(draft.date, draft.time)
  const end = start === null || errors.duration ? null : start + draft.durationMinutes * 60_000
  if (start === null) errors.time = 'Choose a start time on a 30-minute boundary.'
  else if (start <= now) errors.time = 'That start time has passed. Choose a future slot.'
  else if (end !== null && !validBookingRange(start, end)) errors.time = 'The entire slot must fit within demo hours, 06:00–22:00 IST.'
  else if (end !== null && hasBookingConflict(bookings, draft.stationId, draft.chargerId, start, end, stations)) errors.time = 'This slot overlaps a booking in this browser. Choose another time.'
  return { valid: Object.keys(errors).length === 0, errors, start, end }
}

export function bookingSlots(draft, bookings, now = Date.now(), stations = []) {
  if (!BOOKING_DURATIONS.includes(draft.durationMinutes) || !bookingDates(now).includes(draft.date)) return []
  const slots = []
  for (let minute = 360; minute + draft.durationMinutes <= 1320; minute += 30) {
    const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
    const start = slotTimestamp(draft.date, time)
    const end = start + draft.durationMinutes * 60_000
    const reason = start <= now ? 'Past time' :
      hasBookingConflict(bookings, draft.stationId, draft.chargerId, start, end, stations) ? 'Booked in this browser' : ''
    slots.push({ time, start, end, reason })
  }
  return slots
}

export function bookingStatus(booking, now = Date.now()) {
  if (booking.status === 'cancelled') return 'cancelled'
  if (Date.parse(booking.endAt) <= now) return 'past'
  return Date.parse(booking.startAt) <= now ? 'in-progress' : 'upcoming'
}

export function normalizeBookings(records, stations) {
  if (!Array.isArray(records)) return { bookings: [], ignored: 0 }
  const ids = new Set()
  const bookings = []
  const isIso = (value) => typeof value === 'string' && isTimestamp(Date.parse(value)) && new Date(value).toISOString() === value
  for (const record of records) {
    if (!record || typeof record !== 'object' || typeof record.id !== 'string' ||
        !record.id.trim() || record.id.length > 128 || ids.has(record.id) ||
        !(Number.isSafeInteger(record.stationId) || (typeof record.stationId === 'string' && record.stationId.trim())) || typeof record.chargerId !== 'string' ||
        !findBookingCharger(stations, record.stationId, record.chargerId).charger ||
        !['active', 'cancelled'].includes(record.status) ||
        ![record.startAt, record.endAt, record.createdAt].every(isIso)) continue
    const start = Date.parse(record.startAt)
    const end = Date.parse(record.endAt)
    const created = Date.parse(record.createdAt)
    if (!validBookingRange(start, end) || created >= start) continue
    if (record.status === 'cancelled' ? !isIso(record.cancelledAt) ||
        Date.parse(record.cancelledAt) < created || Date.parse(record.cancelledAt) >= start : record.cancelledAt !== null) continue
    ids.add(record.id)
    // Keep only schema fields; never render arbitrary stored metadata.
    bookings.push({ id: record.id, stationId: record.stationId, chargerId: record.chargerId,
      startAt: record.startAt, endAt: record.endAt, createdAt: record.createdAt,
      status: record.status, cancelledAt: record.cancelledAt })
  }
  return { bookings, ignored: records.length - bookings.length }
}

export function getBookingPath(stationId, chargerId) {
  return `/booking?${new URLSearchParams({ station: String(stationId), charger: chargerId })}`
}
