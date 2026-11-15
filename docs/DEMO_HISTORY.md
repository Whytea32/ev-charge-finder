# Historical demo implementation reference

This describes the earlier fictional Pune catalogue. The current release keeps its IDs only for saved favourites and booking history. These records are excluded from public discovery, directions and new bookings. Current instructions are in ../README.md and STATION_DATA.md.

﻿# EV Charge Finder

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

## Demo charger-slot bookings

Use **Book demo slot** beside a charger on a station detail page. The booking route is `/booking?station=<station ID>&charger=<charger ID>` and **My Bookings** is available at `/bookings` and in the main navigation.

Every booking screen states: **Demo reservation — no real charger is reserved.** These are browser-only planning records, not station-provider reservations or real availability. A charger's `demoStatus` is deliberately ignored by booking logic.

### Time and booking rules

- All date selection, slot boundaries and labels use **Asia/Kolkata (IST)**, independent of the device's timezone.
- Choose today or one of the next six calendar dates. Demo hours are **06:00–22:00 IST**.
- Start times are every 30 minutes. Durations are 30, 60, 90 or 120 minutes. The whole session must fit within the demo hours.
- A start must be strictly in the future. Slot labels refresh every 30 seconds and on focus/visibility changes; saving and cancellation always recheck the actual current time.
- Active bookings for the same station and charger conflict when `newStart < existingEnd && newEnd > existingStart`. Adjacent bookings are allowed. Different chargers or stations do not block one another.
- Cancelled bookings do not block slots. Only upcoming active bookings can be cancelled; an inline confirmation lets the user keep the booking instead.
- My Bookings separates upcoming, in-progress demo windows, past, and cancelled records. Station links and individual charger details remain available.
- No payment, login, network reservation request or sample-availability check is performed.

### Booking persistence and limitations

The separate localStorage key is `ev-charge-finder:bookings:v1`. Its value is `{ version: 1, bookings: [...] }`. Each record includes `id`, `stationId`, `chargerId`, UTC ISO `startAt`, `endAt`, `createdAt`, `status` (`active` or `cancelled`) and `cancelledAt` (UTC ISO or null). The existing station dataset and favorites storage format are unchanged.

Invalid records, duplicate IDs and stale station/charger references are ignored with a visible notice. Historical records are retained even after they fall outside the seven-day window. Corrupt or unsupported storage is not automatically overwritten. Unreadable storage blocks new saves; failed writes never show a successful reservation or cancellation. Retry saved bookings rereads storage after browser settings or data are repaired. Clearing this site's browser data removes these demo records.

A successful save rereads current storage and rechecks the selected charger, date, duration, time and overlaps. Storage events refresh other tabs on the **same origin**. Cooperating tabs use Web Locks to serialize writes where available; a changed-storage check also detects intervening writes. This is still not an authoritative multi-user booking service. Without Web Locks, simultaneous cross-tab writes cannot be guaranteed atomic. Different browsers, devices, profiles, hostnames or ports do not share booking data. Real bookings would require a shared backend and station-provider support.

### Booking files

Created:

- `src/utils/bookingTime.js`: IST date window, slot conversion and formatting.
- `src/utils/bookings.js`: charger lookup, validation, conflict rules and history classification.
- `src/utils/bookingStorage.js`: versioned persistence, fresh-read creation and cancellation.
- `src/hooks/useDemoBookings.js`: shared state, storage-event refresh and same-origin write coordination.
- `src/hooks/useBookingClock.js`: time-based display refresh and cleanup.
- `src/components/BookingForm.jsx`, `BookingDetails.jsx`, `BookingNotice.jsx`, `BookingStorageStatus.jsx`.
- `src/pages/Booking.jsx`, `MyBookings.jsx`, `Booking.css`.
- `tests/bookings.test.js`, `tests/booking-rendering.test.js`.

Modified: `src/App.jsx`, `src/components/ChargerList.jsx`, `src/components/ChargerList.css`, `src/components/Navbar.jsx`, `src/components/Navbar.css`, `tests/rendering.test.js` (disable unused WebSockets for parallel rendering tests), and this README. Booking pages load on demand so their UI code and styles are not loaded with the initial discovery screen. The station dataset, dependencies, secrets and deployment configuration are unchanged.

### Manual booking checks

Run `npm run dev` (or `npm.cmd run dev` in PowerShell), then use the exact origin printed by Vite for every test tab:

1. Open `/station/1` and choose **Book demo slot** on the 120 kW charger. Confirm the page identifies `st1-c3`, 120 kW and CCS2 and includes the demo reservation notice. Existing calculator links must still work.
2. Choose tomorrow, 60 minutes and 10:00 IST; confirm. Expect a success card and a record in My Bookings. Refresh: the record should remain. The UTC stored start corresponds to 04:30 UTC, while the interface always shows 10:00 IST.
3. Reopen the same charger/date and try 10:00 or 10:30 for 60 minutes: they should be blocked. Try 09:00 or 11:00 for 60 minutes: adjacent starts are allowed. Select a different charger: 10:00 should remain selectable.
4. Cancel the upcoming record via My Bookings. First try **Keep booking**, then confirm cancellation. Its cancelled history remains, and its former slot becomes selectable again. Past or in-progress records must not offer cancellation.
5. Test all four durations. For 30 minutes the latest start is 21:30; for 120 minutes it is 20:00. 05:30 and 22:00 are never offered. Past starts today are disabled. Today plus six calendar days is the final offered date.
6. With the form open, let a selected start pass or let another same-origin tab book it. It must not save an overlapping/past slot even if the form was previously valid. Selecting a different date or duration clears the prior start selection.
7. Open two tabs on the same origin and charger. Create or cancel in one; the other should refresh without reloading. Attempt simultaneous confirmation: on browsers with Web Locks, only one overlapping booking should succeed. This remains browser-only demo coordination.
8. Change the device timezone to a different zone, reopen/refresh the page and check that the same seven IST dates and IST times are shown. UTC-to-IST midnight is 18:30 UTC. The automated tests also compare timezone results in UTC, America/Los_Angeles and Asia/Kolkata.
9. Open `/booking`, an unknown station ID, or a nonexistent charger ID: expect a useful choose-a-charger state and return link. Stale saved station/charger IDs should be ignored with a notice rather than crashing.
10. In a disposable browser profile, block site storage or use a quota/storage failure simulation. Saving must fail clearly and never show a success card. Corrupt or unsupported data under only the booking key should show an error and remain untouched; after restoring valid data, use Retry saved bookings. Favorites must remain unaffected.
11. Test keyboard-only date/duration selection, arrow keys through start-time radios, focus on validation/success, My Bookings links and cancellation confirmation. Test 1440 px, 768 px, 375 px and 320 px widths for navigation, slot grids and history wrapping.
12. Recheck discovery filters, map selection, favorites, calculator, comparison and station detail links. Run `npm test`, `npm run lint` and `npm run build`.

Booking tests exercise timezone and calendar boundaries, allowed hours, future starts, conflicts, adjacency, multiple chargers, cancellation, malformed/stale storage, write failures and intervening changes. Rendering tests cover links for all 91 chargers, the booking controls, missing routes, storage errors, navigation and history groups. Client interaction, storage-event delivery and responsive behavior still require browser verification when browser automation is unavailable.
