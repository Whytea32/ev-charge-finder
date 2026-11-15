import assert from 'node:assert/strict'
import test from 'node:test'
import { getStationsAlongRoute } from '../src/utils/routeStations.js'
import { createRouteServices, parsePlaces, parseRoadRoute } from '../src/utils/routeServices.js'
import { filterStations } from '../src/utils/filterStations.js'

// Synthetic geometry: these fixtures are not station catalogue entries.
const a = { lat: 19, lng: 73, label: 'Test start' }
const b = { lat: 19.1, lng: 73.1, label: 'Test end' }
const route = { points: [a, { lat: 19, lng: 73.1 }, b], distanceKm: 22 }
const station = (id, lat, lng, extra = {}) => ({ id, lat, lng, name: id, chargers: [{ id: `${id}-c`, ratedPowerKw: 60, connectorType: 'CCS2' }], ...extra })
const roadResponse = () => ({ code: 'Ok', routes: [{ distance: 22000, duration: 1800, geometry: { type: 'LineString', coordinates: route.points.map((p) => [p.lng, p.lat]) } }] })
const feature = (coordinates, properties = {}) => ({ geometry: { type: 'Point', coordinates }, properties: { countrycode: 'IN', name: 'Test place', city: 'Mumbai', ...properties } })

test('corridor follows road segments, orders by trip progress, and leaves station data untouched', () => {
  const input = [station('last', 19.09, 73.101), station('direct-line-only', 19.05, 73.05), station('first', 19.001, 73.01)]
  const before = structuredClone(input)
  const matches = getStationsAlongRoute(input, route, 0.5)
  assert.deepEqual(matches.map((s) => s.id), ['first', 'last'])
  assert.ok(matches[0].routeProgressKm < matches[1].routeProgressKm)
  assert.ok(matches.every((s) => s.routeOffsetKm < 0.2))
  assert.deepEqual(input, before)
  const backwards = getStationsAlongRoute(input, { ...route, points: [...route.points].reverse() }, 0.5)
  assert.deepEqual(backwards.map((s) => s.id), ['last', 'first'])
})

test('corridor includes endpoints and boundaries; widening it exposes further stations', () => {
  const input = [station('start', a.lat, a.lng), station('end', b.lat, b.lng), station('near', 19.01, 73.05), station('far', 19.04, 73.05)]
  assert.deepEqual(getStationsAlongRoute(input, route, 0).map((s) => s.id), ['start', 'end'])
  assert.equal(getStationsAlongRoute(input, route, 2).length, 3)
  assert.equal(getStationsAlongRoute(input, route, 5).length, 4)
  const offset = getStationsAlongRoute([input[2]], route, 5)[0].routeOffsetKm
  assert.equal(getStationsAlongRoute([input[2]], route, offset).length, 1)
})

test('invalid geometry, invalid stations and archived demos cannot enter route results', () => {
  const input = [station('real', 19, 73.01), station('demo', 19, 73.02, { isDemoData: true }), station('invalid', null, 73)]
  assert.deepEqual(getStationsAlongRoute(input, route).map((s) => s.id), ['real'])
  for (const points of [[], [a], [a, { lat: NaN, lng: 73 }], [a, a]]) assert.deepEqual(getStationsAlongRoute(input, { points }), [])
  for (const corridor of [-1, Infinity, NaN, '2']) assert.deepEqual(getStationsAlongRoute(input, route, corridor), [])
  assert.equal(getStationsAlongRoute(input, { ...route, points: [a, a, ...route.points] }).length, 1)
})

test('route proximity handles longitude wrapping and a repeated route uses earliest progress', () => {
  const across = { points: [{ lat: 0, lng: 179.9 }, { lat: 0, lng: -179.9 }] }
  assert.equal(getStationsAlongRoute([station('dateline', 0, 180)], across, 0.1).length, 1)
  const loop = { points: [a, b, a, b] }
  assert.equal(getStationsAlongRoute([station('start', a.lat, a.lng)], loop, 0)[0].routeProgressKm, 0)
})

test('route matches preserve opaque IDs and combined power/connector filters on the same charger', () => {
  const input = [station('source:opaque-id', 19, 73.01, { chargers: [{ id: 'low', ratedPowerKw: 30, connectorType: 'CCS2' }, { id: 'high', ratedPowerKw: 120, connectorType: 'CHAdeMO' }] })]
  const matched = getStationsAlongRoute(input, route)
  assert.equal(filterStations(matched, '120plus', '', { connector: 'CCS2' }).length, 0)
  const filtered = filterStations(matched, 30, '', { connector: 'CCS2' })
  assert.equal(filtered[0].id, input[0].id)
  assert.equal(filtered[0].routeProgressKm, matched[0].routeProgressKm)
  assert.equal(filtered[0].matchingChargers[0].id, 'low')
})

test('place results validate coordinates, India scope, labels and duplicate coordinates', () => {
  const result = parsePlaces({ features: [null, feature({}), feature([73, 19]), feature([73, 19]), feature([73.1, 19.1], { countrycode: 'US' }), feature([200, 19])] })
  assert.deepEqual(result, [{ lat: 19, lng: 73, label: 'Test place, Mumbai' }])
  assert.throws(() => parsePlaces({}), /invalid response/)
  assert.deepEqual(parsePlaces({ features: [] }), [])
})

test('road response retains GeoJSON coordinate order, road metrics and endpoint identity', () => {
  const parsed = parseRoadRoute(roadResponse(), a, b)
  assert.deepEqual(parsed.points, route.points.map(({ lat, lng }) => ({ lat, lng })))
  assert.equal(parsed.distanceKm, 22)
  assert.equal(parsed.durationMinutes, 30)
  assert.equal(parsed.origin, a)
  assert.equal(parsed.destination, b)
})

test('no-route, malformed and distant road snapping responses fail safely', () => {
  assert.throws(() => parseRoadRoute({ code: 'NoRoute' }, a, b), /No driving route/)
  for (const mutate of [
    (r) => { r.routes[0].geometry.coordinates[0] = [null, 19] },
    (r) => { r.routes[0].geometry.type = 'Point' },
    (r) => { r.routes[0].distance = -1 },
    (r) => { r.routes[0].duration = Infinity },
  ]) { const response = roadResponse(); mutate(response); assert.throws(() => parseRoadRoute(response, a, b), /invalid route/) }
  assert.throws(() => parseRoadRoute(roadResponse(), { lat: 18, lng: 73 }, b), /too far/)
})

test('explicit search and routing cache results, expire cache and space requests without persistence', async () => {
  let time = 10000
  const requests = []
  const services = createRouteServices({ now: () => time, wait: async (ms) => { time += ms }, fetchImpl: async (url, options) => {
    requests.push({ url, options, time })
    return { ok: true, json: async () => url.includes('/api/') ? { features: [feature([73, 19])] } : roadResponse() }
  } })
  await services.searchPlaces('  Mumbai   station ')
  await services.searchPlaces('mumbai station')
  await services.getRoute(a, b)
  await services.getRoute(a, b)
  assert.equal(requests.length, 2)
  assert.ok(requests[1].time - requests[0].time >= 1000)
  assert.ok(requests[0].url.includes('q=Mumbai+station'))
  assert.ok(requests[1].url.includes('73,19;73.1,19.1'))
  assert.ok(requests[1].url.includes('geometries=geojson'))
  assert.equal(requests[0].options.credentials, 'omit')
  time += 300001
  await services.getRoute(a, b)
  assert.equal(requests.length, 3)
})

test('invalid trip selections never make network requests', async () => {
  const services = createRouteServices({ fetchImpl: () => { assert.fail('invalid selection fetched') } })
  await assert.rejects(services.getRoute(null, b), /Choose a start/)
  await assert.rejects(services.getRoute(a, a), /100 metres/)
  await assert.rejects(services.searchPlaces('a'), /between 3 and 150/)
})

test('service errors explain network failures, quotas and unavailable routing', async () => {
  for (const [fetchImpl, expected] of [
    [async () => { throw new TypeError('Failed to fetch') }, /Check your connection/],
    [async () => ({ ok: false, status: 429 }), /busy/],
    [async () => ({ ok: false, status: 503 }), /unavailable/],
    [async () => ({ ok: true, json: async () => ({ code: 'NoRoute' }) }), /No driving route/],
  ]) await assert.rejects(createRouteServices({ fetchImpl }).getRoute(a, b), expected)
})

test('cancellation prevents pre-aborted and in-flight requests from producing a result', async () => {
  const stopped = new AbortController(); stopped.abort()
  const noFetch = createRouteServices({ fetchImpl: () => assert.fail('aborted request fetched') })
  await assert.rejects(noFetch.getRoute(a, b, stopped.signal), { name: 'AbortError' })
  const controller = new AbortController()
  let started
  const ready = new Promise((resolve) => { started = resolve })
  const services = createRouteServices({ fetchImpl: async (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')), { once: true }); started()
  }) })
  const pending = services.getRoute(a, b, controller.signal)
  await ready; controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
})

test('requests waiting for the rate limiter cancel without fetching', async () => {
  let queued
  const ready = new Promise((resolve) => { queued = resolve })
  let count = 0
  const services = createRouteServices({ now: () => 10000, wait: (_ms, signal) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')), { once: true }); queued()
  }), fetchImpl: async () => { count++; return { ok: true, json: async () => ({ features: [] }) } } })
  await services.searchPlaces('Synthetic origin')
  const controller = new AbortController()
  const pending = services.getRoute(a, b, controller.signal)
  await ready; controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(count, 1)
})

test('slow requests time out and malformed JSON produces a useful error', async () => {
  const timeout = createRouteServices({ timeoutMs: 10, fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('timeout', 'AbortError')), { once: true })
  }) })
  await assert.rejects(timeout.getRoute(a, b), /took too long/)
  const malformed = createRouteServices({ fetchImpl: async () => ({ ok: true, json: async () => { throw new SyntaxError('bad JSON') } }) })
  await assert.rejects(malformed.searchPlaces('Synthetic origin'), /invalid response/)
})
