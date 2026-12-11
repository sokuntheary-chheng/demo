"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { loadFoundation, ROOT } = require("./helpers");

const ALL = ["taxonomy", "khans", "places", "popgrid", "roads"];
const SITES = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "pop_multi.json"), "utf8"));
const at = (id) => SITES.find((s) => s.id === id);

function setup() {
  const US = loadFoundation({ data: ALL });
  US.storage.set("userEmail", "t@x.com");
  return US;
}
const cafe = (US) => US.types.get("specialty_cafe");

test("scoring: refuses to guess when data, business or location is missing", () => {
  const empty = loadFoundation();   // nothing loaded
  assert.match(empty.scoring.analyze({ lat: 11.55, lng: 104.92, type: empty.types.get("specialty_cafe") }).error, /loading/i);
  const US = setup();
  assert.match(US.scoring.analyze({ lat: 11.55, lng: 104.92 }).error, /business/i);
  assert.match(US.scoring.analyze({ lat: 48.85, lng: 2.35, type: cafe(US) }).error, /outside/i);
  assert.match(US.scoring.analyze({ lat: null, lng: 104.9, type: cafe(US) }).error, /latitude/i);
});

test("scoring: a real point gets five real factors, frozen weights, renormalised sum = 1, a khan and checks", () => {
  const US = setup();
  const s = at("bkk1-st282");
  const a = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 1000, type: cafe(US) });
  assert.equal(a.ok, true);
  assert.equal(a.modelVersion, "where2open-5f-v1");
  assert.deepEqual(a.factors.map((f) => f.key), ["population", "target", "competition", "accessibility", "facilities"]);
  assert.deepEqual(a.factors.map((f) => f.weight), [0.25, 0.25, 0.20, 0.15, 0.15]);
  assert.ok(a.factors.every((f) => f.status === "real" && f.value >= 0 && f.value <= 100 && f.evidence.length > 10));
  assert.ok(Math.abs(a.factors.reduce((x, f) => x + f.effWeight, 0) - 1) < 1e-9);
  const manual = a.factors.reduce((x, f) => x + f.weight * f.value, 0);
  assert.ok(Math.abs(a.score - manual) <= 1, `score ${a.score} matches S = sum(w*v) ${manual.toFixed(1)}`);
  assert.equal(a.khan.id, "boeng_keng_kang");
  assert.equal(a.cls, "calculated");
  assert.equal(a.scoreKind, "suitability");
  assert.ok(a.datasets.places.licence && a.datasets.popgrid.retrieved, "dataset provenance is recorded");
  assert.ok(a.context.competitorCount > 20 && a.context.competitors[0].d <= a.context.competitors[1].d, "nearby competitors listed nearest first");
});

test("scoring: the city's centre outscores its periphery and an empty edge (sanity vs the old validated bundle)", () => {
  const US = setup();
  const sc = (id) => US.scoring.analyze({ lat: at(id).lat, lng: at(id).lng, radius: 1000, type: cafe(US) });
  const bkk = sc("bkk1-st282"), ttp = sc("ttp-st155"), senSok = sc("sensok-st1003"), kohPich = sc("kohpich-elysee");
  assert.ok(bkk.score > senSok.score + 15, `BKK1 ${bkk.score} >> Sen Sok ${senSok.score}`);
  assert.ok(ttp.score > senSok.score + 15, `TTP ${ttp.score} >> Sen Sok ${senSok.score}`);
  assert.ok(bkk.factors[0].value > kohPich.factors[0].value, "population: BKK1 > Koh Pich");
  // population factor reproduces the validated bundle's ordering at this radius
  const bundle = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "factor_bundle.json"), "utf8"));
  for (const id of ["bkk1-st282", "ttp-st155", "tk-st315", "sensok-st1003"]) {
    const old = bundle.sites.find((s) => s.id === id)["1000"].p_score;
    const now = sc(id).factors[0].value;
    assert.ok(Math.abs(old - now) <= 12, `${id}: population factor ${now} vs validated ${old}`);
  }
});

test("scoring: radius changes the evidence, unknown radius falls back safely", () => {
  const US = setup();
  const s = at("bkk1-st282");
  const a5 = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 500, type: cafe(US) });
  const a2 = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 2000, type: cafe(US) });
  assert.ok(a2.factors[0].raw > a5.factors[0].raw * 4, "more residents within 2 km than 500 m");
  assert.equal(US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 777, type: cafe(US) }).radius, 1000);
});

test("scoring: thinly mapped competition is MISSING (never zero), weights renormalise, confidence drops", () => {
  const US = setup();
  const s = at("bkk1-st282");
  const a = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 1000, type: US.types.get("coworking") });   // 5 co-working spaces mapped
  const comp = a.factors.find((f) => f.key === "competition");
  assert.equal(comp.status, "missing");
  assert.equal(comp.value, null);
  assert.equal(comp.effWeight, 0);
  assert.match(comp.evidence, /too thin/i);
  assert.ok(Math.abs(a.factors.reduce((x, f) => x + f.effWeight, 0) - 1) < 1e-9, "remaining weights sum to 1");
  assert.ok(a.missingFactors.includes("Competition"));
  assert.notEqual(a.confidence, "high");
  assert.ok(a.concerns.some((c) => /Competition: no data/.test(c)), "missing data shows as a concern, not as a zero");
});

test("scoring: a custom type with no customer magnets drops Target; a custom type is never 'high' confidence", () => {
  const US = setup();
  const t = US.types.createCustom({ label: "Board-game café", parentCat: "food", competitorSubs: ["cafe"], driverSubs: [] }).type;
  const s = at("ttp-st155");
  const a = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 1000, type: t });
  assert.equal(a.factors.find((f) => f.key === "target").status, "missing");
  assert.notEqual(a.confidence, "high");
  const withDrivers = US.types.createCustom({ label: "Study café", parentCat: "food", competitorSubs: ["cafe"], driverSubs: ["university", "school"] }).type;
  const b = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 1000, type: withDrivers });
  assert.ok(b.factors.every((f) => f.status === "real"));
  assert.equal(b.confidence, "medium", "custom => generic model => at most medium");
});

test("scoring: budget never changes the score (frozen model, budget is not a factor)", () => {
  const US = setup();
  const s = at("bkk1-st282");
  const mk = (budget) => US.business.create({ name: "B" + Math.random(), mode: "planned", typeId: "specialty_cafe", budget }).business;
  const a = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 1000, business: mk({ intent: "rent", mode: "cap", max: 500 }) });
  const b = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 1000, business: mk({ intent: "rent", mode: "cap", max: 9000 }) });
  assert.equal(a.score, b.score);
});

test("requirements: must/prefer checks use real data, and a failed must makes a site ineligible", () => {
  const US = setup();
  const s = at("bkk1-st282");   // boeng_keng_kang
  const biz = US.business.create({
    name: "Req", mode: "planned", typeId: "specialty_cafe", budget: { intent: "explore" },
    criteria: [
      { kind: "khan_include", strength: "must", params: { khans: ["toul_kork"] } },
      { kind: "near_poi", strength: "prefer", params: { sub: "cafe", maxM: 300 } },
      { kind: "away_from", strength: "prefer", params: { sub: "cafe", minM: 300 } },
    ],
  }).business;
  const a = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 1000, business: biz });
  const byKind = Object.fromEntries(a.checks.map((c) => [c.kind, c]));
  assert.equal(byKind.khan_include.pass, false);
  assert.match(byKind.khan_include.note, /Boeng Keng Kang/);
  assert.equal(byKind.near_poi.pass, true);
  assert.equal(byKind.away_from.pass, false);
  assert.equal(a.eligibility.eligible, false);
  assert.equal(a.eligibility.failedMust.length, 1);
  assert.equal(a.eligibility.preferMet, 1);
  const ok = US.business.create({ name: "Req2", mode: "planned", typeId: "specialty_cafe", budget: { intent: "explore" },
    criteria: [{ kind: "khan_include", strength: "must", params: { khans: ["boeng_keng_kang"] } }] }).business;
  assert.equal(US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 1000, business: ok }).eligibility.eligible, true);
});

test("scoring: stored analyses go stale when the model or data version changes", () => {
  const US = setup();
  const s = at("bkk1-st282");
  const a = US.scoring.analyze({ lat: s.lat, lng: s.lng, radius: 1000, type: cafe(US) });
  assert.equal(US.scoring.isStale(a), false);
  assert.equal(US.scoring.isStale(Object.assign({}, a, { modelVersion: "old" })), true);
  assert.equal(US.scoring.isStale(Object.assign({}, a, { modelVersion: "urbanscope-5f-v1" })), false, "analyses saved before the rename use the same maths");
  assert.equal(US.scoring.isStale(Object.assign({}, a, { datasets: { places: { retrieved: "2020-01-01" } } })), true);
  assert.equal(US.scoring.isStale(null), true);
});

test("scoring: city-wide performance stays interactive", () => {
  const US = setup();
  const t0 = Date.now();
  const pts = US.open.samplePoints(60, 5);
  for (const [lat, lng] of pts) US.scoring.analyze({ lat, lng, radius: 1000, type: cafe(US) });
  const ms = Date.now() - t0;
  console.log(`  perf: 60 full analyses (incl. one-off city reference) ${ms} ms`);
  assert.ok(ms < 4000);
});

test("search: finds khans and named places, ignores too-short queries", () => {
  const US = setup();
  assert.deepEqual(US.open.searchPlaces("a"), []);
  const k = US.open.searchPlaces("Toul Kork");
  assert.ok(k.length && k[0].kind === "khan");
  const p = US.open.searchPlaces("market", 5);
  assert.ok(p.length > 0 && p.length <= 5 && p.every((x) => Number.isFinite(x.lat)));
});
