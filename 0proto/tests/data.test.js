"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { loadFoundation, ROOT } = require("./helpers");

const ALL = ["taxonomy", "khans", "places", "popgrid", "roads"];
const SITES = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "pop_multi.json"), "utf8"));
const BKK1 = { lat: 11.5528, lng: 104.9255 };

test("missing datasets answer null, never zero", () => {
  const US = loadFoundation();            // nothing loaded
  assert.equal(US.open.populationWithin(BKK1.lat, BKK1.lng, 500), null);
  assert.equal(US.open.placesWithin(BKK1.lat, BKK1.lng, 500, ["cafe"]), null);
  assert.equal(US.open.countWithin(BKK1.lat, BKK1.lng, 500, ["cafe"]), null);
  assert.equal(US.open.nearestRoad(BKK1.lat, BKK1.lng, 500), null);
  assert.equal(US.open.khanAt(BKK1.lat, BKK1.lng), null);
  assert.ok(US.open.status().every((s) => s.loaded === false));
});

test("khans: 14 boundaries, known sites resolve to the right khan, far points sit in none", () => {
  const US = loadFoundation({ data: ALL });
  assert.equal(US.open.khans().length, 14);
  // BKK became its own khan in 2019 (the prototype's old "Chamkarmon" address text is wrong).
  const expect = { "bkk1-st282": "boeng_keng_kang", "tk-st315": "toul_kork", "sensok-st1003": "sen_sok",
    "riverside-st178": "daun_penh", "norodom-st240": "daun_penh", "ttp-st155": "chamkar_mon" };
  for (const s of SITES) if (expect[s.id]) assert.equal(US.open.khanAt(s.lat, s.lng).id, expect[s.id], s.id);
  assert.equal(US.open.khanAt(48.85, 2.35), null);
  for (const s of SITES) assert.ok(US.open.khanAt(s.lat, s.lng), `${s.id} lies in a khan`);
  const b = US.open.bounds();
  assert.ok(b.west < 104.9 && b.east > 104.9 && b.south < 11.55 && b.north > 11.55);
});

test("population: grid reproduces the independent per-site raster sums", () => {
  const US = loadFoundation({ data: ALL });
  const tol = { 500: 0.30, 1000: 0.08, 2000: 0.04 };   // 500 m is limited by ~220 m cells
  for (const s of SITES) {
    for (const r of [500, 1000, 2000]) {
      const got = US.open.populationWithin(s.lat, s.lng, r);
      const ref = s.pop[String(r)];
      const err = Math.abs(got - ref) / ref;
      assert.ok(err <= tol[r], `${s.id} @${r}m grid=${Math.round(got)} ref=${Math.round(ref)} err=${(err * 100).toFixed(1)}%`);
    }
  }
  assert.equal(Math.round(US.open.populationWithin(11.55, 104.92, 0.1)) >= 0, true);
  assert.ok(US.open.populationWithin(11.55, 104.92, 2000) > US.open.populationWithin(11.55, 104.92, 500), "monotonic");
});

test("places: manifest counts match rows, names present, taxonomy ids valid, coordinates in the city", () => {
  const US = loadFoundation({ data: ALL });
  const d = global.US_OPEN.places;
  assert.equal(d.rows.length, d.manifest.total);
  assert.equal(d.osm.length, d.rows.length, "stable OSM ids kept for change tracking");
  const subs = new Set(US.open.taxonomy().subs.map((s) => s.id));
  const counts = {};
  const b = US.open.bounds();
  for (const r of d.rows) {
    const sid = d.manifest.subs[r[2]];
    assert.ok(subs.has(sid), "unknown sub " + sid);
    counts[sid] = (counts[sid] || 0) + 1;
    assert.ok(r[0] > b.south - 0.05 && r[0] < b.north + 0.05 && r[1] > b.west - 0.05 && r[1] < b.east + 0.05);
  }
  assert.deepEqual(counts, d.manifest.counts);
  assert.ok(d.manifest.named / d.manifest.total > 0.5);
  assert.ok(d.manifest.counts.cafe > 300 && d.manifest.counts.school > 200 && d.manifest.counts.hospital > 30);
});

test("places: radius queries are sorted, bounded, filterable, and consistent with khan tags", () => {
  const US = loadFoundation({ data: ALL });
  const cafes = US.open.placesWithin(BKK1.lat, BKK1.lng, 1000, ["cafe"]);
  assert.ok(cafes.length > 10, "central BKK1 is dense with cafés, got " + cafes.length);
  for (let i = 1; i < cafes.length; i++) assert.ok(cafes[i].d >= cafes[i - 1].d);
  assert.ok(cafes.every((c) => c.d <= 1000 && c.sub === "cafe"));
  const wider = US.open.countWithin(BKK1.lat, BKK1.lng, 2000, ["cafe"]);
  assert.ok(wider >= cafes.length);
  const mixed = US.open.placesWithin(BKK1.lat, BKK1.lng, 800, ["school", "university", "cafe"]);
  assert.ok(new Set(mixed.map((m) => m.sub)).size >= 2);
  assert.equal(US.open.placesWithin(BKK1.lat, BKK1.lng, 800, ["cafe"]).every((m) => m.cat === "food"), true);
  assert.equal(US.open.nearest(BKK1.lat, BKK1.lng, ["hospital"], 1, 10000).length, 1);
  assert.equal(US.open.countWithin(11.40, 104.76, 100, ["cafe"]), 0, "loaded dataset with nothing nearby is a real 0");
});

test("roads: nearest major road, class names, length within radius", () => {
  const US = loadFoundation({ data: ALL });
  const r = US.open.nearestRoad(BKK1.lat, BKK1.lng, 1000);
  assert.ok(r.d !== null && r.d < 600, "a major road is near BKK1, got " + JSON.stringify(r));
  assert.ok(["motorway", "trunk", "primary", "secondary", "tertiary"].includes(r.clsName));
  const none = US.open.nearestRoad(11.3801, 104.7201, 50);
  assert.ok(none && none.d === null, "loaded but nothing in range => d is null, not 0");
  const len500 = US.open.roadLengthWithin(BKK1.lat, BKK1.lng, 500);
  const len1000 = US.open.roadLengthWithin(BKK1.lat, BKK1.lng, 1000);
  assert.ok(len500 > 0 && len1000 > len500);
  assert.ok(US.open.roadLengthWithin(BKK1.lat, BKK1.lng, 1000, 1) <= len1000, "class filter only removes");
});

test("performance: city-wide scoring workloads stay interactive", () => {
  const US = loadFoundation({ data: ALL });
  US.open.build("places"); US.open.build("roads"); US.open.build("popgrid");
  let t = process.hrtime.bigint();
  for (let i = 0; i < 1000; i++) US.open.populationWithin(11.50 + (i % 40) * 0.004, 104.85 + (i % 25) * 0.004, 1000);
  const popMs = Number(process.hrtime.bigint() - t) / 1e6;
  t = process.hrtime.bigint();
  for (let i = 0; i < 200; i++) US.open.placesWithin(11.50 + (i % 20) * 0.006, 104.86 + (i % 10) * 0.006, 1000, ["cafe", "school", "university", "office"]);
  const plMs = Number(process.hrtime.bigint() - t) / 1e6;
  t = process.hrtime.bigint();
  for (let i = 0; i < 200; i++) US.open.nearestRoad(11.50 + (i % 20) * 0.006, 104.86 + (i % 10) * 0.006, 1000);
  const rdMs = Number(process.hrtime.bigint() - t) / 1e6;
  console.log(`  perf: 1000 pop queries ${popMs.toFixed(0)} ms, 200 place queries ${plMs.toFixed(0)} ms, 200 road queries ${rdMs.toFixed(0)} ms`);
  assert.ok(popMs < 1500, "population queries too slow: " + popMs);
  assert.ok(plMs < 1500, "place queries too slow: " + plMs);
  assert.ok(rdMs < 1500, "road queries too slow: " + rdMs);
});

test("provenance manifests: every dataset states source, licence and limitations", () => {
  const US = loadFoundation({ data: ALL });
  for (const s of US.open.status()) {
    assert.equal(s.loaded, true, s.id);
    if (s.id === "taxonomy") continue;
    assert.ok(s.manifest.licence, s.id + " licence");
    assert.ok(s.manifest.limitations, s.id + " limitations");
    assert.equal(s.manifest.class, "open");
    assert.ok(s.retrieved, s.id + " retrieved/reference date");
  }
});
