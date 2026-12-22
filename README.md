# Where2Open

Where2Open is an AI-assisted tool that helps SME owners in Phnom Penh compare candidate sites for a business, starting with coffee shops. It scores each site from open data (OpenStreetMap, WorldPop) and explains the result without inventing numbers.

Built for the Open Data x AI Venture Hackathon 1.0. Demo Day: 2026-12-26.

The score is a location-suitability score, not a prediction of profit or foot traffic. Population is a modelled estimate, and OSM coverage in Cambodia is incomplete.

## Status

| Part | State |
|---|---|
| `0proto/` | Removed on 2026-12-22 (D-69). The last version is in git history at commit `85654a7`. Its test vectors and data bundles now live in `packages/scoring/test/vectors/` and `data/pipeline/`. |
| `apps/web`, `apps/api` | Being replaced by a Next.js and NestJS monorepo. The old FastAPI and Vite code moves to `legacy/`. |
| `packages/scoring` | Planned: shared TypeScript scoring engine. |

Current progress is in `project-notes/04_STATE.md`.

## Stack (decided)

Next.js and NestJS (TypeScript), Prisma plus raw PostGIS SQL, PostgreSQL 16 with PostGIS 3.4, Python only for WorldPop raster processing and offline data ingestion, pnpm workspaces. Reasons are in `project-notes/adr/`.

## For contributors and coding agents

Read `AGENTS.md` first, then `project-notes/`. Decisions are in `project-notes/02_DECISIONS.md` and the task queue is in `project-notes/06_NEXT_TASKS.md`.

## Data

OpenStreetMap data is (c) OpenStreetMap contributors, ODbL. Population estimates come from WorldPop. Every analysis result carries its sources, licences and retrieval dates.
