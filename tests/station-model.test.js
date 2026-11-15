import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import fixture from './fixtures/station-v1.json' with { type: 'json' }
import { STATION_SCHEMA_VERSION, normalizeStation, normalizeStationDataset, safeSourceUrl } from '../src/data/stationModel.js'
import { canBookDemoCharger, getEquipmentCountLabel, getEquipmentNoun, toStationView } from '../src/data/stationAdapter.js'
import { getStationById, getArchivedModels as getStationModels, getArchivedStations as getStations } from '../src/data/stationRepository.js'
import { sortStations } from '../src/utils/sortStations.js'
import { filterStations } from '../src/utils/filterStations.js'
import { getAvailabilitySummary, getDetailPath, getMaxPower, getPriceLabel, getStationPrice, getStatusKey } from '../src/utils/chargers.js'
import { FAVORITES_KEY, loadFavorites, storeFavorites, toggleStationId } from '../src/utils/stationTools.js'
import { BOOKINGS_KEY, createDemoBooking, loadBookings } from '../src/utils/bookingStorage.js'
import { bookingSlots, validateBooking } from '../src/utils/bookings.js'

const toView = (record) => toStationView(normalizeStation(record))
const now = Date.parse('2026-11-12T03:00:00Z')
const draft = { date: '2026-11-12', time: '10:00', durationMinutes: 60 }

test('legacy demos upgrade without changing numeric aliases, routes or charger identities', () => {
  const original = JSON.parse(readFileSync(new URL('../src/data/stations.json', import.meta.url), 'utf8'))
  assert.equal(STATION_SCHEMA_VERSION, 1)
  assert.equal(getStationModels().length, 36)
  assert.strictEqual(getStationModels(), getStationModels())
  for (const record of original) {
    const model = normalizeStation(record)
    const view = toStationView(model)
    assert.equal(model.id, `demo:${record.id}`)
    assert.equal(view.id, record.id)
    assert.equal(view.schemaVersion, 1)
    assert.deepEqual(view.chargers.map((c) => c.id), record.chargers.map((c) => c.id))
    assert.equal(getEquipmentCountLabel(view), String(record.chargers.length))
    assert.strictEqual(getStationById(model.id), getStationById(record.id))
    assert.equal(model.verification.verifiedAt, null)
    assert.deepEqual(model.sources, [])
  }
})

test('normalized discovery preserves every legacy filter and sort result', () => {
  const original = JSON.parse(readFileSync(new URL('../src/data/stations.json', import.meta.url), 'utf8'))
  const signature = (stations) => stations.map((station) => ({
    id: station.id, chargers: station.matchingChargers.map((charger) => charger.id),
  }))
  for (const power of ['all', 22, 60, 90, 120]) {
    for (const connector of ['all', 'CCS2', 'CHAdeMO', 'Type 2']) {
      for (const availableOnly of [false, true]) {
        for (const maxPrice of [null, 0, 18, 24]) {
          const filters = { connector, availableOnly, maxPrice }
          const before = filterStations(original, power, '', filters)
          const after = filterStations(getStations(), power, '', filters)
          for (const sort of ['default', 'power', 'price', 'rating', 'distance']) {
            assert.deepEqual(signature(sortStations(after, sort)), signature(sortStations(before, sort)))
          }
        }
      }
    }
  }
})

test('unsupported versions, invalid identities and duplicate aliases are reported', () => {
  for (const record of [null, {}, { ...fixture, schemaVersion: 999 }, { ...fixture, id: {} }, { ...fixture, id: String.fromCharCode(0xd800) }, { ...fixture, id: 'x'.repeat(257) }, { id: 1, isDemoData: false }]) {
    assert.equal(normalizeStation(record), null)
  }
  const demo = { id: 1, isDemoData: true, chargers: [] }
  const result = normalizeStationDataset([fixture, fixture, demo, { ...fixture, id: '1' }, null])
  assert.equal(result.stations.length, 2)
  assert.equal(result.issues.length, 3)
  assert.equal(normalizeStationDataset(null).issues.length, 1)
  assert.equal(normalizeStation({ ...fixture, publicationStatus: undefined }).publicationStatus, 'draft')
})

test('normalization is non-mutating, idempotent and preserves unknowns', () => {
  const original = structuredClone(fixture)
  const model = normalizeStation(fixture)
  assert.deepEqual(normalizeStation(model), model)
  assert.deepEqual(fixture, original)
  assert.equal(model.verification.verifiedAt, null)
  assert.equal(model.rating, null)
  assert.deepEqual(model.location, { lat: null, lng: null, accuracyMeters: null })
  assert.equal(model.connectionGroups[1].quantity, null)
})

test('malformed optional fields are safe primitives and invalid coordinates stay unknown', () => {
  const record = { ...fixture, name: {}, address: [], area: 42, rating: -1,
    location: { lat: '18.52', lng: 999, accuracyMeters: -1 }, access: { type: 'invented', hours: {} },
    sources: [null, {}, { provider: 'Fixture', stationId: 'id', importedAt: 'yesterday',
      url: 'javascript:alert(1)', license: { name: {}, url: 'data:text/html,bad' } }],
    verification: { verifiedAt: 'bad', evidenceUrl: 'file:///test' },
    evses: [null, { id: 'u', connectors: [null, { id: 'c', ratedPowerKw: -60, type: {}, tariff: { amount: -1 } }] }],
    connectionGroups: [{ id: 'g', quantity: '4', ratedPowerKw: Infinity }] }
  const model = normalizeStation(record)
  const view = toStationView(model)
  assert.equal(view.name, 'Station name not listed')
  assert.equal(view.address, 'Address not listed')
  assert.equal(view.area, '')
  assert.equal(view.rating, null)
  assert.equal(view.access.type, 'unknown')
  assert.equal(view.access.hours, null)
  assert.equal(view.lat, null)
  assert.equal(view.lng, null)
  assert.equal(view.chargers[0].connectorType, null)
  assert.equal(view.chargers[0].ratedPowerKw, null)
  assert.equal(view.chargers[0].pricePerKwh, null)
  assert.equal(view.chargers[1].quantity, null)
  assert.equal(getStationPrice(view), null)
  assert.equal(getMaxPower(view.chargers), null)
  assert.equal(model.sources.length, 1)
  assert.equal(model.sources[0].url, null)
  assert.equal(model.sources[0].importedAt, null)
  assert.equal(model.sources[0].license.redistributionAllowed, false)
})

test('duplicate child IDs are never expanded into additional units or connector rows', () => {
  const model = normalizeStation({ ...fixture, evses: [fixture.evses[0], fixture.evses[0]],
    connectionGroups: [fixture.connectionGroups[0], fixture.connectionGroups[0]] })
  assert.equal(model.evses.length, 1)
  assert.equal(model.connectionGroups.length, 1)
  const withDuplicates = normalizeStation({ ...fixture, evses: [{ id: 'u',
    connectors: [fixture.evses[0].connectors[0], fixture.evses[0].connectors[0]] }] })
  assert.equal(withDuplicates.evses[0].connectors.length, 1)
  assert.equal(normalizeStation({ ...fixture, isDemoData: true, evses: [
    { id: 'a', connectors: [{ id: 'a', legacyId: 'duplicate' }] },
    { id: 'b', connectors: [{ id: 'b', legacyId: 'duplicate' }] },
  ] }), null)
})

test('aggregate quantities remain groups and retain unknown individual unit counts', () => {
  const station = toView(fixture)
  assert.equal(station.chargers.length, 4)
  assert.deepEqual(station.equipmentSummary, { unitCount: 1, groupCount: 2 })
  assert.equal(station.chargers[2].quantity, 4)
  assert.equal(station.chargers[2].recordKind, 'aggregate')
  assert.equal(station.chargers[3].quantity, null)
  assert.equal(station.chargers[2].unitId, null)
  assert.equal(getEquipmentNoun(station.chargers), 'connector options')
  assert.equal(getEquipmentCountLabel(station), '1 identified unit + 2 connection groups')
  assert.equal(getEquipmentCountLabel(toView({ ...fixture, evses: [] })), 'Unit count unknown · 2 connection groups')
  assert.equal(getEquipmentCountLabel(toView({ ...fixture, evses: [], connectionGroups: [] })), 'Unknown')
})

test('all filters match one connector while preserving the parent unit identity', () => {
  const station = toView(fixture)
  assert.equal(station.chargers[0].unitId, station.chargers[1].unitId)
  assert.notEqual(station.chargers[0].id, station.chargers[1].id)
  assert.equal(filterStations([station], 60, '', { connector: 'Type 2' }).length, 0)
  const [match] = filterStations([station], 22, '', { connector: 'Type 2' })
  assert.equal(match.matchingChargers.length, 1)
  assert.equal(match.matchingChargers[0].unitId, 'fixture-unit-1')
  assert.equal(filterStations([station], 22, '', { connector: 'Type 2', maxPrice: 100 }).length, 0)
  assert.equal(filterStations([station], 60, '', { connector: 'CCS2', maxPrice: 18 }).length, 1)
  assert.equal(filterStations([station], 120, '', { connector: 'CHAdeMO' }).length, 1)
  assert.equal(filterStations([station], 'all', '', { radiusKm: 5 }).length, 0)
})

test('operational status never implies occupancy and non-energy tariffs are retained', () => {
  const station = toView(fixture)
  assert.equal(station.chargers[0].operationalStatus.state, 'operational')
  assert.ok(station.chargers.every((c) => getStatusKey(c) === 'unknown'))
  assert.deepEqual(getAvailabilitySummary(station.chargers), { text: 'Availability unknown', tone: 'unknown' })
  assert.equal(filterStations([station], 'all', '', { availableOnly: true }).length, 0)
  assert.equal(station.chargers[1].tariff.unit, 'hour')
  assert.equal(station.chargers[1].tariff.amount, 99)
  assert.equal(station.chargers[1].pricePerKwh, null)
  assert.equal(getPriceLabel([station.chargers[1]]), 'Price N/A')
  assert.equal(toView({ ...fixture, evses: [{ id: 'u', connectors: [{ id: 'c',
    tariff: { currency: 'USD', unit: 'kWh', amount: 5 } }] }] }).chargers[0].pricePerKwh, null)
  assert.equal(getPriceLabel([{ pricePerKwh: -5 }]), 'Price N/A')
  assert.equal(getMaxPower([{ ratedPowerKw: -5 }, { ratedPowerKw: 0 }]), null)
  assert.equal(getAvailabilitySummary([{ demoStatus: 'offline' }, {}]).tone, 'unknown')
})

test('provider provenance, license and source timestamps stay distinct from independent verification', () => {
  const model = normalizeStation(fixture)
  assert.equal(model.sources[0].importedAt, '2026-11-12T04:30:00.000Z')
  assert.equal(model.sources[0].sourceVerifiedAt, '2025-01-01T00:00:00.000Z')
  assert.equal(model.sources[0].license.name, 'Fixture license')
  assert.equal(model.sources[0].license.redistributionAllowed, true)
  assert.equal(model.verification.verifiedAt, null)
  const own = normalizeStation({ ...fixture, verification: { verifiedAt: '2026-11-11T10:00:00Z', method: 'Synthetic check' } })
  assert.equal(own.verification.verifiedAt, '2026-11-11T10:00:00.000Z')
})

test('source links accept HTTP(S) and reject executable URLs and credentials', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,test', 'file:///test', 'https://user:pass@example.test', {}, null, '/relative']) {
    assert.equal(safeSourceUrl(url), null)
  }
  assert.equal(safeSourceUrl('https://example.test/source'), 'https://example.test/source')
})

test('opaque string station IDs work in routes, favorites and comparison alongside legacy IDs', () => {
  const station = toView(fixture)
  const valid = [1, station.id]
  const values = new Map([[FAVORITES_KEY, JSON.stringify([1, station.id])]])
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  assert.deepEqual(loadFavorites(storage, valid).ids, valid)
  assert.equal(storeFavorites(storage, valid), '')
  assert.deepEqual(toggleStationId([1], station.id, valid, 3), valid)
  assert.deepEqual(toggleStationId(valid, station.id, valid, 3), [1])
  assert.equal(getDetailPath(station.id), '/station/fixture%3Asynthetic%2Fstation-1')
  assert.equal(getStationById(1).id, 1)
  assert.equal(getStations().length, 36)
})

test('direct booking saves reject real stations and aggregate groups without writing storage', () => {
  const station = toView(fixture)
  const storage = { getItem() { return null }, setItem() { assert.fail('An ineligible booking must not write storage') } }
  for (const charger of station.chargers) {
    assert.equal(canBookDemoCharger(station, charger), false)
    assert.equal(createDemoBooking(storage, [station], { ...draft, stationId: station.id, chargerId: charger.id }, { now }).ok, false)
  }
  const demo = toView({ ...fixture, isDemoData: true })
  for (const charger of demo.chargers.filter((c) => c.recordKind === 'aggregate')) {
    assert.equal(canBookDemoCharger(demo, charger), false)
    assert.equal(createDemoBooking(storage, [demo], { ...draft, stationId: demo.id, chargerId: charger.id }, { now }).ok, false)
  }
})

test('multi-connector demo reservations conflict on parent EVSE, preserve adjacency and round-trip string IDs', () => {
  const station = toView({ ...fixture, isDemoData: true })
  const values = new Map()
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  const selected = { ...draft, stationId: station.id, chargerId: station.chargers[0].id }
  const result = createDemoBooking(storage, [station], selected, { now, id: 'multi-connector-demo' })
  assert.equal(result.ok, true)
  const anotherConnector = { ...selected, chargerId: station.chargers[1].id }
  assert.equal(validateBooking(anotherConnector, [result.booking], [station], now).valid, false)
  assert.equal(bookingSlots(anotherConnector, [result.booking], now, [station]).find((s) => s.time === '10:00').reason, 'Booked in this browser')
  assert.equal(validateBooking({ ...anotherConnector, time: '11:00' }, [result.booking], [station], now).valid, true)
  assert.deepEqual(loadBookings(storage, [station]).bookings, [result.booking])
  assert.equal(JSON.parse(values.get(BOOKINGS_KEY)).version, 1)
})
