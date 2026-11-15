import { getDistanceKm, isValidLocation } from './distance.js'

export const DEFAULT_GEOCODER = 'https://photon.komoot.io/api/'
export const DEFAULT_ROUTER = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/'
const abortError = () => new DOMException('Request cancelled', 'AbortError')

export function parsePlaces(data) {
  if (!Array.isArray(data?.features)) throw new Error('Place search returned an invalid response. Please try again.')
  const seen = new Set()
  return data.features.flatMap((feature) => {
    const [lng, lat] = Array.isArray(feature?.geometry?.coordinates) ? feature.geometry.coordinates : []
    const p = feature?.properties
    if (feature?.geometry?.type !== 'Point' || !isValidLocation({ lat, lng }) || typeof p?.countrycode !== 'string' || p.countrycode.toUpperCase() !== 'IN') return []
    const label = [...new Set([p.name, p.street, p.district, p.city, p.state].filter((s) => typeof s === 'string' && s.trim()))].join(', ')
    const key = `${lat},${lng}`
    if (!label || seen.has(key)) return []
    seen.add(key)
    return [{ lat, lng, label: label.slice(0, 350) }]
  }).slice(0, 5)
}

export function parseRoadRoute(data, origin, destination) {
  const road = data?.routes?.[0]
  if (data?.code !== 'Ok' || !road) throw new Error('No driving route found. Try a nearby road or another place.')
  const coordinates = road.geometry?.coordinates
  if (road.geometry?.type !== 'LineString' || !Array.isArray(coordinates) || coordinates.length < 2 || coordinates.length > 50000 ||
      !coordinates.every((p) => Array.isArray(p) && p.length >= 2 && isValidLocation({ lng: p[0], lat: p[1] })) ||
      !Number.isFinite(road.distance) || road.distance <= 0 || !Number.isFinite(road.duration) || road.duration < 0) {
    throw new Error('Routing returned an invalid route. Please try again.')
  }
  const points = coordinates.map(([lng, lat]) => ({ lat, lng }))
  if (getDistanceKm(origin, points[0]) > 2.1 || getDistanceKm(destination, points.at(-1)) > 2.1) {
    throw new Error('A trip endpoint is too far from a drivable road. Choose a nearby place.')
  }
  return { points, distanceKm: road.distance / 1000, durationMinutes: road.duration / 60,
    origin, destination, key: `${origin.lat},${origin.lng};${destination.lat},${destination.lng}` }
}

// In-memory bounded caches keep trip locations out of persistent browser storage.
// The public router is for modest usage; production needs a managed/self-hosted
// provider with an application-wide rate limiter (see docs/ROUTE_PLANNER.md).
export function createRouteServices({ fetchImpl = (...args) => fetch(...args), geocoderUrl = DEFAULT_GEOCODER, routerUrl = DEFAULT_ROUTER,
  now = Date.now, timeoutMs = 15000, wait = (ms, signal) => new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(abortError()) }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve() }, ms)
    signal?.addEventListener('abort', stop, { once: true })
    if (signal?.aborted) stop()
  }) } = {}) {
  const placesCache = new Map()
  const routeCache = new Map()
  let nextRequestAt = 0
  function cached(cache, key) {
    const entry = cache.get(key)
    return entry && now() - entry.time < 300000 ? entry.value : null
  }
  function save(cache, key, value) {
    cache.delete(key)
    cache.set(key, { time: now(), value })
    if (cache.size > 30) cache.delete(cache.keys().next().value)
    return value
  }
  async function request(url, signal) {
    if (signal?.aborted) throw abortError()
    const delay = Math.max(0, nextRequestAt - now())
    nextRequestAt = now() + delay + 1100
    if (delay) await wait(delay, signal)
    if (signal?.aborted) throw abortError()
    const controller = new AbortController()
    const cancel = () => controller.abort()
    signal?.addEventListener('abort', cancel, { once: true })
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; controller.abort() }, timeoutMs)
    try {
      const response = await fetchImpl(url, { signal: controller.signal, credentials: 'omit', headers: { Accept: 'application/json' } })
      if (!response.ok) throw new Error(response.status === 429 ? 'The map service is busy. Wait a moment and try again.' : 'The map service is unavailable. Please try again later.')
      const data = await response.json()
      if (signal?.aborted) throw abortError()
      return data
    } catch (error) {
      if (signal?.aborted) throw abortError()
      if (timedOut) throw new Error('The map service took too long. Please try again.')
      if (error instanceof TypeError) throw new Error('Could not connect to the map service. Check your connection and try again.')
      if (error instanceof SyntaxError) throw new Error('The map service returned an invalid response. Please try again.')
      throw error
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel) }
  }
  return {
    async searchPlaces(query, signal) {
      if (signal?.aborted) throw abortError()
      const clean = query.trim().replace(/\s+/g, ' ')
      if (clean.length < 3 || clean.length > 150) throw new Error('Enter a place name between 3 and 150 characters.')
      const key = clean.toLowerCase()
      const found = cached(placesCache, key)
      if (found) return found
      const url = new URL(geocoderUrl)
      url.search = new URLSearchParams({ q: clean, limit: '5', lang: 'en', lat: '19.06', lon: '72.97', bbox: '68,6,98,37' }).toString()
      return save(placesCache, key, parsePlaces(await request(url.toString(), signal)))
    },
    async getRoute(origin, destination, signal) {
      if (signal?.aborted) throw abortError()
      if (!isValidLocation(origin) || !isValidLocation(destination)) throw new Error('Choose a start point and destination from the search results.')
      if (getDistanceKm(origin, destination) < 0.1) throw new Error('Choose a destination at least 100 metres from your start point.')
      const key = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`
      const found = cached(routeCache, key)
      if (found) return { ...found, origin, destination }
      const url = new URL(key, routerUrl.endsWith('/') ? routerUrl : `${routerUrl}/`)
      url.search = new URLSearchParams({ overview: 'full', geometries: 'geojson', steps: 'false', alternatives: 'false', radiuses: '2000;2000' }).toString()
      return save(routeCache, key, parseRoadRoute(await request(url.toString(), signal), origin, destination))
    },
  }
}

export const routeServices = createRouteServices({
  geocoderUrl: import.meta.env?.VITE_GEOCODER_URL || DEFAULT_GEOCODER,
  routerUrl: import.meta.env?.VITE_ROUTER_URL || DEFAULT_ROUTER,
})
