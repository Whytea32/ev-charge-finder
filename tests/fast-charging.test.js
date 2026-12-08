import assert from 'node:assert/strict'
import test from 'node:test'
import { filterStations } from '../src/utils/filterStations.js'
import { DISCOVERY_POWER_OPTIONS, getDetailPath, getPowerFilterLabel, matchesRatedPower, readChargerFilters } from '../src/utils/chargers.js'
import { getStations } from '../src/data/stationRepository.js'
import published from '../src/data/publishedStations.json' with { type:'json' }
import { stationListPage } from '../src/utils/discoveryPaging.js'

test('fast discovery offers only the requested power shortcuts and uses honest boundaries', () => {
  assert.deepEqual(DISCOVERY_POWER_OPTIONS.map((o) => o.value), ['fast', 30, 60, 90, '120plus'])
  for (const power of [null, undefined, NaN, '60', 0, 7.4, 22, 29.9]) assert.equal(matchesRatedPower(power, 'fast'), false)
  for (const power of [30, 50, 60, 90, 120, 180]) assert.equal(matchesRatedPower(power, 'fast'), true)
  assert.equal(matchesRatedPower(119.9, '120plus'), false)
  assert.equal(matchesRatedPower(120, '120plus'), true)
  assert.equal(matchesRatedPower(180, '120plus'), true)
  assert.equal(matchesRatedPower(60, 30), false)
})
test('minimum power and connector/price still apply to the same configuration', () => {
  const stations = [{ id: 'fixture', name: 'Synthetic fixture', chargers: [
    { id: 'slow', ratedPowerKw: 22, connectorType: 'Type 2', pricePerKwh: 10 },
    { id: 'fast', ratedPowerKw: 60, connectorType: 'CCS2', pricePerKwh: 25 },
  ] }]
  assert.equal(filterStations(stations, 'fast', '', { connector: 'Type 2' }).length, 0)
  assert.equal(filterStations(stations, 'fast', '', { maxPrice: 20 }).length, 0)
  assert.deepEqual(filterStations(stations, 'fast')[0].matchingChargers.map((c) => c.id), ['fast'])
  assert.equal(filterStations(stations, 'all')[0].matchingChargers.length, 2)
})
test('power shortcut links round-trip to station detail pages, preserving numeric legacy links', () => {
  for (const power of ['fast', '120plus', 30, 60, 90, 120]) {
    const path = getDetailPath('ocm:123', power, { connector: 'CCS2', maxPrice: 22 })
    const result = readChargerFilters(new URL(path, 'https://example.test').searchParams)
    assert.equal(result.powerFilter, power)
    assert.equal(result.chargerFilters.connector, 'CCS2')
    assert.equal(result.chargerFilters.maxPrice, 22)
  }
  assert.equal(getPowerFilterLabel('120plus'), '120 kW and above')
})
test('fast discovery reduces the real catalogue without deleting slow or saved station identities', () => {
  const all = getStations()
  const fast = filterStations(all, 'fast')
  assert.ok(fast.length > 0 && fast.length < all.length)
  assert.ok(fast.every((s) => s.matchingChargers.every((c) => c.ratedPowerKw >= 30)))
  assert.equal(all.length, published.stations.length)
  assert.ok(all.length >= 433)
})

test('a selected marker outside the current list page stays visible without rendering the whole statewide list',()=>{
  const stations=Array.from({length:10000},(_,i)=>({id:'test:'+i}))
  const page=stationListPage(stations,20,stations.at(-1).id)
  assert.equal(page.length,21)
  assert.equal(page[0].id,stations.at(-1).id)
  assert.equal(new Set(page.map(s=>s.id)).size,21)
  assert.equal(stationListPage(stations,20,stations[3].id).length,20)
  assert.equal(stationListPage(stations,40,'missing').length,40)
  assert.equal(filterStations(getStations(),'all').length,getStations().length)
})
