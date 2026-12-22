"use strict";
// Regenerates test/vectors/0proto-analyses.json from the 0proto prototype.
// The 0proto folder was removed from the repo (D-69). To run this, first extract it from git history:
//   git archive 85654a7 0proto | tar -x
// Then run from the repo root: node packages/scoring/tools/extract-vectors.cjs
// The vectors it wrote are committed, so the scoring tests do not need it.
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..", "..");
const PROTO = path.join(REPO, "0proto");
const { loadFoundation } = require(path.join(PROTO, "tests", "helpers.js"));

const US = loadFoundation({ data: ["taxonomy", "khans", "places", "popgrid", "roads"] });
const SITES = JSON.parse(fs.readFileSync(path.join(PROTO, "data", "pop_multi.json"), "utf8"));
const RADII = [500, 1000, 2000];
const COMMERCIAL_CATS = ["food", "retail", "personal_care", "professional", "health", "hospitality"];

const TYPES = [
  US.types.get("specialty_cafe"),
  US.types.get("coworking"),
  { id: "custom_no_drivers", competitorSubs: ["cafe"], driverSubs: [], tuned: false },
  { id: "custom_with_drivers", competitorSubs: ["cafe"], driverSubs: ["university", "school"], tuned: false },
];

const refCache = new Map();
function reference(key, fn) {
  if (refCache.has(key)) return refCache.get(key);
  const pts = US.open.samplePoints(400, 5);
  const vals = pts.map((p) => fn(p[0], p[1])).filter((v) => v !== null).sort((a, b) => a - b);
  const q = (f) => vals[Math.min(vals.length - 1, Math.floor(f * (vals.length - 1)))];
  const ref = vals.length ? { p10: q(0.1), p50: q(0.5), p75: q(0.75), p90: q(0.9), p98: q(0.98), n: vals.length } : null;
  refCache.set(key, ref);
  return ref;
}

const manifest = globalThis.US_OPEN.places.manifest;
const citywide = (subs) => subs.reduce((a, s) => a + (manifest.counts[s] || 0), 0);
const commercialSubs = US.open.taxonomy().subs.filter((s) => COMMERCIAL_CATS.includes(s.cat)).map((s) => s.id);

function countEvidence(key, subs, lat, lng, r) {
  return {
    configured: subs.length > 0,
    count: US.open.countWithin(lat, lng, r, subs),
    citywideTotal: subs.length ? citywide(subs) : null,
    reference: subs.length ? reference(`${key}|${subs.join(",")}|${r}`, (a, b) => US.open.countWithin(a, b, r, subs)) : null,
  };
}

function buildInput(type, lat, lng, r) {
  const road = US.open.nearestRoad(lat, lng, 500);
  return {
    radius: r,
    typeTuned: Boolean(type.tuned),
    population: US.open.populationWithin(lat, lng, r),
    target: countEvidence("target", type.driverSubs || [], lat, lng, r),
    competition: countEvidence("competition", type.competitorSubs || [], lat, lng, r),
    accessibility: {
      road: road === null ? null : { distanceM: road.d, classIndex: road.cls },
      roadLengthM: US.open.roadLengthWithin(lat, lng, r),
      roadLengthReference: reference(`road|${r}`, (a, b) => US.open.roadLengthWithin(a, b, r)),
      busCount: US.open.countWithin(lat, lng, r, ["bus_stop"]),
      busReference: reference(`bus|${r}`, (a, b) => US.open.countWithin(a, b, r, ["bus_stop"])),
    },
    facilities: countEvidence("facilities", commercialSubs, lat, lng, r),
  };
}

const cases = [];
for (const site of SITES) {
  for (const r of RADII) {
    for (const type of TYPES) {
      const a = US.scoring.analyze({ lat: site.lat, lng: site.lng, radius: r, type });
      if (!a.ok) throw new Error(`${site.id} ${r} ${type.id}: ${a.error}`);
      cases.push({
        name: `${site.id} r=${r} ${type.id}`,
        input: buildInput(type, site.lat, site.lng, r),
        expected: {
          score: a.score,
          confidence: a.confidence,
          missingFactors: a.factors.filter((f) => f.status === "missing").map((f) => f.key),
          factors: Object.fromEntries(a.factors.map((f) => [f.key, { status: f.status, value: f.value, effectiveWeight: f.effWeight }])),
        },
      });
    }
  }
}

const out = path.join(__dirname, "..", "test", "vectors", "0proto-analyses.json");
fs.writeFileSync(out, JSON.stringify({ source: "0proto js/core/scoring.js (urbanscope-5f-v1)", generatedAt: new Date().toISOString().slice(0, 10), cases }, null, 1) + "\n");
console.log(`wrote ${cases.length} cases to ${path.relative(REPO, out)}`);
