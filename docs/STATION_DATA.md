# Maharashtra station catalogue and source rights

## Coverage and limits

The expanded catalogue contains **4,140 source-listed locations** and **4,484 connector/configuration records**: 4,053 BEE locations and 87 Open Charge Map locations. These are not counts of independently verified physical sites or individually identified chargers. Nearby records can represent different operators, different equipment or source duplicates.

Discovery windows: Mumbai 548, Navi Mumbai 227, Pune area 1,475, Nashik area 112, Nagpur area 135, Chhatrapati Sambhajinagar area 69, Kolhapur area 77, Solapur area 36, Amravati area 20, and 1,441 other Maharashtra locations. The city windows are convenience filters, not municipal boundaries. Statewide retrieval uses a broad envelope (15.6–22.1 N, 72.6–80.9 E), not an administrative polygon. Outside the two legacy metro windows, OCM records additionally require a recognized Maharashtra state label. Explicit neighbouring-state labels are rejected everywhere. BEE rows must explicitly name Maharashtra and have valid in-envelope coordinates.

Use Show all power ratings to include lower-power and light-EV listings; the 30/60/90/120+ kW shortcuts and fast default remain. Check vehicle/connector compatibility.

This is incomplete source coverage. It does not mean every Maharashtra charger is listed, open to the public, operational or vacant. Confirm access, connector, tariff and operating status with the operator. Source city/address/coordinate inconsistencies can remain; import success is not field verification.

## Source permissions

- Open Charge Map: https://openchargemap.org/about/terms and https://raw.githubusercontent.com/openchargemap/ocm-docs/master/Model/schema/ocm-openapi-spec.yaml. Only live contributor records with provider ID 1, an open-data flag and CC BY 4.0 metadata are admitted. Other providers need separate licence review. Appropriate attribution remains visible.
- BEE: https://www.beeindia.gov.in/WriteReadData/RTF1984/RTF-PDF-e1b78a871e013df5_1776149188.pdf, Ministry of Power, Government of India. PDF metadata records creation on 17 February 2026; this is not station verification.
- BEE reproduction policy: https://www.beeindia.gov.in/show_content.php?lang=1&level=1&lid=232&ls_id=379. Accurate, non-misleading reproduction requires prominent source acknowledgement, excluding expressly third-party-copyrighted material. The policy is not CC BY or GODL.
- OpenStreetMap supplies map tiles and map attribution; no OSM station database was imported.

## Reproducible input and review

scripts/data/bee-maharashtra.json contains 5,747 exact twelve-cell Maharashtra table rows, page/row locators, the source URL, policy URL and original PDF SHA-256. Whitespace is normalized; missing cells are never filled. scripts/extract-bee-maharashtra.py checks that hash, finds Maharashtra pages and extracts tables using locally installed pdfplumber/pypdfium2. These are extraction tools, not app dependencies. Four sample table layouts were rendered and inspected; this is not a manual verification of every location. All 1,039 original launch rows match the extracted cells exactly. The original bee-launch.json stays as an identity/regression fixture.

The source review quarantines 244 rows/records, including neighbouring states, insufficient addresses, invalid coordinates, unsupported licences and previously flagged listings. The report contains 618 proximity candidates within 75 m. Proximity never causes an automatic merge. Existing explicit review decisions remain effective, including the Phoenix Marketcity address merge and excluded OCM test/contradictory listings. Rejected records and candidates are available in ignored .local/imports/ocm-review.json.

All previous 433 station IDs and 535 charger IDs are preserved. BEE identities derive from normalized operator/address/coordinates; configuration identities derive from connector type and source power text. OCM IDs are ocm:<POI ID>, retaining provider IDs, UUIDs, source links and attribution. Repeated equal configurations have unknown aggregate quantity; the importer never manufactures individual EVSE IDs or sums duplicate rows.

## Import and publication

    npm run stations:import
    npm run stations:import -- --cached
    npm run stations:import -- --cached --publish
    npm run stations:verify

The first command fetches OCM pages sequentially using stable ID cursors, a server-only key, a custom user agent and spacing between pages. It stores a complete ignored raw cache. --cached reuses a matching complete cache no older than 24 hours, avoiding duplicate API calls. A preview does not write Firestore.

Publication uses Google Application Default Credentials outside the repository and requires the intended voltgrid-82e86 project. Source credentials never enter VITE variables. Cloud reads are paginated. The importer preserves absent published records, rejects removal of any existing charger identity, and only upserts changed source content in batches of 400. Fingerprints omit import timestamps; unchanged records retain their original provenance timestamps. A partial batch failure is recorded as incomplete and requires retry. Only a successful publication replaces the bundled last-good snapshot. No import deletes or silently unpublishes missing records.

Private importRuns records retain summary counts and a bounded rejection sample; full review details stay in the local report to avoid oversized Firestore documents. Source station documents remain browser-read-only, including for admins. Admin charger settings are a separate overlay.

## Client reads and performance

The existing repository/adapter normalizes the versioned model and preserves IDs, unknown values, connector groups and old favourites/history. Firestore reads use document-ID cursors with 500 documents per page. Existing rules still bound each station query to at most 501 and each settings query to at most 1001. The client rejects duplicate pages, failures and totals above 10,000 stations or 20,000 settings per collection; incomplete responses never replace the last-good catalogue.

Discovery starts from the bundled source catalogue. Initial cloud refresh reads the booking mode and normal admin overrides, not all 4,140 stations or all 4,484 development settings. Opening station details, a booking form or an admin station editor loads that station's current settings; development settings are never bulk-read for discovery. Pending and failed settings hide booking/editor actions. The selected charger is rechecked transactionally before saving.

The explicit home catalogue Refresh action can fetch the full paginated station catalogue. Settings refresh invalidates per-station caches; failed/incomplete responses retain source discovery and disable online actions. Requests have a 45-second UI timeout. Full refreshes still cost thousands of reads, so they should be infrequent. The map clusters markers and lists show 20 results at a time. The fallback data chunk is about 6.1 MB raw / 464 kB gzip; regional manifests/lazy snapshots are a future optimization.

The final cloud settings verification returned resource-exhausted after successful import, schedule creation and a 4,140-record public read check. No billing setting was changed. Discovery remains usable from the bundled data; cloud booking needs Firestore quota availability. Inspect the project Usage tab to identify the exhausted quota. Firebase documents free quota and daily reset at https://firebase.google.com/docs/firestore/quotas. Further testing uses the isolated local emulator instead of repeatedly reading the cloud catalogue.

## Availability, booking and archived demos

Keep importedAt, sourceUpdatedAt, sourceVerifiedAt and independent verification.verifiedAt separate. BEE does not provide per-site occupancy or verification times; those remain unknown. OCM operational flags are directory status, not occupancy.

All sourced configurations retain their aggregate identity. Development booking adds labelled isolated test schedules, without claiming verified physical chargers. Real equipment booking requires explicit operator/equipment verification in normal admin settings. Booking capacity is enforced within this app, not at provider equipment. See docs/CLOUD_BOOKINGS.md.

The original numeric Pune demos remain archived outside public discovery. Old IDs, favourites, demo history and cancellation still work; fictional positions do not appear on the map. Location watching stays in memory and is never written into Firestore or localStorage.
