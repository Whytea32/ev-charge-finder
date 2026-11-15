import test from 'node:test'
import assert from 'node:assert/strict'
import { groupMapStations } from '../src/utils/mapClusters.js'

test('map grouping retains every station once and calculates finite cluster centres', () => {
  const stations = [{ id: 'a', lat: 19, lng: 73 }, { id: 'b', lat: 19.01, lng: 73.01 }, { id: 'c', lat: 19.2, lng: 73.2 }]
  const groups = groupMapStations(stations, (s) => ({ x: (s.lng - 73) * 1000 + 1, y: (s.lat - 19) * 1000 + 1 }))
  assert.equal(groups.length, 2)
  assert.deepEqual(groups.flatMap((group) => group.stations.map((s) => s.id)), ['a', 'b', 'c'])
  assert.ok(Math.abs(groups[0].lat - 19.005) < 1e-10)
  assert.equal(stations[0].distanceKm, undefined)
  assert.deepEqual(groupMapStations([], () => null), [])
})
