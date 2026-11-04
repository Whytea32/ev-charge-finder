import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { filterStations } from '../src/utils/filterStations.js'

const stations = JSON.parse(readFileSync(new URL('../src/data/stations.json', import.meta.url), 'utf8'))

test('demo dataset contains 30–40 distinct stations and preserves the original IDs', () => {
  assert.ok(stations.length >= 30 && stations.length <= 40)
  assert.equal(new Set(stations.map((s) => s.id)).size, stations.length)
  assert.deepEqual(stations.slice(0, 8).map((s) => s.id), [1, 2, 3, 4, 5, 6, 7, 8])
  assert.equal(stations[0].name, 'GreenVolt Hub')
  assert.equal(stations[7].name, 'TurboCharge Point')
})

test('each demo station has valid coordinates, required fields and unique charger IDs', () => {
  const chargerIds = new Set()
  for (const station of stations) {
    assert.ok(Number.isSafeInteger(station.id) && station.id > 0)
    for (const key of ['name', 'area', 'address']) assert.ok(station[key]?.trim())
    assert.equal(station.isDemoData, true)
    assert.ok(Number.isFinite(station.lat) && station.lat >= 18.3 && station.lat <= 18.9)
    assert.ok(Number.isFinite(station.lng) && station.lng >= 73.5 && station.lng <= 74.1)
    assert.ok(station.chargers.length > 0)
    for (const charger of station.chargers) {
      assert.ok(charger.id && !chargerIds.has(charger.id))
      chargerIds.add(charger.id)
      assert.ok(Number.isFinite(charger.ratedPowerKw) && charger.ratedPowerKw > 0)
      assert.ok(['CCS2', 'CHAdeMO', 'Type 2'].includes(charger.connectorType))
      if (charger.pricePerKwh !== undefined) {
        assert.ok(Number.isFinite(charger.pricePerKwh) && charger.pricePerKwh >= 0)
      }
    }
  }
})

test('broader coverage and Type 2 units can be discovered without duplicate stations', () => {
  for (const area of ['Shivajinagar', 'Kharadi', 'Chinchwad', 'Bavdhan', 'Warje', 'Swargate', 'Wagholi', 'Talegaon', 'Chakan']) {
    assert.ok(filterStations(stations, 'all', area).length > 0, area)
  }
  assert.ok(filterStations(stations, 'all', '', { connector: 'Type 2' }).length > 0)
  for (const power of [60, 90, 120]) {
    const result = filterStations(stations, power)
    assert.equal(new Set(result.map((s) => s.id)).size, result.length)
    assert.ok(result.every((s) => s.matchingChargers.every((c) => c.ratedPowerKw === power)))
  }
})
