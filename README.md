# EV Charge Finder

React + Vite + JavaScript + Leaflet discovery for Mumbai and Navi Mumbai. The database contains **433 source-listed locations: 359 in the Mumbai discovery window and 74 in the Navi Mumbai window**. Discovery defaults to **118 locations with charging rated at least 30 kW**, shown in batches of 20. Discovery windows include nearby localities; they are not municipal boundaries.

These are real-source listings, **not field-verified public-access or live-availability guarantees**. Confirm access, connector, tariff and operating status with the operator before travelling. Government/private ownership in the BEE report does not establish public/private access.

## Run

```sh
npm ci
npm run dev
npm test
npm run lint
npm run build
```

Use `npm.cmd` if PowerShell blocks `npm.ps1`. Vite prints the actual local URL; existing sessions may occupy 5173. Keep the same hostname and port to retain browser favourites and demo booking history.

## What works

- Map/list selection, dense-location clusters, searchable station cards, a station preview with next/previous browsing, map fit/expand controls and Mumbai/Navi Mumbai area selection. City selection survives trips to station details.
- Connector, 30/60/90/120+ kW shortcuts, energy-price and device-distance filters; sorting; saved stations; comparison of up to three stations.
- Near me selects the nearest matching source listing within 50 km and opens its popup. Up to three nearby choices are ranked by straight-line distance. Returning users with an existing location grant are located automatically.
- Optional travel mode samples location at most every 15 seconds, refreshes the nearest selection after 500 m of movement, pauses watching when the page is hidden and cleans up the watcher. Location is not persisted to Firestore or browser storage.
- Station details, source attribution and freshness, Google Maps directions, charger-specific calculator links and charging estimates. Unknown information remains unknown.
- Cloud Firestore station reads, manual data refresh, timeout/error/retry states and a bundled last-good source catalogue for interrupted cloud connectivity. Map tiles still need their own connection.
- Existing numeric demo IDs, favourites and booking records remain intact. Archived Pune demo favourites are visible under Saved; their detail pages explain the archive. Existing upcoming demo bookings can be cancelled. New reservations for real or archived equipment are unavailable.

Live occupancy is not connected. Available-only filtering correctly returns no real stations. Unknown prices do not pass an energy-price ceiling. Operational status from a directory never means a connector is free.

## Routes

**Chargers along your route:** choose **Plan my route**, search/select a start point (or explicitly use your location), then search/select a destination. The road route loads automatically with matching chargers in a 1, 2 or 5 km corridor, ordered along the trip. Power/connector filters, saved IDs and booking history are preserved. These are proximity estimates, not driving detours or live availability. Public Photon/FOSSGIS services are suitable for modest prototype use; production needs a provider and application-wide request limits. See [route planner setup, limitations and checks](docs/ROUTE_PLANNER.md).

| Route | Purpose |
| --- | --- |
| `/` | Discovery and saved stations |
| `/station/:id` | Source-listed station or archived demo details |
| `/calculator` | Charging estimate; optional station/charger query parameters |
| `/compare` | Compare selected stations |
| `/bookings` | Existing browser-only demo history and cancellation |
| `/booking` | Guarded demo booking route; public real equipment is never reservable |

## Cloud station database

The configured project is `voltgrid-82e86`, default Firestore database in `asia-south1`. Copy `.env.example` to ignored `.env.local` only for a fresh setup; **do not overwrite an existing configured file**. Firebase web-app configuration uses `VITE_FIREBASE_*`; it is public configuration. `OCM_API_KEY` and Google account credentials are server-only and must never use a `VITE_` prefix.

```sh
npm run stations:import                 # fetch OCM and prepare the combined review report; no DB writes
npm run stations:import -- --publish    # authenticated server upserts and regenerated fallback snapshot
npm run stations:verify                # anonymous, read-only cloud validation
```

Publication uses Google Application Default Credentials outside the repository. OCM requests use the configured local key. BEE records come from a pinned, reviewed official report excerpt. Imports preserve stable IDs, skip unchanged content, record private import runs and quarantine records with unsupported rights or invalid locations. They do not automatically delete missing records. See [station data and source rights](docs/STATION_DATA.md) before refreshing or expanding coverage.

Firestore rules allow individual published-station reads and published-only queries capped at 501. All browser writes and all other collections are denied. Admin imports use IAM and bypass client rules. Budget alerts, provider monitoring and App Check are follow-up production work; public reads can still incur usage costs.

## Local database and security checks

Requires Java 21+ and Firebase CLI. The project uses the existing Node test runner, Firebase SDKs and the small rules-testing package.

```sh
npm run test:database  # isolated demo-voltgrid emulator: seed, client/model round trip and rules checks
npm run test:rules     # rules checks only
npm run emulators     # local Firestore, never the cloud project
```

In another PowerShell terminal, while the emulator is running:

```powershell
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
npm run emulator:seed
npm run dev:emulator
```

The emulator development script overrides Firebase configuration only for its own process. It does not edit `.env.local`. Stop it and use `npm run dev` to return to cloud data. Tests and seeding reject non-local emulator targets. Emulator data is disposable; the database test clears that isolated demo database.

## Validation and release

See [manual and automated validation](docs/VALIDATION.md). Browser visual/interaction checks remain required where automation is unavailable. The deployment configuration is unchanged; Vercel uses the existing SPA rewrites, `npm run build`, and `dist`. Firebase web configuration must also be set in the deployment environment for cloud refresh; the source snapshot still supports discovery without it.

No account system, payment service, real booking API or live occupancy feed is implemented. Demo booking history remains browser-only under `ev-charge-finder:bookings:v1`; favourites retain `ev-charge-finder:favorites:v1`. Different origins, profiles and devices have separate browser records. The historical demo implementation and its booking/timezone rules are preserved in [the archive reference](docs/DEMO_HISTORY.md).

The code is ready for review locally. Git commits, pushes and website deployment require the user's next explicit instruction.
