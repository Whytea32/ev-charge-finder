import assert from 'node:assert/strict'
import test from 'node:test'
import { getArchivedStations, getKnownStations, getStationById, getStationModels, getStations, setPublishedStations } from '../src/data/stationRepository.js'
import { isValidLocation } from '../src/utils/distance.js'
import { canBookDemoCharger } from '../src/data/stationAdapter.js'
import { BOOKINGS_KEY, cancelDemoBooking, loadBookings } from '../src/utils/bookingStorage.js'
import { loadFavorites } from '../src/utils/stationTools.js'
import { MAX_CATALOG_RECORDS } from '../src/data/catalogPaging.js'

test('public discovery contains only sourced real stations, with archived demo aliases kept outside it', () => {
  const stations = getStations()
  assert.ok(stations.length > 0 && stations.length <= MAX_CATALOG_RECORDS)
  assert.equal(getArchivedStations().length, 36)
  assert.equal(getKnownStations().length, stations.length + 36)
  assert.equal(new Set(getKnownStations().map((s) => s.id)).size, getKnownStations().length)
  for (const station of stations) {
    assert.ok(isValidLocation(station))
    assert.equal(station.isDemoData, false)
    assert.ok(station.sources.length > 0)
    assert.ok(station.sources.every((source) => source.license.redistributionAllowed))
    assert.strictEqual(getStationById(station.id), station)
    for (const charger of station.chargers) assert.equal(canBookDemoCharger(station, charger), false)
  }
  for (const archived of getArchivedStations()) {
    assert.equal(archived.archived, true)
    assert.strictEqual(getStationById(String(archived.id)), archived)
    assert.ok(!stations.includes(archived))
    assert.ok(archived.chargers.every((charger) => !canBookDemoCharger(archived, charger)))
  }
})
test('invalid, duplicate and reserved public identities cannot overwrite a valid catalogue', () => {
  const original = getStations(), models = getStationModels()
  for (const invalid of [null, [{ schemaVersion: 99 }], [models[0], models[0]], [{ ...models[0], id: 'demo:1' }], [{ ...models[0], id: '1' }], [{ ...models[0], publicationStatus: 'draft' }]]) {
    assert.throws(() => setPublishedStations(invalid))
    assert.strictEqual(getStations(), original)
  }
})
test('archived upcoming demo bookings remain readable and cancellable without permitting new bookings', () => {
  const record = { id: 'legacy-history', stationId: 1, chargerId: 'st1-c1', startAt: '2099-11-15T04:30:00.000Z', endAt: '2099-11-15T05:30:00.000Z', createdAt: '2026-11-14T00:00:00.000Z', status: 'active', cancelledAt: null }
  let raw = JSON.stringify({ version: 1, bookings: [record] })
  const storage = { getItem: () => raw, setItem: (_, value) => { raw = value } }
  assert.deepEqual(loadBookings(storage, getKnownStations()).bookings, [record])
  const result = cancelDemoBooking(storage, getKnownStations(), record.id, Date.parse('2026-11-15T00:00:00.000Z'))
  assert.equal(result.ok, true)
  assert.equal(JSON.parse(raw).bookings[0].status, 'cancelled')
  assert.ok(BOOKINGS_KEY.endsWith(':v1'))
})

test('offline favourite loading retains unresolved valid IDs using one storage read', () => {
  let reads = 0
  const storage = { getItem() { reads++; return JSON.stringify([1, 'ocm:future-source', 999, -1, '', '  bad ', 'x'.repeat(257), 'bad\u0000id', 1]) } }
  assert.deepEqual(loadFavorites(storage, [1], true), { ids: [1, 'ocm:future-source', 999], error: '' })
  assert.equal(reads, 1)
  assert.deepEqual(loadFavorites(storage, [1]).ids, [1])
})
