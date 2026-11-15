import assert from 'node:assert/strict'
import test from 'node:test'
import { getNearbyPicks, readDevicePosition } from '../src/utils/nearbyDiscovery.js'

const location = { lat: 19.033, lng: 73.0297 }
const stations = [
  { id: 'far', lat: 18.5204, lng: 73.8567 },
  { id: 'closest', ...location },
  { id: 'next', lat: 19.04, lng: 73.04 },
  { id: 'third', lat: 19.05, lng: 73.05 },
  { id: 'fourth', lat: 19.06, lng: 73.06 },
  { id: 'demo', isDemoData: true, ...location },
  { id: 'archived', archived: true, ...location },
  { id: 'missing', lat: null, lng: null },
]
test('nearby picks use valid real stations, distances, radius and limit without mutating the input', () => {
  assert.deepEqual(getNearbyPicks(stations, location).map((s) => s.id), ['closest', 'next', 'third'])
  assert.equal(getNearbyPicks(stations, location)[0].distanceKm, 0)
  assert.equal(stations[1].distanceKm, undefined)
  assert.equal(getNearbyPicks(stations, location, { maxDistanceKm: 0 }).length, 1)
  assert.equal(getNearbyPicks(stations, location, { limit: 1 }).length, 1)
  for (const invalid of [null, {}, { lat: NaN, lng: 73 }, { lat: '19', lng: 73 }]) assert.deepEqual(getNearbyPicks(stations, invalid), [])
  assert.deepEqual(getNearbyPicks(stations, location, { maxDistanceKm: -1 }), [])
})
test('device fixes retain valid accuracy without coercing coordinates or inventing a timestamp', () => {
  assert.deepEqual(readDevicePosition({ coords: { latitude: 19, longitude: 73, accuracy: 15 }, timestamp: 100 }), { lat: 19, lng: 73, accuracy: 15, observedAt: 100 })
  assert.deepEqual(readDevicePosition({ coords: { latitude: 19, longitude: 73, accuracy: -1 } }), { lat: 19, lng: 73, accuracy: null, observedAt: null })
  assert.equal(readDevicePosition({ coords: { latitude: '19', longitude: 73 } }), null)
  assert.equal(readDevicePosition(null), null)
})
