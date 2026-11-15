export const BOOKING_TIMEZONE = 'Asia/Kolkata'
export const BOOKING_DURATIONS = [30, 60, 90, 120]
export const DEMO_BOOKING_NOTICE = 'Demo reservation — no real charger is reserved.'
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const IST_OFFSET = 330 * MINUTE

export function isTimestamp(value) {
  return Number.isSafeInteger(value) && Math.abs(value) < 8.64e15 - DAY
}

// Modern IST has a fixed +05:30 offset. UTC date arithmetic avoids depending
// on the browser's timezone when generating this seven-day booking window.
export function kolkataDate(timestamp) {
  return isTimestamp(timestamp) ? new Date(timestamp + IST_OFFSET).toISOString().slice(0, 10) : ''
}

export function bookingDates(now = Date.now()) {
  if (!isTimestamp(now)) return []
  const today = kolkataDate(now)
  const midnight = Date.parse(`${today}T00:00:00+05:30`)
  return Array.from({ length: 7 }, (_, index) => kolkataDate(midnight + index * DAY))
}

export function slotTimestamp(date, time) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):(?:00|30)$/.test(time)) return null
  const timestamp = Date.parse(`${date}T${time}:00+05:30`)
  return isTimestamp(timestamp) && kolkataDate(timestamp) === date ? timestamp : null
}

export function kolkataMinutes(timestamp) {
  if (!isTimestamp(timestamp)) return NaN
  const shifted = new Date(timestamp + IST_OFFSET)
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes()
}

export function validBookingRange(start, end) {
  const duration = (end - start) / MINUTE
  return isTimestamp(start) && isTimestamp(end) &&
    BOOKING_DURATIONS.includes(duration) && kolkataDate(start) === kolkataDate(end) &&
    start % (30 * MINUTE) === 0 && kolkataMinutes(start) >= 360 && kolkataMinutes(end) <= 1320
}

export function formatBookingDate(date) {
  const timestamp = slotTimestamp(date, '12:00')
  return timestamp === null ? 'Invalid date' : new Intl.DateTimeFormat('en-IN', {
    timeZone: BOOKING_TIMEZONE, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  }).format(timestamp)
}

export function formatBookingTime(timestamp) {
  return isTimestamp(timestamp) ? new Intl.DateTimeFormat('en-IN', {
    timeZone: BOOKING_TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(timestamp) : 'Invalid time'
}

export function formatBookingWindow(booking) {
  const start = Date.parse(booking.startAt)
  const end = Date.parse(booking.endAt)
  return `${formatBookingDate(kolkataDate(start))}, ${formatBookingTime(start)}–${formatBookingTime(end)} IST`
}
