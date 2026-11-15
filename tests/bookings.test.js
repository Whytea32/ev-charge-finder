import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import { bookingDates, formatBookingTime, kolkataDate, slotTimestamp, validBookingRange } from '../src/utils/bookingTime.js'
import { bookingSlots, bookingStatus, getBookingPath, normalizeBookings, validateBooking } from '../src/utils/bookings.js'
import { BOOKINGS_KEY, createDemoBooking, cancelDemoBooking, loadBookings } from '../src/utils/bookingStorage.js'

const now = Date.parse('2026-11-05T03:00:00.000Z') // 08:30 IST
const stations = [
  { id: 1, isDemoData: true, chargers: [{ id: 'c1', demoStatus: 'offline' }, { id: 'c2', demoStatus: 'unknown' }] },
  { id: 2, isDemoData: true, chargers: [{ id: 'c1' }] },
]
const draft = { stationId: 1, chargerId: 'c1', date: '2026-11-05', time: '10:00', durationMinutes: 60 }
function memoryStorage(initial = null) {
  let raw = initial
  return { writes: 0,
    getItem(key) { assert.equal(key, BOOKINGS_KEY); return raw },
    setItem(key, value) { assert.equal(key, BOOKINGS_KEY); this.writes++; raw = value },
  }
}
function savedBooking() {
  return createDemoBooking(memoryStorage(), stations, draft, { now, id: 'test-booking' }).booking
}

test('IST dates cover today through six days ahead and cross month/year boundaries', () => {
  assert.deepEqual(bookingDates(Date.parse('2026-11-05T18:45:00Z')),
    ['2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12'])
  assert.equal(bookingDates(Date.parse('2026-12-31T19:00:00Z'))[0], '2027-01-01')
  assert.equal(bookingDates(Date.parse('2028-02-28T12:00:00Z'))[1], '2028-02-29')
  assert.equal(kolkataDate(Date.parse('2026-11-05T18:29:59Z')), '2026-11-05')
  assert.equal(kolkataDate(Date.parse('2026-11-05T18:30:00Z')), '2026-11-06')
  assert.deepEqual(bookingDates(NaN), [])
})

test('date conversion and labels do not depend on the host timezone', () => {
  const module = new URL('../src/utils/bookingTime.js', import.meta.url).href
  const code = `const m = await import(${JSON.stringify(module)}); console.log(JSON.stringify([m.kolkataDate(1793904300000), m.slotTimestamp('2026-11-05','10:00'), m.formatBookingTime(m.slotTimestamp('2026-11-05','10:00'))]));`
  const results = ['UTC', 'America/Los_Angeles', 'Asia/Kolkata'].map((TZ) =>
    execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: { ...process.env, TZ } }).trim())
  assert.equal(new Set(results).size, 1)
  assert.equal(new Date(slotTimestamp('2026-11-05', '10:00')).toISOString(), '2026-11-05T04:30:00.000Z')
  assert.equal(formatBookingTime(slotTimestamp('2026-11-05', '22:00')), '22:00')
  assert.equal(slotTimestamp('2026-02-30', '10:00'), null)
  assert.equal(slotTimestamp('2026-11-05', '10:15'), null)
  assert.equal(slotTimestamp('2026-11-05', '24:00'), null)
})

test('entire sessions must fit in 06:00–22:00 with supported durations and future starts', () => {
  const earlier = Date.parse('2026-11-04T18:00:00Z')
  for (const [time, durationMinutes] of [['06:00', 30], ['21:30', 30], ['20:00', 120]]) {
    assert.equal(validateBooking({ ...draft, time, durationMinutes }, [], stations, earlier).valid, true)
  }
  for (const overrides of [{ time: '05:30' }, { time: '22:00' }, { time: '21:30', durationMinutes: 60 },
    { time: '10:15' }, { time: '' }, { durationMinutes: 0 }, { durationMinutes: 45 },
    { durationMinutes: -30 }, { durationMinutes: '60' }, { date: '2026-11-12' },
    { date: '2026-11-04' }, { date: 'bad' }, { chargerId: 'missing' }, { stationId: 99 }]) {
    assert.equal(validateBooking({ ...draft, ...overrides }, [], stations, now).valid, false, JSON.stringify(overrides))
  }
  assert.equal(validateBooking(draft, [], stations, slotTimestamp(draft.date, draft.time)).valid, false)
  assert.equal(validateBooking({ ...draft, date: '2026-11-11' }, [], stations, now).valid, true)
  assert.equal(validateBooking(draft, [], stations, NaN).valid, false)
  assert.equal(validBookingRange(slotTimestamp('2026-11-05', '21:30'), slotTimestamp('2026-11-06', '06:00')), false)
})

test('booking writes canonical timestamps and preserves charger identity regardless of sample status', () => {
  const storage = memoryStorage()
  const result = createDemoBooking(storage, stations, draft, { now, id: 'booking-1' })
  assert.equal(result.ok, true)
  assert.deepEqual(result.booking, { id: 'booking-1', stationId: 1, chargerId: 'c1',
    startAt: '2026-11-05T04:30:00.000Z', endAt: '2026-11-05T05:30:00.000Z',
    createdAt: '2026-11-05T03:00:00.000Z', status: 'active', cancelledAt: null })
  assert.deepEqual(loadBookings(storage, stations).bookings, [result.booking])
  assert.equal(JSON.parse(storage.getItem(BOOKINGS_KEY)).version, 1)
  const url = new URL(getBookingPath(1, 'c 1&other'), 'https://example.test')
  assert.equal(url.searchParams.get('charger'), 'c 1&other')
})

test('overlaps and duplicate submissions fail; adjacency and other chargers/stations work', () => {
  const storage = memoryStorage()
  assert.equal(createDemoBooking(storage, stations, draft, { now, id: 'first' }).ok, true)
  for (const [time, durationMinutes] of [['10:00', 60], ['10:30', 60], ['09:30', 60], ['09:30', 120]]) {
    assert.equal(createDemoBooking(storage, stations, { ...draft, time, durationMinutes }, { now, id: 'overlap' }).ok, false)
  }
  assert.equal(createDemoBooking(storage, stations, { ...draft, time: '11:00' }, { now, id: 'adjacent' }).ok, true)
  assert.equal(createDemoBooking(storage, stations, { ...draft, time: '09:00' }, { now, id: 'before' }).ok, true)
  assert.equal(createDemoBooking(storage, stations, { ...draft, chargerId: 'c2' }, { now, id: 'other-charger' }).ok, true)
  assert.equal(createDemoBooking(storage, stations, { ...draft, stationId: 2 }, { now, id: 'other-station' }).ok, true)
  assert.equal(createDemoBooking(storage, stations, { ...draft, time: '12:00' }, { now, id: 'first' }).ok, false)
})

test('save rechecks current time and newly stored conflicts instead of trusting displayed slots', () => {
  const storage = memoryStorage()
  assert.equal(bookingSlots(draft, [], now).find((s) => s.time === '10:00').reason, '')
  createDemoBooking(storage, stations, draft, { now, id: 'other-tab' })
  assert.equal(createDemoBooking(storage, stations, draft, { now, id: 'stale-form' }).ok, false)
  assert.equal(createDemoBooking(memoryStorage(), stations, draft, { now: slotTimestamp(draft.date, '10:00') }).ok, false)
  const slots = bookingSlots(draft, loadBookings(storage, stations).bookings, now)
  assert.equal(slots.find((s) => s.time === '10:00').reason, 'Booked in this browser')
  assert.equal(slots.find((s) => s.time === '08:30').reason, 'Past time')
  assert.equal(slots.at(-1).time, '21:00')
  assert.equal(bookingSlots({ ...draft, durationMinutes: 120 }, [], now).at(-1).time, '20:00')
})

test('only upcoming bookings can be cancelled and cancellation releases the slot', () => {
  const storage = memoryStorage()
  createDemoBooking(storage, stations, draft, { now, id: 'first' })
  const cancelled = cancelDemoBooking(storage, stations, 'first', now + 60_000)
  assert.equal(cancelled.ok, true)
  assert.equal(cancelled.booking.status, 'cancelled')
  assert.equal(cancelDemoBooking(storage, stations, 'first', now + 120_000).ok, false)
  assert.equal(createDemoBooking(storage, stations, draft, { now: now + 120_000, id: 'replacement' }).ok, true)
  assert.equal(cancelDemoBooking(storage, stations, 'replacement', slotTimestamp(draft.date, '10:00')).ok, false)
  assert.equal(cancelDemoBooking(storage, stations, 'replacement', slotTimestamp(draft.date, '11:00')).ok, false)
  assert.equal(cancelDemoBooking(storage, stations, 'missing', now).ok, false)
  assert.equal(cancelDemoBooking(storage, stations, 'replacement', now - 1).ok, false)
})

test('history has stable upcoming, in-progress, past and cancelled status boundaries', () => {
  const booking = savedBooking()
  assert.equal(bookingStatus(booking, now), 'upcoming')
  assert.equal(bookingStatus(booking, Date.parse(booking.startAt)), 'in-progress')
  assert.equal(bookingStatus(booking, Date.parse(booking.endAt)), 'past')
  assert.equal(bookingStatus({ ...booking, status: 'cancelled' }, now), 'cancelled')
  assert.equal(normalizeBookings([booking], stations).bookings.length, 1)
})

test('invalid, stale and duplicate saved records are ignored without crashing', () => {
  const booking = savedBooking()
  const records = [booking, booking, null, { ...booking, id: 'bad-date', startAt: 'bad' },
    { ...booking, id: 'stale-station', stationId: 99 }, { ...booking, id: 'stale-charger', chargerId: 'gone' },
    { ...booking, id: 'bad-status', status: 'paid' }, { ...booking, id: 'bad-created', createdAt: booking.endAt },
    { ...booking, id: 'no-cancellation', status: 'cancelled' }]
  const storage = memoryStorage(JSON.stringify({ version: 1, bookings: records }))
  const result = loadBookings(storage, stations)
  assert.equal(result.ready, true)
  assert.deepEqual(result.bookings, [booking])
  assert.ok(result.warning.includes('8'))
  assert.equal(storage.writes, 0)
})

test('corrupt or unsupported storage is not overwritten and write failures never confirm a booking', () => {
  for (const raw of ['{broken', 'null', '[]', '{"version":2,"bookings":[]}', '{"version":1,"bookings":{}}']) {
    const storage = memoryStorage(raw)
    assert.equal(loadBookings(storage, stations).ready, false)
    assert.equal(createDemoBooking(storage, stations, draft, { now }).ok, false)
    assert.equal(storage.getItem(BOOKINGS_KEY), raw)
    assert.equal(storage.writes, 0)
  }
  const blockedRead = { getItem() { throw new Error('blocked') } }
  assert.equal(loadBookings(blockedRead, stations).ready, false)
  const blockedWrite = { getItem() { return null }, setItem() { throw new Error('quota') } }
  const result = createDemoBooking(blockedWrite, stations, draft, { now })
  assert.equal(result.ok, false)
  assert.equal(result.booking, undefined)
  assert.equal(result.snapshot.bookings.length, 0)
})

test('a detected intervening storage write refreshes state without replacing other bookings', () => {
  let reads = 0
  let writes = 0
  const other = JSON.stringify({ version: 1, bookings: [savedBooking()] })
  const changing = { getItem() { reads++; return reads === 1 ? null : other }, setItem() { writes++ } }
  const result = createDemoBooking(changing, stations, { ...draft, time: '12:00' }, { now, id: 'later' })
  assert.equal(result.ok, false)
  assert.equal(writes, 0)
  assert.equal(result.snapshot.bookings.length, 1)
})

test('failed cancellation writes keep the original active booking and its conflict', () => {
  const booking = savedBooking()
  const raw = JSON.stringify({ version: 1, bookings: [booking] })
  const storage = { getItem() { return raw }, setItem() { throw new Error('quota') } }
  const result = cancelDemoBooking(storage, stations, booking.id, now + 60_000)
  assert.equal(result.ok, false)
  assert.equal(result.booking, undefined)
  assert.equal(loadBookings(storage, stations).bookings[0].status, 'active')
  assert.equal(validateBooking(draft, result.snapshot.bookings, stations, now).valid, false)
})
