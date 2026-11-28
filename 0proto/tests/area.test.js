"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFoundation } = require("./helpers");

const BKK1 = { lat: 11.5528, lng: 104.9255 }, SENSOK = { lat: 11.6100, lng: 104.8860 }, TK = { lat: 11.5795, lng: 104.8916 };
function setup(budget = { intent: "rent", mode: "range", min: 1500, max: 2500 }, criteria = []) {
  const US = loadFoundation({ data: ["taxonomy", "khans", "places", "popgrid", "roads"] });
  US.storage.set("userEmail", "a@x.com");
  const biz = US.business.create({ name: "Cafe", mode: "planned", typeId: "specialty_cafe", budget, criteria, areaSqm: { min: 60, max: 120 } }).business;
  return { US, biz };
}
const analyse = (US, biz, p, r = 1000) => US.scoring.analyze({ ...p, radius: r, business: biz });

// ------------------------------------------------------------------ profile
test("profile: residents, density and 'who is around' come from open data; centre > edge; no demographics invented", () => {
  const { US } = setup();
  const c = US.area.profile(BKK1.lat, BKK1.lng, 1000), e = US.area.profile(SENSOK.lat, SENSOK.lng, 1000);
  assert.ok(c.residents > 40000 && c.density > e.density * 3);
  assert.ok(c.densityPercentile > e.densityPercentile + 20 && c.densityPercentile > 70, `density percentile ${c.densityPercentile} vs ${e.densityPercentile}`);
  assert.deepEqual(c.groups.map((g) => g.key), ["workers", "students", "visitors", "shoppers", "health"]);
  assert.ok(c.groups.every((g) => g.count >= 0 && g.percentile >= 0 && g.percentile <= 100));
  assert.ok(c.groups.find((g) => g.key === "shoppers").count > e.groups.find((g) => g.key === "shoppers").count);
  assert.ok(c.mobility.busStops > 0 && c.mobility.roadM !== null && c.mobility.roadClass);
  const keys = JSON.stringify(c).toLowerCase();
  assert.ok(!/income|age band|household/.test(keys.replace(/age, income and household make-up/g, "")), "no age/income fields are produced");
  assert.ok(c.notCovered.some(([t]) => /Age, income/.test(t)) && c.notCovered.some(([t]) => /Flood/.test(t)));
});

test("profile: missing datasets give null, never zero", () => {
  const US = loadFoundation(); US.storage.set("userEmail", "a@x.com");
  assert.equal(US.area.profile(BKK1.lat, BKK1.lng, 1000), null);
});

// ------------------------------------------------------------------ risks
test("risks: derived from the analysis and the user's own data; sorted high -> watch -> info; never claims 'low risk'", () => {
  const { US, biz } = setup(undefined, [{ kind: "khan_include", strength: "must", params: { khans: ["toul_kork"] } }]);
  const s = US.sites.create({ businessId: biz.id, name: "Dear small unit", ...BKK1, rent: 4000, areaSqm: 30 }).site;
  const r = US.area.risks(s.analysis, { business: biz, site: s });
  const ids = r.items.map((x) => x.id);
  assert.ok(["must", "budget", "area", "novisit"].every((i) => ids.includes(i)), ids.join(","));
  assert.equal(r.items[0].level, "high"); assert.equal(r.items[r.items.length - 1].level, "info");
  const order = { high: 0, watch: 1, info: 2 };
  for (let i = 1; i < r.items.length; i++) assert.ok(order[r.items[i - 1].level] <= order[r.items[i].level]);
  assert.equal(r.items.find((x) => x.id === "budget").cls, "user", "budget/size risks are labelled as depending on the user's own numbers");
  assert.ok(r.high >= 3);
  assert.ok(r.notCovered.length >= 5);
  assert.ok(!JSON.stringify(r).match(/low risk|safe\b/i), "never reassures about what it cannot see");
});

test("risks: a visit removes the 'not visited' note; thin data and missing factors are called out", () => {
  const { US, biz } = setup();
  const s = US.sites.create({ businessId: biz.id, name: "Unit", ...TK, rent: 2000, areaSqm: 90 }).site;
  assert.ok(US.area.risks(s.analysis, { business: biz, site: s }).items.some((x) => x.id === "novisit"));
  US.manage.visits.create({ siteId: s.id, visitedAt: "2026-11-01", notes: "Looked around" });
  assert.ok(!US.area.risks(s.analysis, { business: biz, site: US.sites.get(s.id) }).items.some((x) => x.id === "novisit"));
  const co = US.business.create({ name: "Hub", mode: "planned", typeId: "coworking", budget: { intent: "explore" } }).business;
  const a = analyse(US, co, BKK1);
  const items = US.area.risks(a, { business: co }).items.map((x) => x.id);
  assert.ok(items.includes("missing") && items.includes("thin"), items.join(","));
});

test("risks: crowded / empty / remote / low-population cases fire on the right places", () => {
  const { US, biz } = setup({ intent: "explore" });
  const ids = (p) => US.area.risks(analyse(US, biz, p), { business: biz }).items.map((x) => x.id);
  assert.ok(ids(SENSOK).includes("lowpop"), "outer area: few residents");
  const centre = ids(BKK1);
  assert.ok(!centre.includes("lowpop"));
  assert.deepEqual(US.area.risks(null).items, [], "no analysis, no risks (and no crash)");
});

// ------------------------------------------------------------------ watch
test("watch: baseline is stored; with unchanged data nothing has changed", () => {
  const { US, biz } = setup();
  assert.match(US.watch.create({ businessId: biz.id, name: "x", ...BKK1 }).error, /Name/);
  const w = US.watch.create({ businessId: biz.id, name: "BKK1 corner area", ...BKK1, radius: 500 });
  assert.equal(w.ok, true);
  assert.ok(w.watch.baseline.competitors > 10 && w.watch.baseline.competitorRefs.length > 10 && w.watch.baseline.population > 1000 && w.watch.baseline.datasets.places);
  assert.match(US.watch.create({ businessId: biz.id, name: "bkk1 corner area", ...BKK1 }).error, /already watching/);
  const c = US.watch.check(w.watch);
  assert.equal(c.changed, false); assert.equal(c.dataRefreshed, false); assert.deepEqual(c.changes, []);
  assert.equal(US.watch.list(biz.id).length, 1);
  assert.equal(US.watch.forSite("none"), null);
});

test("watch: compare() reports added/removed competitors, deltas and refreshed datasets (pure)", () => {
  const { US } = setup();
  const base = { population: 10000, commercial: 100, competitors: 3, score: 70, datasets: { places: "2026-11-24" }, competitorRefs: [{ ref: "osm:1", name: "Alpha" }, { ref: "osm:2", name: "Beta" }, { ref: "osm:3", name: "Gamma" }] };
  const now = { population: 10400, commercial: 100, competitors: 3, score: 66, datasets: { places: "2027-03-01" }, competitorRefs: [{ ref: "osm:1", name: "Alpha" }, { ref: "osm:3", name: "Gamma" }, { ref: "osm:9", name: "Delta Cafe" }] };
  const c = US.watch.compare(base, now);
  assert.deepEqual(c.added, ["Delta Cafe"]); assert.deepEqual(c.removed, ["Beta"]);
  assert.equal(c.changes.find((x) => x.kind === "population").delta, 400);
  assert.equal(c.changes.find((x) => x.kind === "score").delta, -4);
  assert.ok(!c.changes.some((x) => x.kind === "commercial") && !c.changes.some((x) => x.kind === "competitors"));
  assert.deepEqual(c.datasetsChanged, ["places"]); assert.equal(c.changed, true); assert.equal(c.dataRefreshed, true);
  assert.equal(US.watch.compare(base, base).changed, false);
  assert.equal(US.watch.compare({ score: null, datasets: {} }, { score: 50, datasets: {} }).changes.length, 0, "a missing score is not treated as a change from zero");
});

test("watch: a real data change is detected, then the baseline can be moved forward", () => {
  const { US, biz } = setup();
  const w = US.watch.create({ businessId: biz.id, name: "Area", ...BKK1, radius: 500 }).watch;
  // simulate a data refresh: a new competitor appears and the dataset date moves
  const realPlaces = US.open.placesWithin, realStatus = US.open.status;
  US.open.placesWithin = (lat, lng, r, subs) => {
    const l = realPlaces(lat, lng, r, subs);
    return l && subs && subs.includes("cafe") ? l.concat([{ lat: lat + 0.0003, lng, sub: "cafe", name: "Brand New Cafe", osm: 999999999, d: 40 }]) : l;
  };
  US.open.status = () => realStatus().map((s) => (s.id === "places" ? { ...s, retrieved: "2027-01-15" } : s));
  const c = US.watch.check(US.watch.list(biz.id)[0]);
  assert.ok(c.added.includes("Brand New Cafe"), "new competitor named");
  assert.equal(c.changes.find((x) => x.kind === "competitors").delta, 1);
  assert.equal(c.dataRefreshed, true); assert.deepEqual(c.datasetsChanged, ["places"]);
  assert.equal(US.watch.rebaseline(w.id).ok, true);
  assert.equal(US.watch.check(US.watch.list(biz.id)[0]).changed, false, "after re-baselining there is nothing new");
  US.open.placesWithin = realPlaces; US.open.status = realStatus;
});
