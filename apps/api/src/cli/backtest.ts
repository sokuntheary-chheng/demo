import { NestFactory } from '@nestjs/core';
import {
  DEFAULT_WEIGHTS,
  FACTOR_KEYS,
  MODEL_VERSION,
  scoreFactors,
  type CountEvidence,
  type FactorKey,
  type ScoringInput,
  combine,
} from '@where2open/scoring';
import { mkdirSync, writeFileSync } from 'node:fs';
import { AppModule } from '../app.module.js';
import { CityReferenceService } from '../analysis/city-reference.service.js';
import { backtestSvg } from '../backtest/chart.js';
import { perKhan, randomBaseline, topShare, type Cell } from '../backtest/stats.js';
import { BusinessTypesService } from '../catalog/business-types.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET, type Point } from '../spatial/datasets.js';
import { PoiRepository } from '../spatial/poi.repository.js';
import { PopulationRepository } from '../spatial/population.repository.js';
import { RoadRepository } from '../spatial/road.repository.js';

/**
 * Back-test (ADR-0009, D-21): do existing OSM cafés sit where the score is high?
 * Grid of CELL_M cells over the khans, scored at RADIUS_M with the coffee-shop preset and the competition factor left
 * out; facilities is recomputed without cafés. Run: BACKTEST_DATE=2026-12-10 pnpm --filter @where2open/api backtest
 */
const CELL_M = 250;
const RADIUS_M = 1000;
const TOP = 0.3;
const RUNS = 10000;
const SEED = 20261210;
const CHUNK = 400;
const FRACTIONS = [0.05, 0.1, 0.2, 0.3, 0.5];

interface GridRow {
  i: number;
  j: number;
  lng: number;
  lat: number;
  khan: string | null;
  cafes: number;
}

async function chunked<T>(points: Point[], fn: (part: Point[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let s = 0; s < points.length; s += CHUNK) out.push(...(await fn(points.slice(s, s + CHUNK))));
  return out;
}

const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;

async function main() {
  process.env.WARMUP = 'false';
  const date = process.env.BACKTEST_DATE ?? new Date().toISOString().slice(0, 10);
  const root = new URL('../../../../', import.meta.url);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const started = Date.now();
  const log = (m: string) => console.log(`[${Math.round((Date.now() - started) / 1000)}s] ${m}`);
  try {
    const prisma = app.get(PrismaService);
    const datasets = await app.get(DatasetRepository).current();
    const places = datasets.get(DATASET.places)!;
    const khans = datasets.get(DATASET.khans)!;
    const pop = datasets.get(DATASET.population)!;
    const roads = datasets.get(DATASET.roads)!;
    const type = await app.get(BusinessTypesService).resolve('specialty-cafe');
    const refs = app.get(CityReferenceService);
    const pois = app.get(PoiRepository);
    const population = app.get(PopulationRepository);
    const roadRepo = app.get(RoadRepository);

    const taxonomy = places.metadata.taxonomy as { subs: Array<{ id: string; cat: string }> };
    const COMMERCIAL = ['food', 'retail', 'personal_care', 'professional', 'health', 'hospitality'];
    const facilitiesNoCafe = taxonomy.subs.filter((s) => COMMERCIAL.includes(s.cat) && s.id !== 'cafe').map((s) => s.id);

    // 1. grid of cells whose centre lies inside a khan, with the khan and the number of cafés in each cell
    const grid = await prisma.$queryRaw<GridRow[]>`
      WITH u AS (
        SELECT ST_Transform(ST_Union(boundary), 32648) AS g FROM geographic_areas
         WHERE source_dataset_version_id = ${khans.id}::uuid AND area_type = 'district'
      ), sq AS (
        SELECT (ST_SquareGrid(${CELL_M}::float8, u.g)).*, u.g AS ug FROM u
      ), cells AS (
        SELECT i, j, geom, ST_Centroid(geom) AS c FROM sq WHERE ST_Covers(ug, ST_Centroid(geom))
      ), cafes AS MATERIALIZED (
        SELECT ST_Transform(location::geometry, 32648) AS g FROM points_of_interest
         WHERE dataset_version_id = ${places.id}::uuid AND is_active AND subcategory = 'cafe'
      )
      SELECT c.i::int AS i, c.j::int AS j,
             ST_X(ST_Transform(c.c, 4326))::float8 AS lng, ST_Y(ST_Transform(c.c, 4326))::float8 AS lat,
             (SELECT a.name FROM geographic_areas a
               WHERE a.source_dataset_version_id = ${khans.id}::uuid AND a.area_type = 'district'
                 AND ST_Covers(a.boundary, ST_Transform(c.c, 4326)) LIMIT 1) AS khan,
             (SELECT count(*)::int FROM cafes f WHERE ST_Covers(c.geom, f.g)) AS cafes
        FROM cells c ORDER BY i, j`;
    const totals = await prisma.$queryRaw<Array<{ total: number }>>`
      SELECT count(*)::int AS total FROM points_of_interest WHERE dataset_version_id = ${places.id}::uuid AND is_active AND subcategory = 'cafe'`;
    const cafesTotal = totals[0].total;
    const cafesInGrid = grid.reduce((a, g) => a + g.cafes, 0);
    log(`grid: ${grid.length} cells, ${cafesInGrid} of ${cafesTotal} cafés fall in them`);

    // 2. evidence for every cell centre (batched), without the competition factor
    const pts: Point[] = grid.map((g) => ({ lng: g.lng, lat: g.lat }));
    const [popRef, popResidents, targetCounts, facilityCounts, busCounts, roadLengths, roadNearest] = await Promise.all([
      refs.residents(pop.id, RADIUS_M),
      chunked(pts, (p) => population.residentsAround(pop.id, p, RADIUS_M)),
      chunked(pts, (p) => pois.countsAround(places.id, p, RADIUS_M, type.driverCategories)),
      chunked(pts, (p) => pois.countsAround(places.id, p, RADIUS_M, facilitiesNoCafe)),
      chunked(pts, (p) => pois.countsAround(places.id, p, RADIUS_M, ['bus_stop'])),
      chunked(pts, (p) => roadRepo.lengthsAround(roads.id, p, RADIUS_M)),
      chunked(pts, (p) => roadRepo.nearestAround(roads.id, p, 500)),
    ]);
    log('evidence collected');
    const [targetRef, facilityRef, busRef, lengthRef, driversTotal] = await Promise.all([
      refs.placeCounts(places.id, pop.id, type.driverCategories, RADIUS_M),
      refs.placeCounts(places.id, pop.id, facilitiesNoCafe, RADIUS_M),
      refs.placeCounts(places.id, pop.id, ['bus_stop'], RADIUS_M),
      refs.roadLength(roads.id, pop.id, RADIUS_M),
      pois.countCitywide(places.id, type.driverCategories),
    ]);

    // 3. score each cell: four factors, weights re-normalized (competition is left out on purpose)
    const noCompetition: CountEvidence = { configured: false, count: null, citywideTotal: null, reference: null };
    const rows = grid.map((g, k) => {
      const input: ScoringInput = {
        radius: RADIUS_M,
        typeTuned: true,
        population: popResidents[k],
        populationReference: popRef,
        target: { configured: true, count: targetCounts[k], citywideTotal: driversTotal, reference: targetRef },
        competition: noCompetition,
        accessibility: {
          road: roadNearest[k] ? { distanceM: roadNearest[k]!.distanceM, classIndex: roadNearest[k]!.classIndex } : { distanceM: null, classIndex: null },
          roadLengthM: roadLengths[k],
          roadLengthReference: lengthRef,
          busCount: busCounts[k],
          busReference: busRef,
        },
        facilities: { configured: true, count: facilityCounts[k], citywideTotal: null, reference: facilityRef },
      };
      const f = scoreFactors(input);
      const values = Object.fromEntries(FACTOR_KEYS.map((key) => [key, f[key].value])) as Record<FactorKey, number | null>;
      const total = combine(values, DEFAULT_WEIGHTS);
      return { g, values, score: total.score, residents: popResidents[k] };
    });
    const scored = rows.filter((r) => r.score !== null);
    const dropped = rows.length - scored.length;

    const toCells = (list: typeof scored, pick: (r: (typeof scored)[number]) => number): Cell[] =>
      list.map((r) => ({ id: `${r.g.i}:${r.g.j}`, khan: r.g.khan, score: pick(r), cafes: r.g.cafes }));

    // 4. results
    const minResidents = popRef!.p10;
    const inhabited = scored.filter((r) => r.residents >= minResidents);
    const analyse = (list: typeof scored) => {
      const cells = toCells(list, (r) => r.score as number);
      const obs = topShare(cells, TOP);
      const base = randomBaseline(cells, TOP, RUNS, SEED, obs.share);
      return { cells, obs, base };
    };
    const primary = analyse(scored);
    const inhab = analyse(inhabited);

    const ablation = [
      { name: 'Full score (population, target customers, accessibility, facilities without cafés)', cells: primary.cells },
      ...(['population', 'target', 'accessibility', 'facilities'] as FactorKey[]).map((k) => ({
        name: `${k} alone`,
        cells: toCells(scored.filter((r) => r.values[k] !== null), (r) => r.values[k] as number),
      })),
    ].map((a) => {
      const obs = topShare(a.cells, TOP);
      return { name: a.name, share: obs.share, cafes: obs.cafes, cells: obs.cells, lift: obs.share / TOP, curve: FRACTIONS.map((f) => ({ top: f, share: topShare(a.cells, f).share })) };
    });

    // Core-only variant: only cells with more residents within the radius than the median cell. Chosen because it is
    // defined by the data, not by hand-picked khans, and it removes the easy contrast between built-up and empty land.
    const sortedResidents = scored.map((r) => r.residents).sort((a, b) => a - b);
    const medianResidents = sortedResidents[Math.floor(sortedResidents.length / 2)];
    const coreRows = scored.filter((r) => r.residents >= medianResidents);
    const ranked = (pick: (r: (typeof scored)[number]) => number, list = coreRows) => {
      const cells = toCells(list, pick);
      const obs = topShare(cells, TOP);
      return { share: obs.share, cafes: obs.cafes, cells: obs.cells, curve: FRACTIONS.map((f) => ({ top: f, share: topShare(cells, f).share })) };
    };
    const singleInCore = (k: FactorKey) => ranked((r) => r.values[k] as number, coreRows.filter((r) => r.values[k] !== null));
    const coreCells = toCells(coreRows, (r) => r.score as number);
    const coreFull = topShare(coreCells, TOP);
    const core = {
      thresholdResidents: Math.round(medianResidents),
      cells: coreFull.cells,
      cafes: coreFull.cafes,
      baseline: randomBaseline(coreCells, TOP, RUNS, SEED, coreFull.share),
      full: ranked((r) => r.score as number),
      population: singleInCore('population'),
      target: singleInCore('target'),
      accessibility: singleInCore('accessibility'),
      facilities: singleInCore('facilities'),
    };
    log(`core (>= ${core.thresholdResidents} residents): full ${pct(core.full.share)}, population ${pct(core.population.share)}, facilities ${pct(core.facilities.share)}, random ${pct(core.baseline.mean)} (${pct(core.baseline.p025)}-${pct(core.baseline.p975)})`);

    const khanRows = perKhan(primary.cells, TOP);
    const singles = ablation.slice(1).sort((a, b) => b.share - a.share);
    const bestSingle = { name: singles[0].name.replace(' alone', ''), share: singles[0].share };
    log(`primary ${pct(primary.obs.share)} (random ${pct(primary.base.mean)}, 95% ${pct(primary.base.p025)}-${pct(primary.base.p975)}); inhabited ${pct(inhab.obs.share)}`);

    const result = {
      date,
      modelVersion: MODEL_VERSION,
      method: { cellM: CELL_M, radiusM: RADIUS_M, topFraction: TOP, randomRuns: RUNS, seed: SEED, weights: DEFAULT_WEIGHTS, competitionExcluded: true, facilitiesWithoutCafes: true, inhabitedThresholdResidents: Math.round(minResidents) },
      datasets: Object.fromEntries([...datasets.values()].map((d) => [d.name, { version: d.versionLabel, retrievedAt: d.retrievedAt.toISOString().slice(0, 10) }])),
      counts: { cafesTotal, cafesInGrid, cells: grid.length, cellsScored: scored.length, cellsDropped: dropped, cellsInhabited: inhabited.length },
      primary: { ...primary.obs, baseline: primary.base, lift: primary.obs.share / TOP },
      inhabited: { ...inhab.obs, baseline: inhab.base, lift: inhab.obs.share / TOP },
      ablation,
      core,
      khans: khanRows,
    };

    const dir = new URL('project-notes/research/', root);
    mkdirSync(dir, { recursive: true });
    writeFileSync(new URL(`backtest-${date}.json`, dir), JSON.stringify(result, null, 2) + '\n');
    writeFileSync(
      new URL(`backtest-${date}.svg`, dir),
      backtestSvg({
        date,
        cellM: CELL_M,
        radiusM: RADIUS_M,
        topPercent: TOP * 100,
        primary: { label: 'All areas', share: primary.obs.share, cafes: primary.obs.cafes, cells: primary.obs.cells, baselineLow: primary.base.p025, baselineHigh: primary.base.p975 },
        inhabited: { label: 'Inhabited areas', share: inhab.obs.share, cafes: inhab.obs.cafes, cells: inhab.obs.cells, baselineLow: inhab.base.p025, baselineHigh: inhab.base.p975 },
        populationAlone: ablation.find((a) => a.name === 'population alone')!.share,
        bestSingle: bestSingle,
        khanCount: khanRows.length,
        core: {
          cells: core.cells,
          cafes: core.cafes,
          full: core.full.share,
          population: core.population.share,
          facilities: core.facilities.share,
          baselineLow: core.baseline.p025,
          baselineHigh: core.baseline.p975,
        },
        strict: {
          top: 0.1,
          score: ablation[0].curve.find((c) => c.top === 0.1)!.share,
          populationAlone: ablation.find((a) => a.name === 'population alone')!.curve.find((c) => c.top === 0.1)!.share,
        },
        khans: khanRows.filter((r) => r.share !== null && r.cafes >= 10).slice(0, 10).map((r) => ({ khan: r.khan, cafes: r.cafes, share: r.share as number })),
      }),
    );
    console.log(`wrote project-notes/research/backtest-${date}.json and .svg`);
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
