import assert from 'node:assert/strict'
import test from 'node:test'
import { filterStations } from '../src/utils/filterStations.js'
import { getDistanceKm, isValidLocation } from '../src/utils/distance.js'
import { getDetailPath, readChargerFilters } from '../src/utils/chargers.js'

const station = { id: 1, name: 'Test', address: 'Pune', area: 'Test area', distanceKm: 5, chargers: [
  { ratedPowerKw: 60, connectorType: 'CCS2', pricePerKwh: 10, demoStatus: 'available' },
  { ratedPowerKw: 120, connectorType: 'CCS2', pricePerKwh: 24, demoStatus: 'available' },
  { ratedPowerKw: 60, connectorType: 'Type 2' },
] }

test('price ceiling applies to the same charger and excludes unpriced chargers', () => {
  assert.equal(filterStations([station], 60, '', { maxPrice: 10 })[0].matchingChargers.length, 1)
  assert.deepEqual(filterStations([station], 120, '', { maxPrice: 10 }), [])
  assert.deepEqual(filterStations([station], 'all', '', { connector: 'Type 2', maxPrice: 30 }), [])
  for (const maxPrice of [-1, NaN, Infinity]) {
    assert.deepEqual(filterStations([station], 'all', '', { maxPrice }), [])
  }
  assert.equal(filterStations([station], 'all', '', { maxPrice: null })[0].matchingChargers.length, 3)
})

test('radius includes the boundary and rejects unknown or invalid distances', () => {
  assert.equal(filterStations([station], 'all', '', { radiusKm: 5 }).length, 1)
  assert.deepEqual(filterStations([station], 'all', '', { radiusKm: 4.99 }), [])
  for (const distanceKm of [null, undefined, NaN, Infinity, -1]) {
    assert.deepEqual(filterStations([{ ...station, distanceKm }], 'all', '', { radiusKm: 5 }), [])
  }
  assert.equal(filterStations([station], 60, 'test area', { radiusKm: 5, maxPrice: 10 }).length, 1)
})

test('distance uses only valid coordinate pairs and remains finite at extremes', () => {
  assert.equal(isValidLocation({ lat: 0, lng: 0 }), true)
  for (const point of [null, {}, { lat: '18', lng: 73 }, { lat: 91, lng: 0 }, { lat: 0, lng: Infinity }]) {
    assert.equal(isValidLocation(point), false)
    assert.equal(getDistanceKm(point, { lat: 0, lng: 0 }), null)
  }
  assert.equal(getDistanceKm({ lat: 18.5, lng: 73.8 }, { lat: 18.5, lng: 73.8 }), 0)
  assert.ok(Number.isFinite(getDistanceKm({ lat: 90, lng: 0 }, { lat: -90, lng: 180 })))
})

test('maximum price survives detail links, including zero and fractional prices', () => {
  for (const maxPrice of [0, 19.5]) {
    const path = getDetailPath(1, 60, { connector: 'Type 2', maxPrice })
    const parsed = readChargerFilters(new URL(path, 'https://example.test').searchParams)
    assert.equal(parsed.chargerFilters.maxPrice, maxPrice)
    assert.equal(parsed.chargerFilters.connector, 'Type 2')
  }
  for (const value of ['NaN', 'Infinity', '-1', '']) {
    assert.equal(readChargerFilters(new URLSearchParams(`maxPrice=${value}`)).chargerFilters.maxPrice, undefined)
  }
})
