<div align="center">

# Where2Open

**Business Location Intelligence Platform**

_Find the right place. Make smarter decisions._

[**Open the live app →**](https://where2open.vercel.app/)

<img src="apps/web/public/images/product/site-analysis.webp" alt="Ranked candidate sites beside a map of Phnom Penh" width="820">

</div>

Built for the Open Data × AI Venture Hackathon 1.0 (theme: Smart City & Urban Services).

> The score measures **location suitability**. It is not a prediction of profit, sales or foot traffic. Population is a modelled estimate, and OpenStreetMap coverage in Cambodia is incomplete.

## Contents

1. [Introduction](#1-introduction)
2. [Product features](#2-product-features)
3. [How it works](#3-how-it-works)
4. [Data sources](#4-data-sources)
5. [System architecture](#5-system-architecture)
6. [Technology stack](#6-technology-stack)
7. [Screenshots and demo](#7-screenshots-and-demo)
8. [Getting started](#8-getting-started)
9. [Project structure](#9-project-structure)
10. [API documentation](#10-api-documentation)
11. [Testing and quality assurance](#11-testing-and-quality-assurance)
12. [Deployment](#12-deployment)
13. [Limitations and future roadmap](#13-limitations-and-future-roadmap)
14. [Contributors](#14-contributors)
15. [License](#15-license)

## 1. Introduction

### Project overview

Where2Open is an AI-assisted geospatial tool that helps small-business owners in Phnom Penh compare candidate sites. It turns open data into a 0 to 100 suitability score with a five-factor breakdown, sources and missing-data warnings. Coffee shops are the first and only calibrated business type.

### Problem statement

Small businesses often choose a location by intuition and from scattered sources: map apps, government portals and walking around. There is no single, data-based way to compare candidate sites on population, likely customers, competition and access.

### Our solution

One place to choose an area, score it against a business type, compare the best sites and see why they rank that way. The same input always gives the same score, and every result says which data it came from.

### Target users

| Users | Support today |
|---|---|
| Coffee shop owners and founders | Calibrated preset |
| Restaurant, convenience store, pharmacy and hotel owners | Preview (not calibrated) |
| Other businesses | General preset (Preview) |

## 2. Product features

- **Business location analysis:** choose a business type and area (all of Phnom Penh or selected khans and sangkats); the app scores a grid of candidate squares and keeps the best sites. You can also evaluate a location you already have in mind.
- **Interactive suitability map:** ranked sites, score colours, search radius circles, district and place search, full-screen view and an optional street layer.
- **Five-factor scoring breakdown:** population, target customers, competition, accessibility and commercial facilities for every site.
- **Location comparison:** up to five sites side by side.
- **What-if analysis:** move the weight sliders and watch the ranking change. This is a preview and does not alter the saved analysis.
- **AI-powered recommendations:** an advisor answers questions using only the numbers stored with your analysis. It is rule-based by default; a language model is optional.
- **Reports and exports:** versioned reports with PDF and CSV download and share links.
- **Also included:** favorites, notifications, an area explorer, a data references page, English and Khmer interface, and light and dark themes.

## 3. How it works

### User workflow

```mermaid
flowchart LR
  A[Choose business type] --> B[Choose area and priorities]
  B --> C[Generate analysis]
  C --> D[Review ranked sites on the map]
  D --> E[Compare and ask the advisor]
  E --> F[Export a report]
```

### Analysis methodology

1. A grid of 250 m squares is laid over the chosen area.
2. Squares centred on water, or with no major road mapped within 300 m, are dropped.
3. Each remaining square gets the five factor grades within the chosen radius (50 m to 10 km, 1 km by default).
4. The grades are combined with the weights into one score.
5. The best sites that are at least 500 m apart are kept and analysed in full.

### Scoring model

The model is `where2open-5f-v1`, implemented in [`packages/scoring`](packages/scoring/src):

```
score = Σ (weight × factor grade) ÷ Σ weights of the factors that have data
```

Most grades place a value between the city's 10th and 98th percentile on a logarithmic scale. Population uses fixed limits at 500 m, 1 km and 2 km. Competition grades highest at a busy but not crowded level, because no competitors at all can mean no demand.

### Factor weights

| Factor | Default weight | What it measures |
|---|---|---|
| Population | 25% | Estimated residents inside the radius |
| Target customers | 25% | Places that bring customers, such as universities, schools and offices |
| Competition | 20% | Number of similar businesses nearby |
| Accessibility | 15% | Major road proximity and length, bus stops |
| Commercial facilities | 15% | Surrounding commercial activity |

- A missing factor is **dropped** and the other weights are re-normalized. It is never scored as 0, and the result names it.
- Priorities ticked in the new-analysis steps multiply a factor's weight by 1.5 before rescaling to 100.
- Confidence (high, medium, low) describes how complete the data is, not the chance of success.

The weights are our own starting assumptions and have not been validated against business outcomes. In a back-test on 2026-12-10 (1 km radius, competition left out to avoid circularity), 95.6% of 642 mapped cafés were in the top 30% of areas, against 30% for random. Population alone reached 91.5% and a simple count of commercial places 96.1%, so this shows the score finds where cafés are, not that the five-factor mix beats a simpler rule.

## 4. Data sources

| Data | Source | Licence | Retrieved or reference date |
|---|---|---|---|
| Places (about 9,350) and major roads | [OpenStreetMap](https://www.openstreetmap.org/copyright) | ODbL 1.0 | 2026-11-24 |
| Water areas | OpenStreetMap | ODbL 1.0 | 2026-12-11 |
| Small streets (map display only) | OpenStreetMap | ODbL 1.0 | 2026-12-23 |
| Population grid | [WorldPop](https://www.worldpop.org/) | CC BY 4.0 | 2020 estimate |
| Administrative boundaries: 14 khans | OpenStreetMap | ODbL 1.0 | 2026-11-24 |
| Administrative boundaries: 105 sangkats | [HDX, Cambodia COD-AB](https://data.humdata.org/dataset/cod-ab-khm) | CC BY-IGO | See the in-app References page |

Credits: © OpenStreetMap contributors. Population data from WorldPop (www.worldpop.org).

### Data processing and limitations

- Python loads the data into PostGIS offline. The app does not call Overpass or WorldPop while you use it. Details: [`data/pipeline/README.md`](data/pipeline/README.md).
- Three kinds of data are kept apart: **open data**, **user-entered** and **calculated**.
- OpenStreetMap is volunteer-mapped. Central districts are covered better than outer ones; a mapped place may have closed and a real one may be missing.
- WorldPop counts modelled residents in 2020, not current customers or passers-by.
- Being near a major road is not a measurement of traffic.

## 5. System architecture

### Architecture diagram

```mermaid
flowchart LR
  U[Browser] --> W["Web: Next.js (Vercel)"]
  W -- "/api proxy" --> A["API: NestJS (Render)"]
  A --> D[("PostgreSQL + PostGIS (Neon)")]
  S["packages/scoring"] -.-> W
  S -.-> A
  P["Python pipeline (offline)"] --> D
  O[OpenStreetMap, WorldPop, HDX] --> P
```

### Frontend, backend, database

- **Frontend:** Next.js app with Leaflet maps. It proxies `/api/*` to the API.
- **Backend:** NestJS API for accounts, analyses, comparisons, reports, plans and the advisor. A worker inside the API process runs queued analyses. The server is authoritative for saved results.
- **Database:** PostgreSQL 16 with PostGIS 3.4. Prisma manages tables and migrations; spatial queries are raw SQL with GiST indexes.

### Data pipeline

Offline Python scripts turn source downloads into bundles and load them into the database. Python only inserts rows; it never creates schema.

### Scoring engine

A pure TypeScript package with no I/O or framework imports, shared by the API (saved results) and the browser (what-if preview).

## 6. Technology stack

| Layer | Technology |
|---|---|
| Web | Next.js 16, React 19, TypeScript, Tailwind CSS 4, TanStack Query, Radix UI, next-intl |
| Maps | Leaflet with OpenStreetMap tiles |
| API | NestJS 12, Zod, PDFKit |
| Database | PostgreSQL 16, PostGIS 3.4, Prisma 7 |
| Data pipeline | Python |
| Testing | Jest, Vitest, pytest, Playwright, axe |
| Tooling and hosting | pnpm workspaces, ESLint, Prettier, Docker, GitHub Actions, Vercel, Render, Neon |

## 7. Screenshots and demo

**Live demo:** https://where2open.vercel.app/

To try it without registering, open **Sign in**, then **Sign in with a demo account** and pick a free one. Demo accounts are shared and their data is erased for each new visitor, so do not enter anything private. New sign-ups are currently closed. Free hosting can make the first request slow.

| Dashboard | Comparison |
|---|---|
| ![Dashboard listing saved analyses](apps/web/public/images/product/hero-site-analysis.webp) | ![Three sites compared side by side](apps/web/public/images/product/compare.webp) |

| Advisor and what-if sliders | Report |
|---|---|
| ![Ranked sites with weight sliders and advisor](apps/web/public/images/product/advisor.webp) | ![Report with PDF and CSV download](apps/web/public/images/product/reports.webp) |

Screenshots show demo analyses.

## 8. Getting started

### Prerequisites

- Node.js 24.15 or newer
- pnpm (version pinned in `package.json`; `corepack enable` provides it)
- Docker, for PostgreSQL with PostGIS
- Python 3, for loading the data

The commands below are for a Linux shell. On Windows, run them in WSL.

### Installation

```bash
git clone https://github.com/sokuntheary-chheng/demo.git
cd demo
pnpm install
cp .env.example .env
```

### Environment variables

The defaults in `.env.example` work for local development. All options are documented there.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection (Docker publishes port 5433) |
| `API_PORT` | API port, default 4000 |
| `API_URL` | Address the web app proxies `/api/*` to |
| `CORS_ORIGINS` | Allowed browser origins |
| `AI_PROVIDER` | `rules` (default) or `llm`, which also needs `LLM_BASE_URL` and `LLM_MODEL` |
| `EMAIL_DELIVERY` | Set to `disabled` to close sign-up and email flows |
| `DEMO_MODE`, `DEMO_EMAIL_DOMAIN` | Enable the shared demo accounts |

Never commit `.env`.

### Database setup

```bash
docker compose up -d db
pnpm --filter @where2open/scoring build && pnpm --filter @where2open/contracts build
pnpm --filter @where2open/api exec prisma migrate deploy
pnpm --filter @where2open/api db:seed

cd data/pipeline
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python load_bundles.py
.venv/bin/python load_water.py
.venv/bin/python load_sangkats.py
.venv/bin/python load_poi_sangkats.py
.venv/bin/python load_streets.py
cd ../..

pnpm --filter @where2open/api references:build
```

`load_water.py` may download from Overpass. `references:build` precomputes the city percentiles and takes several minutes.

### Running locally

```bash
pnpm dev
```

The web app is at http://localhost:3000 and the API at http://localhost:4000. Locally, confirmation emails are not sent; read them at http://localhost:3000/dev-inbox.

## 9. Project structure

```
apps/
  web/            Next.js app (UI, maps, English and Khmer messages, browser tests)
  api/            NestJS API, Prisma schema and migrations, command-line tools
packages/
  scoring/        Pure TypeScript scoring engine
  contracts/      Request and response types shared by web and API
data/pipeline/    Python loaders, refresh scripts and data bundles
scripts/          End-to-end runner and data checks
legacy/           Earlier FastAPI and Vite code, reference only
```

## 10. API documentation

Local base URL: `http://localhost:4000`. On the live site the same routes are under `https://where2open.vercel.app/api`. There is no OpenAPI page; request and response types are in [`packages/contracts`](packages/contracts).

Signed-in routes use a session cookie.

| Method and path | Purpose | Access |
|---|---|---|
| `GET /health`, `GET /ready` | Service and database status | Public |
| `GET /business-types` | Business types and their weights | Public |
| `GET /datasets` | Sources, licences, dates and limitations | Public |
| `GET /layers/:name`, `GET /places/search` | Map layers and place search | Public |
| `GET /sangkats`, `GET /khan-summaries` | Area information | Public |
| `GET /coverage`, `GET /candidates/preview` | What an area covers | Public |
| `POST /analyses` | Score one location | Signed in |
| `GET /analyses/:id` | Read a stored analysis | Public |
| `POST /comparisons`, `POST /ai/explain` | Compare sites, explain a result | Signed in |
| `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/demo` | Accounts and sessions | Public |
| `/analysis-runs`, `/analysis-runs/:id/*` | Create, generate and read area analyses | Signed in |
| `/me/comparisons`, `/me/saved`, `/me/advisor` | Personal comparisons, favorites, advisor | Signed in |
| `/analysis-runs/:id/reports`, `/reports/:id` (`/pdf`, `/csv`) | Reports and exports | Signed in |
| `GET /shared/:token` | Read a shared report | Share link |
| `/admin/*` | Administration | Admin |

Example:

```bash
curl https://where2open.vercel.app/api/datasets
```

## 11. Testing and quality assurance

| Command | What it checks |
|---|---|
| `pnpm lint`, `pnpm typecheck` | Lint and types for the whole repository |
| `pnpm test` | Unit tests for scoring, contracts, API and web |
| `pnpm test:db:prepare`, then `pnpm test:db` | API integration tests on a local copy of the database (`where2open_test`) |
| `pnpm e2e:all` | Browser journeys, including accessibility (axe) and Content Security Policy checks |
| `.venv/bin/python -m pytest` (in `data/pipeline`) | Data transform tests |

GitHub Actions runs lint, type checks, unit tests and a subset of database tests on pull requests and on pushes to `main`. Scoring changes are test-first, with reference vectors in `packages/scoring/test/vectors/`.

## 12. Deployment

| Part | Host | Notes |
|---|---|---|
| Web | Vercel | Set `API_URL` to the API address |
| API | Render (Docker, [`apps/api/Dockerfile`](apps/api/Dockerfile)) | Set `DATABASE_URL`, `CORS_ORIGINS`, `TRUST_PROXY`; applies migrations on start |
| Database | Neon (PostgreSQL with PostGIS) | Use the direct, non-pooled URL for migrations and data loads |

A new database also needs the seed, the data loaders and the city references described in [Getting started](#8-getting-started). Loaders require an explicit flag for a remote database.

## 13. Limitations and future roadmap

### Limitations

- Phnom Penh only.
- Only the coffee shop preset is calibrated.
- Weights are assumptions, not validated against business outcomes.
- No rent, sales, transaction or foot-traffic data.
- Open data is a dated snapshot, not live.

### Roadmap

| Stage | Plan | Data |
|---|---|---|
| Pilot | Collect openings and closures to calibrate weights; test with about 20 businesses; review the Khmer text; accept user corrections | OpenStreetMap, WorldPop, Open Development Cambodia |
| Business layer | Paid plans and local payments; rent data through a listing partner, if one exists | Official boundaries and National Institute of Statistics data |
| Expansion | Travel-time catchments instead of circles; Siem Reap, Battambang and Sihanoukville where coverage allows; views of underserved areas | OpenStreetMap road network, WorldPop |

## 14. Contributors

- [Chheng Sokuntheary](https://github.com/sokuntheary-chheng)
- HY Leanggech

## 15. License

No software licence has been chosen yet, so all rights are reserved by default. The open data keeps its own licences, listed under [Data sources](#4-data-sources).
