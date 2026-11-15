import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'
import { bookingDates, slotTimestamp } from '../src/utils/bookingTime.js'

const stations = JSON.parse(readFileSync(new URL('../src/data/stations.json', import.meta.url), 'utf8'))
const manager = { bookings: [], ready: true, pending: false, error: '', warning: '', refresh() {}, async create() {}, async cancel() {} }

test('booking screens render real charger data, validation controls and history states', async (t) => {
  const vite = await createServer({
    cacheDir: `${process.cwd()}/.local/test-cache/${process.pid}`,
    // SSR rendering tests do not need browser dependency pre-bundling.
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const { default: Booking } = await vite.ssrLoadModule('/src/pages/Booking.jsx')
    const { default: BookingForm } = await vite.ssrLoadModule('/src/components/BookingForm.jsx')
    const { default: MyBookings } = await vite.ssrLoadModule('/src/pages/MyBookings.jsx')
    const { default: ChargerList } = await vite.ssrLoadModule('/src/components/ChargerList.jsx')
    const { default: Navbar } = await vite.ssrLoadModule('/src/components/Navbar.jsx')
    const render = (path, element) => renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, element))

    await t.test('every charger has its own correctly encoded booking link', () => {
      for (const station of stations) {
        const html = render(`/station/${station.id}`, h(ChargerList, { stationId: station.id, chargers: station.chargers, allowDemoBooking: station.isDemoData }))
        assert.equal((html.match(/class="charger-book-link"/g) ?? []).length, station.chargers.length)
        for (const charger of station.chargers) {
          assert.ok(html.includes(`/booking?station=${station.id}&amp;charger=${charger.id}`))
        }
      }
    })
    await t.test('booking form shows selected charger, seven IST dates and four durations', () => {
      const station = stations[0]
      const html = render('/booking', h(BookingForm, { station, charger: station.chargers[2], manager, now: Date.now() }))
      assert.ok(html.includes('Asia/Kolkata'))
      const dateSelect = html.match(/id="booking-date"[^>]*>([\s\S]*?)<\/select>/)?.[1] || ''
      assert.equal((dateSelect.match(/<option /g) ?? []).length, 7)
      for (const duration of [30, 60, 90, 120]) assert.ok(html.includes(`${duration} minutes`))
      assert.ok(html.includes('Confirm demo booking'))
    })
    await t.test('missing stations and chargers give a useful return path without a form', () => {
      for (const path of ['/booking', '/booking?station=999&charger=gone', '/booking?station=1&charger=gone']) {
        const html = render(path, h(Booking, { manager }))
        assert.ok(html.includes('Choose a valid charger'))
        assert.ok(!html.includes('Confirm demo booking'))
      }
    })
    await t.test('storage errors disable booking confirmation and offer a retry action', () => {
      const html = render('/booking?station=1&charger=st1-c1', h(Booking, { manager: { ...manager, ready: false, error: 'Storage is blocked.' } }))
      assert.ok(html.includes('Storage is blocked.'))
      assert.ok(html.includes('Retry saved bookings'))
      assert.ok(!html.includes('Confirm demo booking'))
      assert.ok(html.includes('Choose a valid charger'))
    })
    await t.test('My Bookings separates upcoming, past and cancelled records and links to stations', () => {
      const now = Date.now()
      const future = slotTimestamp(bookingDates(now)[1], '10:00')
      const old = slotTimestamp(bookingDates(now - 3 * 86_400_000)[0], '10:00')
      const record = (id, start, status = 'active') => ({ id, stationId: 1, chargerId: 'st1-c1',
        startAt: new Date(start).toISOString(), endAt: new Date(start + 60 * 60_000).toISOString(),
        createdAt: new Date(start - 86_400_000).toISOString(), status, cancelledAt: status === 'cancelled' ? new Date(start - 60_000).toISOString() : null })
      const html = render('/bookings', h(MyBookings, { manager: { ...manager, bookings: [
        record('future-demo', future), record('past-demo', old), record('cancelled-demo', future, 'cancelled'),
      ] } }))
      assert.ok(html.includes('bookings-upcoming'))
      assert.ok(html.includes('bookings-past'))
      assert.ok(html.includes('bookings-cancelled'))
      assert.equal((html.match(/>Cancel demo booking<\/button>/g) ?? []).length, 1)
      assert.ok(html.includes('href="/station/1"'))
      assert.ok(html.includes('future-demo'))
      assert.ok(html.includes('IST'))
      assert.ok(render('/bookings', h(MyBookings, { manager })).includes('No demo bookings yet'))
      assert.ok(render('/bookings', h(MyBookings, { manager: { ...manager, ready: false } })).includes('Saved bookings are unavailable'))
    })
    await t.test('My Bookings is an accessible primary navigation link', () => {
      const html = render('/bookings', h(Navbar, { favoriteCount: 0, compareCount: 0, onShowFavorites() {} }))
      assert.ok(html.includes('href="/bookings"'))
      assert.ok(html.includes('aria-label="My Bookings" aria-current="page"'))
    })
  } finally { await vite.close() }
})
