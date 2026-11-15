import { isTimestamp } from './bookingTime.js'
import { bookingStatus, normalizeBookings, validateBooking } from './bookings.js'

export const BOOKINGS_KEY = 'ev-charge-finder:bookings:v1'
export const BOOKINGS_VERSION = 1
const unavailable = 'Browser storage is unavailable. Demo bookings cannot be saved. Enable storage and retry.'

export function loadBookings(storage, stations) {
  try {
    const raw = storage.getItem(BOOKINGS_KEY)
    if (raw === null) return { bookings: [], ready: true, error: '', warning: '', raw }
    const data = JSON.parse(raw)
    if (!data || data.version !== BOOKINGS_VERSION || !Array.isArray(data.bookings)) throw new Error('Unsupported booking data')
    const { bookings, ignored } = normalizeBookings(data.bookings, stations)
    return { bookings, ready: true, error: '', raw,
      warning: ignored ? `${ignored} invalid, duplicate or stale saved booking${ignored === 1 ? ' was' : 's were'} ignored.` : '' }
  } catch {
    return { bookings: [], ready: false, raw: null, warning: '',
      error: 'Saved demo bookings could not be read. No data was changed. Check browser storage and retry.' }
  }
}

function writeBookings(storage, snapshot, bookings, stations) {
  try {
    // Detect changes since the latest read. Web Locks in the hook additionally
    // serialize writes by cooperating same-origin tabs when supported.
    if (storage.getItem(BOOKINGS_KEY) !== snapshot.raw) {
      return { ok: false, errors: { form: 'Saved bookings changed in another tab. Review the refreshed slots and try again.' }, snapshot: loadBookings(storage, stations) }
    }
    const raw = JSON.stringify({ version: BOOKINGS_VERSION, bookings })
    storage.setItem(BOOKINGS_KEY, raw)
    return { ok: true, snapshot: { bookings, raw, ready: true, error: '', warning: '' } }
  } catch {
    return { ok: false, errors: { form: unavailable }, snapshot: { ...snapshot, error: unavailable } }
  }
}

export function createDemoBooking(storage, stations, draft, { now = Date.now(), id } = {}) {
  const snapshot = loadBookings(storage, stations)
  if (!snapshot.ready) return { ok: false, errors: { form: snapshot.error }, snapshot }
  const validation = validateBooking(draft, snapshot.bookings, stations, now)
  if (!validation.valid) return { ok: false, errors: validation.errors, snapshot }
  const bookingId = id ?? globalThis.crypto?.randomUUID?.() ?? `demo-${now.toString(36)}-${Math.random().toString(36).slice(2)}`
  if (typeof bookingId !== 'string' || !bookingId.trim() || bookingId.length > 128 || snapshot.bookings.some((b) => b.id === bookingId)) {
    return { ok: false, errors: { form: 'A unique booking ID could not be created. Try again.' }, snapshot }
  }
  const booking = { id: bookingId, stationId: draft.stationId, chargerId: draft.chargerId,
    startAt: new Date(validation.start).toISOString(), endAt: new Date(validation.end).toISOString(),
    createdAt: new Date(now).toISOString(), status: 'active', cancelledAt: null }
  const result = writeBookings(storage, snapshot, [...snapshot.bookings, booking], stations)
  return { ...result, ...(result.ok ? { booking } : {}) }
}

export function cancelDemoBooking(storage, stations, id, now = Date.now()) {
  const snapshot = loadBookings(storage, stations)
  if (!snapshot.ready) return { ok: false, errors: { form: snapshot.error }, snapshot }
  const booking = snapshot.bookings.find((b) => b.id === id)
  if (!isTimestamp(now) || !booking || bookingStatus(booking, now) !== 'upcoming' || now < Date.parse(booking.createdAt)) {
    return { ok: false, errors: { form: 'Only an upcoming, active demo booking can be cancelled. Refresh the list and check the device clock.' }, snapshot }
  }
  const updated = { ...booking, status: 'cancelled', cancelledAt: new Date(now).toISOString() }
  const bookings = snapshot.bookings.map((b) => b.id === id ? updated : b)
  const result = writeBookings(storage, snapshot, bookings, stations)
  return { ...result, ...(result.ok ? { booking: updated } : {}) }
}
