# Map, scrolling and discovery repair

## Measured fault

The previous grid used an automatic minimum row height. With 433 station cards, its sidebar and Leaflet canvas grew to approximately 115,038 pixels, despite a 660-pixel grid. The clipped parent made the list appear unscrollable and left most map tiles far outside the visible area.

The workspace now uses an explicit `minmax(0, 1fr)` row, zero minimum sizes on its grid items, a bounded map height and a shrinking, independently scrollable desktop list. Leaflet invalidates and refits its view after container resizing or switching from List to Map. Mobile/tablet layouts use page scrolling for the list and keep List/Map controls reachable.

At the verified 1280×1000 desktop viewport, the map is 750 pixels tall and the list has a 569-pixel viewport with overflowing content that scrolls normally. Actual map tiles load; keyboard panning, zoom and Fit stations work.

## Discovery changes

- Default discovery includes 118 real source listings with reported charging at least 30 kW, instead of presenting all 433 records at once. The cloud data, canonical IDs, favourites and booking archive have not been deleted or reassigned.
- Five visible choices: All fast (30 kW and above), 30 kW, 60 kW, 90 kW, and 120+ kW. Exact 30/60/90 choices and the inclusive 120+ threshold apply to the same configuration as connector/price filters. Original numeric deep links still work.
- The current source catalogue has 39 locations with 30 kW, 79 with 60 kW, none with 90 kW, and five with at least 120 kW. Categories can overlap at mixed-power sites; their counts must not be summed. Empty categories stay honest instead of inventing chargers.
- Only 20 cards render initially. Show more adds another 20. Selecting a map station outside the visible batch reveals its corresponding row automatically.
- Selecting a station opens an actionable map card: power/connector, details, directions, Save, Compare and previous/next station. A selected pin is positioned above the preview card. Desktop map expansion uses the full width and Escape restores the workspace.
- City, search and power selection survive navigation to station details and back. Saved items retain access to slower/unknown equipment.
- The [ChargeZone reference](https://www.chargezone.co.in/about-us) informed the stronger typography, spacious introduction, clear calls to action and linked journey sections. The green identity and charger SVG are original to this application; no ChargeZone assets or business claims were copied.

## Validation

`npm test`: 90 passed, one emulator-only test skipped; lint and build pass. The existing fallback-data chunk size warning remains. No dependencies were added for this repair.

Browser checks covered 1280×720, 1280×1000, 768×1024, 390×844 and 320×740. Tested loaded tiles, list scrolling, incremental loading, city/power filters, empty 90 kW results, map/list selection, next/previous preview, map expansion/Escape, keyboard map movement and zoom, saved/comparison state, and round-trip detail navigation. Test-only saved/comparison selections were removed afterward. No horizontal overflow was observed at the checked phone/tablet widths.

Live occupancy, tariffs and field verification remain source limitations. This change does not add real reservations or claim unavailable information. No cloud imports, Git commits, pushes or website deployments were performed for this repair.
