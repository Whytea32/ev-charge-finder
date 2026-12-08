import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createServer } from 'vite'
import fixture from './fixtures/station-v1.json' with { type: 'json' }
import { normalizeStation } from '../src/data/stationModel.js'
import { toStationView } from '../src/data/stationAdapter.js'
import { getBookingPath } from '../src/utils/bookings.js'
import { getCalculatorPath } from '../src/utils/chargingCalculator.js'

const station = toStationView(normalizeStation(fixture))
const tools = { favoriteIds: [], compareIds: [station.id], toggleFavorite() {}, toggleCompare() {} }
const render = (component, props) => renderToStaticMarkup(h(MemoryRouter, null, h(component, props)))

test('safe station rendering supports incomplete versioned data', async (t) => {
  const vite = await createServer({
    cacheDir: `${process.cwd()}/.local/test-cache/${process.pid}`,
    // SSR rendering tests do not need browser dependency pre-bundling.
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error',
    ssr: { noExternal: ['leaflet', 'react-leaflet'] },
    plugins: [{
      name: 'synthetic-station-and-map-fixtures',
      enforce: 'pre',
      resolveId(id) {
        if (id === 'leaflet' || id === 'react-leaflet') return '\0test-' + id
      },
      load(id) {
        if (id.replaceAll('\\', '/').endsWith('/src/data/publishedStations.json')) return JSON.stringify({ schemaVersion: 1, stations: [fixture] })
        if (id === '\0test-leaflet') return 'export default { divIcon() { return {} } }'
        if (id === '\0test-react-leaflet') return `
          import { createElement as h } from 'react'
          export function MapContainer({ children }) { return h('div', null, children) }
          export const Popup = MapContainer
          export function Marker({ position, children }) {
            if (!position.every(Number.isFinite)) throw new Error('Invalid marker coordinates')
            return h('div', { 'data-test-marker': 'station' }, children)
          }
          export function CircleMarker({ center }) {
            if (!center.every(Number.isFinite)) throw new Error('Invalid user coordinates')
            return h('div', { 'data-test-marker': 'user' })
          }
          export function TileLayer() { return null }
          export function ZoomControl() { return null }
          export function Polyline() { return null }
          export function useMap() { return {} }
          export function useMapEvents() { return {} }
        `
      },
    }],
  })
  try {
    const { StationView, default: StationDetail } = await vite.ssrLoadModule('/src/pages/StationDetail.jsx')
    const { default: Booking } = await vite.ssrLoadModule('/src/pages/Booking.jsx')
    const { default: Calculator } = await vite.ssrLoadModule('/src/pages/Calculator.jsx')
    const { default: MapView } = await vite.ssrLoadModule('/src/components/MapView.jsx')
    const { default: StationRow } = await vite.ssrLoadModule('/src/components/StationRow.jsx')
    const { default: ChargerList } = await vite.ssrLoadModule('/src/components/ChargerList.jsx')
    const { default: Compare } = await vite.ssrLoadModule('/src/pages/Compare.jsx')
    const { default: Home } = await vite.ssrLoadModule('/src/pages/Home.jsx')
    const { default: RoutePlanner } = await vite.ssrLoadModule('/src/components/RoutePlanner.jsx')

    const renderRoute = (path, route, component) => renderToStaticMarkup(
      h(MemoryRouter, { initialEntries: [path] }, h(Routes, null, h(Route, { path: route, element: component }))),
    )
    await t.test('redesigned discovery renders accessible search, city selection, missing-location and empty states', () => {
      const discovery = {
        selectedPower: 'all', selectedConnector: 'all', availableOnly: false, maxPrice: '', radiusKm: 'all',
        searchQuery: '', favoritesOnly: false, sortBy: 'default', selectedId: null, mobileView: 'map',
        location: null, error: '', loading: false, travelling: false,
        setSelectedId() {}, setFavoritesOnly() {}, setSearchQuery() {}, requestLocation() {},
      }
      const html = render(Home, { discovery, tools })
      assert.ok(html.includes('Search stations or neighbourhoods'))
      assert.ok(html.includes('Coverage area'))
      assert.ok(html.includes('All Maharashtra'))
      assert.ok(html.includes('Pune area'))
      assert.ok(html.includes('Nagpur area'))
      assert.ok(html.includes('Show all power ratings'))
      assert.ok(html.includes('Near me'))
      assert.ok(html.includes(station.name))
      assert.ok(!html.includes('Pune centre'))
      const empty = render(Home, { discovery: { ...discovery, searchQuery: 'no-such-source-listing', error: 'Location access is blocked.' }, tools })
      assert.ok(empty.includes('No stations match yet'))
      assert.ok(empty.includes('Location access is blocked.'))
      assert.ok(empty.includes('Explore all stations'))
    })
    await t.test('canonical IDs resolve through detail, calculator and guarded booking routes', () => {
      const detail = renderRoute('/station/' + encodeURIComponent(station.id), '/station/:id', h(StationDetail, { tools }))
      assert.ok(detail.includes(station.name))
      assert.ok(detail.includes('Coordinates not listed'))
      const charger = station.chargers[1]
      const calculator = renderRoute(getCalculatorPath(station.id, charger.id), '/calculator', h(Calculator))
      assert.ok(calculator.includes('value="22"'))
      assert.ok(calculator.includes('Enter a valid price.'))
      const manager = { bookings: [], ready: true, pending: false, error: '', warning: '' }
      const booking = renderRoute(getBookingPath(station.id, charger.id), '/booking', h(Booking, { manager }))
      assert.ok(booking.includes('Choose a valid charger'))
      assert.ok(!booking.includes('Confirm demo booking'))
    })

    await t.test('route planner renders labelled inputs, privacy, failures and usable trip directions', () => {
      const origin = { lat: 19, lng: 73, label: 'Synthetic start' }
      const destination = { lat: 19.1, lng: 73.1, label: '<unsafe destination>' }
      const planner = { open: true, origin, destination, corridorKm: 2, loading: false,
        route: { origin, destination, distanceKm: 22, durationMinutes: 30 }, error: '' }
      const html = render(RoutePlanner, { planner, discovery: {}, count: 3 })
      assert.ok(html.includes('Start point') && html.includes('Destination'))
      assert.ok(html.includes('Place searches go to Photon'))
      assert.ok(html.includes('not driving detour'))
      assert.ok(html.includes('3 matching locations within 2 km'))
      assert.ok(html.includes('origin=19,73&amp;destination=19.1,73.1'))
      assert.ok(html.includes('&lt;unsafe destination&gt;'))
      const failed = render(RoutePlanner, { planner: { ...planner, route: null, error: 'No driving route found.' }, discovery: {}, count: 0 })
      assert.ok(failed.includes('role="alert"') && failed.includes('Retry route'))
      const busy = render(RoutePlanner, { planner: { ...planner, route: null, error: '', loading: true }, discovery: {}, count: 0 })
      assert.ok(busy.includes('Finding your driving route'))
    })

    await t.test('a route without catalogue matches still renders the road and explains limited coverage', () => {
      const origin = { lat: 19, lng: 73, label: 'Synthetic start' }
      const destination = { lat: 19.1, lng: 73.1, label: 'Synthetic destination' }
      const route = { origin, destination, points: [origin, destination], key: 'test-route', distanceKm: 22, durationMinutes: 30 }
      const discovery = { selectedPower: 'fast', selectedConnector: 'all', availableOnly: false, maxPrice: '', radiusKm: 'all', searchQuery: '', sortBy: 'default', mobileView: 'map', favoritesOnly: false,
        routePlanner: { route, open: false, corridorKm: 2 }, setSelectedId() {} }
      const html = render(Home, { discovery, tools })
      assert.ok(html.includes('No matching stops on this route'))
      assert.ok(html.includes('a blank stretch does not mean there are no chargers'))
      assert.ok(html.includes('Journey order'))
      assert.ok(html.includes('Fit route'))
      assert.ok(!html.includes('Coordinates are unavailable for these stations'))
      assert.equal((html.match(/data-test-marker="user"/g) ?? []).length, 2)
    })

    await t.test('map input guards exclude invalid stations and user coordinates', () => {
      const invalid = render(MapView, { stations: [station], selectedId: station.id, userLocation: { lat: null, lng: null }, onSelect() {} })
      assert.ok(invalid.includes('Coordinates are unavailable'))
      assert.ok(!invalid.includes('data-test-marker'))
      const valid = { ...station, id: 'fixture:valid', lat: 18.52, lng: 73.85 }
      const mixed = render(MapView, { stations: [station, valid], selectedId: station.id, userLocation: { lat: NaN, lng: 73 }, onSelect() {} })
      assert.equal((mixed.match(/data-test-marker="station"/g) ?? []).length, 1)
      assert.ok(!mixed.includes('data-test-marker="user"'))
    })

    await t.test('missing coordinates render safely without directions or demo claims', () => {
      const html = render(StationView, { station, searchParams: new URLSearchParams(), tools, relatedStations: [] })
      assert.ok(html.includes('Coordinates not listed'))
      assert.ok(html.includes('Availability unknown'))
      assert.ok(html.includes('Unit count') || html.includes('identified unit'))
      for (const text of ['Get directions', 'maps/search', 'Book demo slot', 'Demo location', 'Demo rating', 'Sample availability', 'Demo data', 'NaN', '[object Object]']) {
        assert.ok(!html.includes(text), text)
      }
      assert.ok(html.includes('Fixture provider'))
      assert.ok(html.includes('Synthetic attribution for tests'))
      assert.ok(html.includes('Fixture license'))
      assert.ok(html.includes('Independent verification'))
      assert.ok(html.includes('Not recorded'))
      assert.ok(html.includes('Imported'))
      assert.ok(html.includes('Source verification'))
    })

    await t.test('null distances render safely and string ID detail links are encoded', () => {
      const html = render(StationRow, { station: { ...station, distanceKm: null }, selected: false, onSelect() {}, tools })
      assert.ok(!html.includes('km away'))
      assert.ok(html.includes('/station/fixture%3Asynthetic%2Fstation-1'))
      assert.ok(!html.includes('Demo '))
      const comparison = render(Compare, { stations: [station], tools, referenceLocation: { lat: 18.52, lng: 73.85 }, referenceLabel: 'Test point' })
      assert.ok(comparison.includes('Coordinates not listed'))
      assert.ok(!comparison.includes('Demo rating'))
      assert.ok(comparison.includes('1 identified unit'))
    })

    await t.test('group quantity is displayed without inventing bookable units', () => {
      const html = render(ChargerList, { stationId: station.id, chargers: station.chargers, allowDemoBooking: true })
      assert.equal((html.match(/class="charger-row /g) ?? []).length, 4)
      assert.ok(html.includes('Reported connections: 4'))
      assert.ok(html.includes('Reported quantity unknown'))
      assert.ok(html.includes('Individual units unknown'))
      assert.ok(html.includes('Synthetic hourly tariff'))
      assert.ok(html.includes('INR 99/hour'))
      assert.ok(html.includes('Reported operational'))
      assert.ok(!html.includes('Book demo slot'))
      assert.ok(!html.includes('₹99/kWh'))
    })

    await t.test('valid coordinates restore directions and unknown source links remain safe', () => {
      const withLocation = toStationView(normalizeStation({ ...fixture, location: { lat: 18.52, lng: 73.85 },
        sources: [{ provider: 'Unsafe fixture', stationId: 'id', url: 'javascript:alert(1)', license: {} }] }))
      const html = render(StationView, { station: withLocation, searchParams: new URLSearchParams(), tools, relatedStations: [] })
      assert.ok(html.includes('Get directions'))
      assert.ok(html.includes('18.5200, 73.8500'))
      assert.ok(html.includes('Unsafe fixture'))
      assert.ok(!html.includes('javascript:'))
    })
  } finally {
    await vite.close()
  }
})
