# Leaflet 1.9.4 (vendored)

Copied unchanged from the npm package `leaflet@1.9.4` (`dist/leaflet.js`, `dist/leaflet.css`, `dist/images/`), so the
prototype can show its map library without internet access (the demo fallback, D-20). The files are byte-identical to
the ones previously loaded from `unpkg.com`:

- `leaflet.js`  sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=
- `leaflet.css` sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=

Licence: BSD 2-Clause, Copyright (c) 2010-2023 Volodymyr Agafonkin, and (c) 2010-2011 CloudMade. The full text is in
`LICENSE` in this folder and must stay with the files.

Map tiles are not vendored. They still come from the internet; without it the map background is blank, and the prototype
draws the khan boundaries and major roads itself so it stays usable.
