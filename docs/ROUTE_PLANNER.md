# Chargers along a driving route

Choose **Plan my route** on the home page (or expand **Find chargers on your route**). Search for a start and destination, then select each result. Alternatively explicitly choose **Use my location as start**. A road route loads automatically when both endpoints are selected. Search uses explicit submission, not autocomplete.

The map draws the OSRM driving route and endpoint circles. **Fit route** restores the whole journey even when no stations match. The list defaults to journey order, with approximate kilometres from the start and straight-line kilometres off the route. Existing power, connector, price, saved-only and sort controls still work. Route mode searches both catalogue cities; the city selector is disabled until the trip is cleared. Selecting a trip endpoint resets city, station-name search, saved-only mode, GPS radius, selected station, sort and GPS map-follow, while retaining power, connector and price choices. Saved IDs and bookings are untouched.

The corridor is selectable at 1, 2 or 5 km, default 2 km. Geometry is projected onto each road segment, including the endpoints; results are ordered by the closest segment's progress. Progress is scaled to the provider's road distance. Equal-distance segments on loops use the earliest progress. This is **not a driving detour calculation**: nearby equipment might be on the other side of a barrier or lack public access. Confirm access and compatibility before travelling. This feature does not compute battery range or charging stops needed to complete a trip.

Trips live only in App-owned memory, survive opening station details and returning, and clear on reload or **Clear route**. Search and route caches are bounded to 30 entries each, expire after five minutes and use memory only. Request cancellation and endpoint identity guards prevent an older response from replacing a newly selected trip. Requests time out after 15 seconds. A start and destination within 100 m are rejected; road snapping is limited to 2 km. All coordinates and road metrics are validated. Cancelled requests do not become user-facing failures.

## Providers and production limits

- Search: [Photon / Komoot](https://photon.komoot.io/), with India results and Maharashtra location bias. Its public server permits reasonable usage but can throttle or block heavy use and offers no availability guarantee. No Nominatim public endpoint is used.
- Routing: [OSRM / FOSSGIS](https://routing.openstreetmap.de/about.html), driving profile and GeoJSON geometry. The public server requires attribution, correct browser referrer, at most one request per second and no heavy usage. Coordinates are transmitted to and may be logged by that service. The UI discloses external search/routing before trip selection.
- Map/search/route data: [OpenStreetMap contributors / ODbL](https://www.openstreetmap.org/copyright). Attribution and a **Fix the map** link remain visible for an active route, including when the editor is collapsed.

The shared client service spaces outgoing requests by 1.1 seconds within one app instance, caches results and cancels stale requests. **This does not enforce a global limit across users or tabs. Before a broad public release, use a managed or self-hosted geocoder/router with appropriate terms, and an application-wide gateway/rate limiter/cache.** Do not claim this prototype's public endpoints are a production SLA. No server proxy, paid plan, API key, database change or deployment was added for this feature.

Optional `VITE_GEOCODER_URL` and `VITE_ROUTER_URL` select Photon-compatible and OSRM-compatible endpoints at build time. They are public browser configuration, never secret storage. An authenticated commercial provider needs a server-side integration rather than a secret in a `VITE_` variable.

Road distance and time are estimates without live traffic. Charger occupancy is unknown. The catalogue covers source-listed locations across Maharashtra and is incomplete; a blank stretch can still have chargers absent from our sources. The external Google Maps directions link transmits selected endpoints only when opened and may choose a different route. It does not add a charger waypoint or initiate navigation automatically.

## Validation

Automated tests cover curved-road proximity versus endpoint straight lines, corridor boundaries/widening, endpoint inclusion, journey order and reversal, looping/duplicate segments, longitude wrapping, invalid coordinates and archived demos, opaque ID preservation, same-charger filters, geocoding parsing, road parsing/snapping, network/quota errors, caching/expiry, request spacing and cancellation. Server-rendering checks cover labels, disclosure, escaped labels, errors, loading and zero-match routes.

Manual checks:

1. Start `npm run dev`. Open the home page and choose **Plan my route**. Search **Dadar Mumbai**, choose Dadar at Ranade Road Extension; search **Vashi Navi Mumbai**, choose Vashi at Vashi Station Road. Confirm a blue road line, endpoint circles, journey distance/time and ordered station list. Exact route and count may change with provider/catalogue updates.
2. Change corridor 1 → 2 → 5 km. Counts should increase or stay equal with identical charger filters. Test 30, 60, 90 and 120+ kW and a connector filter. An empty result retains the road route and explains catalogue coverage. **Fit route** still works.
3. Select a station, open details and return. Confirm trip endpoints, corridor and filters remain, and favourites/comparison still work. **Clear route** returns to city discovery without rewriting saved data.
4. At phone widths 390 and 320 px, confirm there is no horizontal overflow. Search results and route controls must be keyboard usable; submit searches with Enter, select a result with Tab/Enter. Switch List/Map, select a station, and confirm bounded desktop list scrolling remains functional.
5. With browser location permitted, explicitly choose **Use my location as start**. Test denial/timeout and manual origin fallback. No GPS coordinates should be sent to routing until the user chooses a route origin and destination.
6. Test offline/search quota/no road route, retry, quickly edit or clear endpoints while requests are pending, and refresh. Do not display an old road line with new endpoint labels. A reload clears trip state. Test provider failures on a disposable development setup; no production data changes are required.
