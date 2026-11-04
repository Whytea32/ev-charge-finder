# EV Charge Finder

React + Vite station discovery for Pune and nearby areas, using Leaflet, OpenStreetMap and local demo data. JavaScript and the existing forest-green design are retained.

## Run locally

```sh
npm install
npm run dev
npm test
npm run lint
npm run build
```

In Windows PowerShell, `npm.cmd` can be used for these commands if `npm.ps1` is blocked by the script execution policy. No new dependencies were required for this expansion.

## Features and routes

- `/`: linked station list and map, search, prominent 60/90/120 kW filters, connector, maximum price, radius, sample availability and saved-station filters.
- `/station/:id`: individual chargers, matching-filter highlights, favorites, comparison, charger-specific calculator links, demo location, nearby demo stations and Google Maps directions.
- `/calculator`: battery, SOC, charger power and price inputs with validated ideal time and energy-cost estimates.
- `/compare`: up to three selected stations, with all power options, connectors, sample prices, unit counts, demo ratings and distance when a reference is available.

## Demo data and model

`src/data/stations.json` contains **36 demo stations and 91 charger units**. The original eight stations and their charger information are retained; an `area` field was added. New stations use fictional names ending in `(Demo)`, approximate area coordinates and unknown availability. Type 2 examples use 22 kW units; the existing 60/90/120 kW filters remain prominent.

```js
{
  id: 9,                         // unique positive integer; used in URLs
  name: 'Riverleaf Charging Hub (Demo)',
  area: 'Shivajinagar',
  address: 'Shivajinagar, Pune region (demo location)',
  lat: 18.5314,
  lng: 73.8446,
  isDemoData: true,
  // rating is optional and always a sample, never a verified rating
  chargers: [
    {
      id: 'st9-c1',               // unique across the dataset
      ratedPowerKw: 60,
      connectorType: 'CCS2',
      pricePerKwh: 16,            // optional, sample INR/kWh
      demoStatus: 'unknown'       // optional; never live availability
    }
  ]
}
```

Keep this schema when adding stations. There is no need to rename existing `lat`, `lng`, `ratedPowerKw` or `demoStatus` fields. Status, prices, ratings, location points and station names are demonstrations, not verified operational information. The earlier sample availability fixtures are preserved and explicitly labelled demo. No status simulation or polling is used.

## Filter and sorting rules

- Every word in search must occur in the station name, area or address, regardless of word order.
- Power, connector, maximum price and sample availability must match the **same individual charger**. A station appears only once if one or more units match.
- Unknown prices do not pass a maximum-price filter; unknown status does not pass available-only.
- Filtered station copies carry `matchingChargers`. List rows, markers, popups, cheapest badges and price/power sorting use those matching units.
- Power sort uses the highest rated output among matching units. Price sort uses their lowest listed price. Missing sort values go last.
- Radius uses straight-line distance and includes the radius boundary. Choose Near me, or explicitly select Pune centre as a demo reference. Radius is disabled until a valid reference exists.
- Power-filter counts also respect search, saved stations, connector, price, availability and radius.
- Reset filters clears search, power, connector, maximum price, radius, availability and saved-only. Location, sort and the mobile view are retained.
- Discovery settings persist across route changes in memory; refreshing starts a fresh discovery session. Charger filters travel in detail URLs.

## Favorites and comparison

Favorites are stored as unique numeric station IDs under `ev-charge-finder:favorites:v1` in localStorage. Invalid, duplicate and stale IDs are discarded when read. If storage is blocked or full, favorites still work in memory and a status message explains that they will not survive refresh. Only IDs are saved; coordinates and location history are not stored.

Comparison is shared between discovery and detail pages for the current visit. Selection is capped at three. Remove a selection to add another; refreshing clears comparison. Comparison shows whole-station capabilities rather than the current matching-charger subset.

## Calculator

Energy = battery capacity × (target SOC − current SOC) / 100.

Ideal duration in minutes = energy / charger power × 60.

Energy cost = energy × price per kWh.

Battery capacity and charger power must be positive; SOC must be within 0–100 with target greater than current; price must be non-negative. Blank, non-finite and overflowing inputs produce errors instead of estimates. Duration is rounded up to whole minutes; money uses INR with Indian digit grouping. Real charging curves, temperature, vehicle limits, charging losses and additional fees are not modelled. Charger links prefill power and the listed sample price; missing prices must be entered manually.

## Validation and manual browser checks

The dependency-free Node tests cover dataset integrity, legacy filtering, same-unit matching, price/radius boundaries, coordinate validation, calculator errors, storage failures, comparison limits and nearby stations. Vite/React server-rendering tests exercise all 36 station detail routes, unknown IDs, combined-filter highlights, calculator prefilling and comparison states. These rendering tests do not execute Leaflet or replace browser interaction checks.

Run `npm test`, `npm run lint` and `npm run build` after changes. For the browser checks, run `npm run dev` and use the URL printed by Vite:

1. Reset filters: expect 36 stations. Search for Talegaon, Chakan, Kharadi and Shivajinagar; check the corresponding markers and detail links.
2. Select Type 2 with all other filters cleared: expect 20 stations. Select 120 kW with Type 2: expect an empty result. Reset restores all 36.
3. Select 120 kW + CCS2 + Available only (demo): expect GreenVolt Hub, ChargeNest Station and PowerLane Fast Charge. The other new stations have unknown status and are excluded. Open details and verify only the appropriate units are highlighted.
4. With no location selected, radius must be disabled. Choose Pune centre (demo reference), then 5 km: expect 4 stations. Try 10/25/50 km and nearest-first sorting. Distances must say which reference is used.
5. Set maximum price to 0: expect no stations. Clear it, set 20, then combine with power/connector filters. Price and cheapest indicators must use matching units. Remove a chip and then use Reset filters.
6. Click a list row/title and then a map marker. Selection must agree. Pan away and choose Recenter after selecting a reference. Try changing filters quickly and opening details; check for console errors. With no results, the map must show a clear message.
7. Save a station, open its details, toggle Save there, and return. Save again, refresh and choose Saved in the navigation; it must still be present. Remove it from the saved-only view and confirm the empty state is useful.
8. Compare three stations from rows/details. Adding a fourth must be disabled. Remove one using the selection tray and add another. Open comparison; verify all attributes and removal/empty states. On mobile, the table scrolls inside its own panel.
9. Open Calculator from navigation. Defaults should produce 36 kWh, 36 minutes and ₹648.00. Try 90/120 kW, zero price, blank inputs, zero capacity, negative values, SOC above 100 and target at/below current.
10. Open GreenVolt Hub's 120 kW unit calculator: power 120 and sample price 24 should be prefilled, giving 18 minutes and ₹864.00 with the default battery/SOC. A charger without price should request a price.
11. Open `/station/36` directly, then `/station/99999`. The first must render and the second must show Station not found. Check nearby recommendations exclude the current station and directions open a new tab.
12. Test 1440 px desktop, 768 px tablet and 375 px mobile, plus 320 px if possible. Check navigation, filter wrapping, charger rows, calculator validation, comparison, map/list toggle, keyboard focus, buttons and detail-page directions bar. Browser geolocation needs localhost or HTTPS; test permission rejection as well as success.

Tile loading, geolocation and external Google Maps links need an actual browser/network. Full client runtime, mobile interaction, browser storage events and screen-reader behavior should be checked manually if browser automation is unavailable.

## Files in this feature expansion

New:

- `src/hooks/useStationTools.js`
- `src/utils/stationTools.js`, `src/utils/chargingCalculator.js`
- `src/components/StationActions.jsx`, `src/components/StationActions.css`
- `src/components/CompareTray.jsx`, `src/components/CompareTray.css`
- `src/components/NearbyStations.jsx`, `src/components/NearbyStations.css`
- `src/pages/Calculator.jsx`, `src/pages/Calculator.css`
- `src/pages/Compare.jsx`, `src/pages/Compare.css`
- `tests/dataset.test.js`, `tests/advanced-discovery.test.js`
- `tests/station-tools.test.js`, `tests/charging-calculator.test.js`, `tests/rendering.test.js`

Updated:

- `src/data/stations.json`, `src/App.jsx`
- `src/hooks/useDiscoveryState.js`, `src/hooks/useGeolocation.js`
- `src/utils/chargers.js`, `src/utils/filterStations.js`, `src/utils/distance.js`
- `src/pages/Home.jsx`, `src/pages/StationDetail.jsx`, `src/pages/StationDetail.css`
- `src/components/ChargerFilters.jsx`, `src/components/ChargerFilters.css`
- `src/components/ChargerList.jsx`, `src/components/ChargerList.css`
- `src/components/StationRow.jsx`
- `src/components/MapView.jsx`, `src/components/MapView.css`
- `src/components/ResultsBar.jsx`
- `src/components/Navbar.jsx`, `src/components/Navbar.css`
- `src/styles/base.css`, `tests/discovery-filters.test.js`, `README.md`

Existing uncommitted redesign files and prior deletions were preserved. No dependencies, environment variables, secrets, hosting settings, authentication or backend were added or changed. No commit or push is part of this expansion.

## Deployment and future work

Existing Vercel setup is unchanged: root directory `ev-charge-finder` when nested in the repository, build `npm run build`, output `dist`. `vercel.json` rewrites allow direct loading of station and tool routes. Review and commit/push only when explicitly authorized.

Useful follow-up work is vehicle connector/power-limit profiles, browser end-to-end tests and optional favorite import/export. Firebase, accounts, live providers, real availability and verified pricing remain separate future phases requiring an explicit decision.
