import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { getStationById, getArchivedStations as getStations } from '../src/data/stationRepository.js'
import { FAVORITES_KEY, loadFavorites } from '../src/utils/stationTools.js'
import { BOOKINGS_KEY, loadBookings } from '../src/utils/bookingStorage.js'
import { findBookingCharger } from '../src/utils/bookings.js'

const originalStations = JSON.parse(readFileSync(new URL('../src/data/stations.json', import.meta.url), 'utf8'))

function assertLegacyFields(stations) {
  for (const original of originalStations) {
    const station = stations.find((item) => item.id === original.id)
    for (const [key, value] of Object.entries(original)) {
      if (key !== 'chargers') assert.deepEqual(station[key], value)
    }
    assert.deepEqual(station.chargers.map((charger) => charger.id), original.chargers.map((charger) => charger.id))
    for (const charger of original.chargers) {
      const view = station.chargers.find((item) => item.id === charger.id)
      for (const [key, value] of Object.entries(charger)) assert.deepEqual(view[key], value)
    }
  }
}

test('repository preserves every station and charger field, order and ID', () => {
  assertLegacyFields(getStations())
  assert.equal(getStations().length, 36)
  assert.equal(getStations().flatMap((station) => station.chargers).length, 91)
})

test('repository returns a stable shared snapshot and resolves numeric and URL IDs', () => {
  const stations = getStations()
  assert.strictEqual(getStations(), stations)
  for (const station of stations) {
    assert.strictEqual(getStationById(station.id), station)
    assert.strictEqual(getStationById(String(station.id)), station)
    for (const charger of station.chargers) {
      assert.strictEqual(findBookingCharger(stations, station.id, charger.id).charger, charger)
    }
  }
  assertLegacyFields(stations)
})

test('unknown or malformed station IDs return undefined', () => {
  for (const id of [99999, '99999', undefined, null, '', '01', '1.0', '1x', ' 1 ', NaN, {}, [1]]) {
    assert.equal(getStationById(id), undefined)
  }
})

test('existing favorites and active, past and cancelled bookings load without rewriting storage', () => {
  const records = [
    { id: 'existing-active', stationId: 1, chargerId: 'st1-c1',
      startAt: '2099-11-05T04:30:00.000Z', endAt: '2099-11-05T05:30:00.000Z',
      createdAt: '2099-11-05T03:00:00.000Z', status: 'active', cancelledAt: null },
    { id: 'existing-past', stationId: 36, chargerId: 'st36-c1',
      startAt: '2026-11-05T04:30:00.000Z', endAt: '2026-11-05T05:30:00.000Z',
      createdAt: '2026-11-05T03:00:00.000Z', status: 'active', cancelledAt: null },
    { id: 'existing-cancelled', stationId: 9, chargerId: 'st9-c1',
      startAt: '2099-11-05T04:30:00.000Z', endAt: '2099-11-05T05:30:00.000Z',
      createdAt: '2099-11-05T03:00:00.000Z', status: 'cancelled', cancelledAt: '2099-11-05T03:30:00.000Z' },
  ]
  const values = new Map([
    [FAVORITES_KEY, '[1,9,36]'],
    [BOOKINGS_KEY, JSON.stringify({ version: 1, bookings: records })],
  ])
  const storage = {
    getItem(key) { return values.get(key) ?? null },
    setItem() { assert.fail('Reading existing records must not rewrite storage') },
  }
  const favorites = loadFavorites(storage, getStations().map((station) => station.id))
  assert.deepEqual(favorites, { ids: [1, 9, 36], error: '' })
  const bookings = loadBookings(storage, getStations())
  assert.equal(bookings.ready, true)
  assert.equal(bookings.warning, '')
  assert.deepEqual(bookings.bookings, records)
  for (const id of favorites.ids) assert.equal(getStationById(id).id, id)
  for (const booking of bookings.bookings) {
    const { station, charger } = findBookingCharger(getStations(), booking.stationId, booking.chargerId)
    assert.strictEqual(getStationById(String(booking.stationId)), station)
    assert.equal(charger.id, booking.chargerId)
  }
})
