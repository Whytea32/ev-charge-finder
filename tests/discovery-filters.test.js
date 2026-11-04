import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { filterStations } from '../src/utils/filterStations.js'
import { sortStations } from '../src/utils/sortStations.js'
import {
  getDetailPath,
  getStationPrice,
  matchesChargerFilters,
  readChargerFilters,
} from '../src/utils/chargers.js'

// Keep the original eight as regression fixtures while the full dataset grows.
const stations = JSON.parse(readFileSync(new URL('../src/data/stations.json', import.meta.url), 'utf8'))
  .filter((station) => station.id <= 8)
const ids = (list) => list.map((station) => station.id)

test('existing search and power filters keep their results', () => {
  assert.equal(filterStations(stations).length, 8)
  assert.equal(filterStations(stations, 60).length, 5)
  assert.equal(filterStations(stations, 90).length, 4)
  assert.equal(filterStations(stations, 120).length, 4)
  assert.deepEqual(ids(filterStations(stations, 'all', '  PUNE   baner  ')), [1])
  assert.deepEqual(filterStations(stations, 'all', 'no such station'), [])
})

test('connector filtering retains only matching charger units', () => {
  const result = filterStations(stations, 'all', '', { connector: 'CHAdeMO' })
  assert.deepEqual(ids(result), [4, 6])
  assert.deepEqual(result.map((station) => station.matchingChargers.length), [1, 1])
  assert.ok(result.every((station) => station.matchingChargers.every((c) => c.connectorType === 'CHAdeMO')))
})

test('available-only excludes occupied, offline and unknown statuses', () => {
  const result = filterStations(stations, 'all', '', { availableOnly: true })
  assert.deepEqual(ids(result), [1, 2, 3, 5, 6, 7])
  assert.ok(result.every((station) => station.matchingChargers.every((c) => c.demoStatus === 'available')))
  for (const demoStatus of [undefined, null, 'occupied', 'offline', 'unrecognized']) {
    assert.equal(matchesChargerFilters({ demoStatus }, 'all', { availableOnly: true }), false)
  }
})

test('all criteria must match one unit, not different units at the station', () => {
  const mixedStation = {
    id: 100,
    name: 'Mixed units',
    address: 'Pune',
    chargers: [
      { ratedPowerKw: 60, connectorType: 'CCS2', demoStatus: 'available' },
      { ratedPowerKw: 120, connectorType: 'CHAdeMO', demoStatus: 'available' },
      { ratedPowerKw: 120, connectorType: 'CCS2', demoStatus: 'occupied' },
    ],
  }
  assert.deepEqual(
    filterStations([mixedStation], 120, '', { connector: 'CCS2', availableOnly: true }),
    [],
  )
  assert.equal(filterStations([mixedStation], 120, '', { connector: 'CCS2' }).length, 1)
})

test('combined filters return exact expected units for the demo stations', () => {
  const options = { connector: 'CCS2', availableOnly: true }
  assert.deepEqual(ids(filterStations(stations, 60, '', options)), [1, 7])
  assert.deepEqual(ids(filterStations(stations, 90, '', options)), [3, 5, 6])
  assert.deepEqual(ids(filterStations(stations, 120, '', options)), [1, 2, 5])
  assert.deepEqual(filterStations(stations, 60, '', { connector: 'CHAdeMO', availableOnly: true }), [])
  assert.deepEqual(ids(filterStations(stations, 60, 'pune baner', options)), [1])
})

test('price and power sorting use only units matching the complete filter', () => {
  const options = { connector: 'CCS2', availableOnly: true }
  const filtered = filterStations(stations, 'all', '', options)
  const byPrice = sortStations(filtered, 'price')
  assert.deepEqual(ids(byPrice), [7, 1, 6, 3, 5, 2])
  assert.deepEqual(byPrice.map(getStationPrice), [16, 18, 20, 21, 22, 24])
  // ChargeNest's cheaper 60 kW unit is offline, so it must not affect price sorting.
  assert.equal(getStationPrice(filtered.find((station) => station.id === 2)), 24)
  assert.deepEqual(ids(sortStations(filtered, 'power')).slice(0, 3), [1, 2, 5])
})

test('empty and unknown charger data stay visible only when no charger filter applies', () => {
  const incomplete = [{ id: 10, name: 'No units', address: 'Pune' }]
  assert.equal(filterStations(incomplete).length, 1)
  assert.deepEqual(filterStations(incomplete, 60), [])
  assert.deepEqual(filterStations(incomplete, 'all', '', { connector: 'CCS2' }), [])
  assert.deepEqual(filterStations(incomplete, 'all', '', { availableOnly: true }), [])
  assert.deepEqual(filterStations(stations, 'all', '', { connector: 'Type 2' }), [])
})

test('clearing charger filters restores all stations without changing source data', () => {
  const before = structuredClone(stations)
  const narrowed = filterStations(stations, 60, '', { connector: 'CCS2', availableOnly: true })
  sortStations(narrowed, 'price')
  const cleared = filterStations(stations, 'all', '', { connector: 'all', availableOnly: false })
  assert.equal(cleared.length, 8)
  assert.equal(cleared[0].matchingChargers.length, 3)
  assert.deepEqual(stations, before)
})

test('detail links preserve combined filters and identify the same matching units', () => {
  const filters = { connector: 'CCS2', availableOnly: true }
  const [station] = filterStations(stations, 120, 'baner', filters)
  const path = getDetailPath(station.id, 120, filters)
  assert.equal(path, '/station/1?power=120&connector=CCS2&available=true')
  const parsed = readChargerFilters(new URL(path, 'https://example.test').searchParams)
  assert.deepEqual(parsed, { powerFilter: 120, chargerFilters: filters })
  assert.deepEqual(
    station.chargers.filter((c) => matchesChargerFilters(c, parsed.powerFilter, parsed.chargerFilters)),
    station.matchingChargers,
  )
  assert.equal(getDetailPath(1), '/station/1')
  assert.equal(getDetailPath(1, 60), '/station/1?power=60')
})

test('detail links encode connector names and safely default malformed parameters', () => {
  const path = getDetailPath(1, 'all', { connector: 'Type 2 & CCS2' })
  assert.equal(new URL(path, 'https://example.test').searchParams.get('connector'), 'Type 2 & CCS2')
  for (const query of ['', 'power=', 'power=NaN', 'power=Infinity', 'power=garbage']) {
    assert.equal(readChargerFilters(new URLSearchParams(query)).powerFilter, 'all')
  }
  assert.deepEqual(readChargerFilters(new URLSearchParams('connector=&available=false')), {
    powerFilter: 'all',
    chargerFilters: { connector: 'all', availableOnly: false },
  })
})
