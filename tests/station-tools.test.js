import assert from 'node:assert/strict'
import test from 'node:test'
import { COMPARE_LIMIT, FAVORITES_KEY, loadFavorites, normalizeStationIds, storeFavorites, toggleStationId, getNearbyStations } from '../src/utils/stationTools.js'

test('saved IDs remove duplicates, malformed IDs and stations no longer in the dataset', () => {
  assert.deepEqual(normalizeStationIds([1, 1, 2, 99, '3', null], [1, 2, 3]), [1, 2])
  assert.deepEqual(normalizeStationIds({ id: 1 }, [1]), [])
  assert.deepEqual(toggleStationId([1], 1, [1, 2]), [])
  assert.deepEqual(toggleStationId([1], 2, [1, 2]), [1, 2])
  assert.deepEqual(toggleStationId([1], 99, [1, 2]), [1])
})

test('favorites survive storage round trips and corrupt or blocked storage is recoverable', () => {
  let raw
  const storage = { getItem: (key) => key === FAVORITES_KEY ? raw : null, setItem: (key, value) => { raw = value } }
  assert.equal(storeFavorites(storage, [1, 2]), '')
  assert.deepEqual(loadFavorites(storage, [1, 2, 3]), { ids: [1, 2], error: '' })
  raw = '[1,1,99]'
  assert.deepEqual(loadFavorites(storage, [1, 2]).ids, [1])
  raw = '{broken'
  assert.ok(loadFavorites(storage, [1]).error)
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('quota') } }
  assert.deepEqual(loadFavorites(blocked, [1]).ids, [])
  assert.ok(storeFavorites(blocked, [1]))
})

test('comparison enforces the three-station cap while allowing removal and replacement', () => {
  const valid = [1, 2, 3, 4]
  assert.equal(COMPARE_LIMIT, 3)
  assert.deepEqual(toggleStationId([1, 2, 3], 4, valid, COMPARE_LIMIT), [1, 2, 3])
  const removed = toggleStationId([1, 2, 3], 2, valid, COMPARE_LIMIT)
  assert.deepEqual(removed, [1, 3])
  assert.deepEqual(toggleStationId(removed, 4, valid, COMPARE_LIMIT), [1, 3, 4])
})

test('nearby recommendations exclude the current station and invalid coordinates', () => {
  const current = { id: 1, lat: 18.5, lng: 73.8 }
  const other = [current, { id: 2, lat: 18.51, lng: 73.8 }, { id: 3, lat: 18.6, lng: 73.8 }, { id: 4 }]
  assert.deepEqual(getNearbyStations(current, other).map((s) => s.id), [2, 3])
  assert.equal(getNearbyStations(current, other, 1).length, 1)
  assert.equal(getNearbyStations(current, [current]).length, 0)
})
