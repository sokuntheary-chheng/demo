# Where2Open prototype

A static, browser-only prototype of a location-intelligence tool for people opening a business in Phnom Penh. It scores any point from bundled open data, lets you save and compare candidate sites, and runs the search like a project (competitors, visits, reminders, checklist, break-even planner). Plans, roles, listings and checkout are **demos**: nothing is verified, nothing is charged, and roles and limits are checked in your browser only.

## Run it

Open `index.html` in a browser (it works from `file://`). Base-map tiles come from a third-party server that may refuse a `file://` page; if you see an "API key" watermark, serve the folder instead:

```
python -m http.server 8000     # then open http://localhost:8000/0proto/
```

The map also draws the bundled khan boundaries and major roads, so it stays usable without tiles.
The first account created in a browser is the super admin (prototype rule).

## Layout

| Path | What |
|---|---|
| `index.html`, `css/` | The shell and styles (theme tokens in `css/app.css`) |
| `js/core/` | Data and logic, no DOM: storage, auth, business, scoring, sites, insight, advisor, manage, planner, plans, listings, reports, area |
| `js/ui/` | Screens: wizard, businesses, explore, sites, analytics, ideas, manage, area, plans, listings, admin, reports |
| `js/data/open.js` | Access to the open datasets (every query returns `null`, never 0, when data is missing) |
| `js/app.js` | Shell: navigation, dialogs, sign-in, assistant chat, settings |
| `data/open/` | Bundled datasets: khans, places, population grid, roads, taxonomy |
| `data/pipeline/` | Scripts that re-download and rebuild the datasets (Overpass, WorldPop) |
| `tests/` | Unit tests (`node --test`) and browser tests (Playwright) |

## Test

```
node --test tests/*.test.js
NODE_PATH=<dir containing node_modules/playwright> node tests/e2e/phase-g.e2e.js   # whole journey
```
`tests/e2e/phase-a` … `phase-g` each cover one build phase; `phase-g` walks a new user from sign-up to a chosen site and loads every view.

## Principles the code enforces

- Three kinds of data stay apart: **open** (sourced), **yours** (typed), **calculated** (derived, stored with model and data versions).
- The score is `0.25 Population + 0.25 Target customers + 0.20 Competition + 0.15 Accessibility + 0.15 Facilities`. A factor without usable data is left out and the rest re-weighted, never scored as zero. Budget is not a factor. It is a suitability score, never a probability of success.
- No age, income, flood, crime or zoning data is shown, because the bundled sources do not contain it. The app says so.

## Data

OpenStreetMap © contributors (ODbL 1.0). WorldPop 2020 (CC BY 4.0). Coverage in OpenStreetMap is uneven; thin categories lower confidence or drop a factor, and the app says which.
