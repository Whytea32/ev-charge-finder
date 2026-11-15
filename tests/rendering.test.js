import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createServer } from 'vite'

const stations = JSON.parse(readFileSync(new URL('../src/data/stations.json', import.meta.url), 'utf8'))
const tools = {
  favoriteIds: [1], compareIds: [1, 9, 36], comparisonFull: true,
  toggleFavorite() {}, toggleCompare() {}, clearComparison() {},
}

// Render actual JSX using the existing Vite setup, without a browser dependency.
// Leaflet still requires manual browser interaction checks.
test('React pages render with real data and route parameters', async (t) => {
  const vite = await createServer({
    cacheDir: `${process.cwd()}/.local/test-cache/${process.pid}`,
    // SSR rendering tests do not need browser dependency pre-bundling.
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const { default: Detail } = await vite.ssrLoadModule('/src/pages/StationDetail.jsx')
    const { default: Calculator } = await vite.ssrLoadModule('/src/pages/Calculator.jsx')
    const { default: Compare } = await vite.ssrLoadModule('/src/pages/Compare.jsx')
    const renderRoute = (path, routePath, component) => renderToStaticMarkup(
      h(MemoryRouter, { initialEntries: [path] }, h(Routes, null, h(Route, { path: routePath, element: component }))),
    )
    await t.test('all station detail URLs render charger units, actions and locations', () => {
      for (const station of stations) {
        const html = renderRoute(`/station/${station.id}`, '/station/:id', h(Detail, { tools }))
        assert.ok(html.includes(station.name), `Station ${station.id}`)
        assert.ok(html.includes('Charger units'))
        assert.ok(html.includes('Demo location'))
        assert.ok(html.includes('Archived demo station'))
        assert.ok(!html.includes('Get directions'))
        assert.ok(!html.includes('Book demo slot'))
        assert.ok(html.includes('Estimate time &amp; cost'))
      }
      const missing = renderRoute('/station/99999', '/station/:id', h(Detail, { tools }))
      assert.ok(missing.includes('Station not found'))
    })
    await t.test('combined filter detail links highlight exactly one unit', () => {
      const html = renderRoute('/station/1?power=120&connector=CCS2&available=true&maxPrice=24', '/station/:id', h(Detail, { tools }))
      assert.equal((html.match(/class="charger-row match"/g) ?? []).length, 1)
      assert.equal((html.match(/class="charger-row no-match"/g) ?? []).length, 2)
    })
    await t.test('calculator renders defaults and charger-specific power and price', () => {
      const defaults = renderRoute('/calculator', '/calculator', h(Calculator))
      assert.ok(defaults.includes('36 min'))
      assert.ok(defaults.includes('648.00'))
      const charger = renderRoute('/calculator?station=1&charger=st1-c3', '/calculator', h(Calculator))
      assert.ok(charger.includes('value="120"'))
      assert.ok(charger.includes('value="24"'))
      const noPrice = renderRoute('/calculator?station=4&charger=st4-c2', '/calculator', h(Calculator))
      assert.ok(noPrice.includes('Enter a valid price.'))
    })
    await t.test('comparison renders three stations, missing ratings and its empty state', () => {
      const html = renderRoute('/compare', '/compare', h(Compare, { stations, tools, referenceLocation: { lat: 18.52, lng: 73.85 }, referenceLabel: 'Pune centre' }))
      assert.ok(html.includes('GreenVolt Hub'))
      assert.ok(html.includes('Riverleaf Charging Hub (Demo)'))
      assert.ok(html.includes('Southgrove Charging Hub (Demo)'))
      assert.ok(html.includes('No rating listed'))
      assert.ok(html.includes('straight-line'))
      const empty = renderRoute('/compare', '/compare', h(Compare, { stations, tools: { ...tools, compareIds: [] } }))
      assert.ok(empty.includes('Choose stations to compare'))
    })
  } finally {
    await vite.close()
  }
})
