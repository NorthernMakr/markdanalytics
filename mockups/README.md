# Mock-ups (not part of the site)

`homepage-v12-island.astro.txt` is the homepage mock-up Mark reviewed on Nov 28-29: the six steps as a trail down
Vancouver Island (Port Hardy, Campbell River, Tofino, Parksville, Nanaimo, Victoria), with the stops' links on the
map and a short opening in the top left. It was built against an older copy of `src/pages/index.astro` (before the
`wiki:` page names), so port it to the current file rather than copying it over.

`scripts/build-island-map.py` prints the island outline, mainland, route and stop positions as JSON, generated from
latitude and longitude. The mock-up's `ISLAND`, `ROUTE`, `MAINLAND` and stop coordinates come from it.
