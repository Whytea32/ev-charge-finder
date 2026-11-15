# Station catalogue and source rights

## Launch data

The published launch snapshot has 433 source listings: 4 from Open Charge Map and 429 grouped BEE report locations. There are 359 records in the Mumbai discovery window and 74 in the Navi Mumbai window. These windows include nearby localities and do not claim exact administrative boundaries or complete regional coverage. Some sites may be residential, restricted, outdated or incorrectly positioned by their source. Access is unknown unless a source explicitly reports it. Import success is not field verification.

- [OCM API specification](https://raw.githubusercontent.com/openchargemap/ocm-docs/master/Model/schema/ocm-openapi-spec.yaml) and [terms](https://openchargemap.org/about/terms).
- [BEE official station compilation](https://www.beeindia.gov.in/WriteReadData/RTF1984/RTF-PDF-e1b78a871e013df5_1776149188.pdf), Ministry of Power, Government of India. PDF metadata records creation on 17 February 2026; this is not a station verification timestamp.
- [BEE reproduction policy](https://www.beeindia.gov.in/show_content.php?lang=1&level=1&lid=232&ls_id=379) permits accurate, non-misleading reproduction with prominent source acknowledgement, excluding material expressly copyrighted by others. No such separate notice was identified for this table. The policy is not labelled CC BY or GODL. Retain its attribution and policy link when redistributing the excerpt.

OCM contributor records are admitted only when provider ID 1, open-data flag, CC BY 4.0 licence metadata and live publication are present. Third-party OCM licences require separate review even when marked open data. Copyright/attribution is shown in the discovery footer and on each station detail page. No OSM station data was imported; OpenStreetMap supplies the base map with its separate map attribution and tile policy.

## Files and data flow

1. `scripts/data/bee-launch.json` contains the exact twelve table cells, PDF page and row locator for the reviewed launch-area car-connector rows, plus the original PDF SHA-256, source URL and reuse-policy URL. It is a pinned input, not an automated scrape of changing PDF layouts. LEV-only rows are outside the launch car-connector scope.
2. `scripts/lib/bee.js` groups configurations by normalized operator/address and six-decimal coordinates. IDs are `bee:<derived SHA-256 prefix>`; they are explicitly derived, not invented provider EVSE IDs. Repeated identical configurations have unknown aggregate quantity because duplicates cannot safely be counted as physical equipment.
3. `scripts/lib/ocm.js` maps bounded OCM results. Canonical IDs are `ocm:<POI ID>`, with provider ID, UUID, source link, operator ID, attribution and licence retained. Connection quantities remain aggregate configurations, never expanded into individual units. Tariff free text is retained without guessing numeric INR/kWh.
4. The importer queries the two coverage boxes with country/open-data filters, stable ID order and ID-cursor pagination. It fails on an incomplete response or a catalogue exceeding the current 500-record read budget. It requires a valid result for both launch windows before publication.
5. The review report is written under ignored `.local/imports/ocm-review.json`. It includes rejected records and proximity-based duplicate candidates. Proximity alone is not proof of a shared site; candidates remain separate pending review. `*-review-decisions.json` records explicit exclusions/merges. Phoenix Marketcity's two address variants are merged with both source locators retained. Different wings are not silently merged.
6. Authenticated Admin SDK upserts go into `stations/{canonicalId}`. Content hashes exclude import time; repeating an unchanged import writes zero station documents. Source import times remain unchanged on unchanged records. Private `importRuns` records capture start/completion/failure, rejects and duplicate candidates. Browser access to those runs is denied.
7. Writes are committed in batches of at most 400. A later batch failure can leave a partial but individually valid cloud update; the run is marked incomplete and must be retried. The last-good bundled snapshot is replaced only after every batch succeeds. No import deletes a missing record automatically. Source removals or corrections require a reviewed unpublication decision.
8. `src/data/stationModel.js` validates and normalizes the versioned model. `stationAdapter.js` provides the existing rendering shape without losing canonical IDs, unit/connector relationships or unknown values.
9. `stationRepository.js` initializes the public catalogue from `publishedStations.json`. The React provider refreshes it through a bounded Firestore Lite query; malformed responses retain the last-good catalogue. The 12-second UI timeout and retry action keep cloud failures usable.

## Verification and availability

Keep `importedAt`, `sourceUpdatedAt`, `sourceVerifiedAt` and independent `verification.verifiedAt` separate. BEE does not provide per-site verification/occupancy timestamps; those remain null. An OCM operational flag is directory information, not a live session/occupancy feed. All imported equipment is currently aggregate and cannot be booked. Unit counts and prices remain unknown when the source does not establish them.

The app's location watcher stays in memory; it does not write user coordinates into Firestore or localStorage. Map tiles and external directions use their providers' normal requests. Travelling mode does not introduce a live charger-status integration.

## Archived demo identities

`src/data/stations.json` is now an archive, not public discovery data. Its numeric station IDs, canonical `demo:<id>` aliases and original charger IDs remain unchanged for browser favourites and demo booking history. Archived details disable new bookings and directions. Real IDs are not assigned to old demo favourites, and fictional positions never appear in the launch map. Unresolved real favourite IDs are retained during cloud outages.

## Expansion

Add reviewed coverage configuration, lawful source records and appropriate regional pagination before expanding Maharashtra beyond the 500-record launch budget. Introduce operator-confirmed public access, correction review, explicit source refresh/removal handling and provider contracts before promising a production-complete public charging network. Keep source keys on the server, client writes denied and imported operational status separate from live occupancy. Real reservations additionally require provider equipment identifiers and a shared authenticated reservation service.
