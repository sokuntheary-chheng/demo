"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFoundation } = require("./helpers");

const BKK1 = { lat: 11.5528, lng: 104.9255 }, TK = { lat: 11.5795, lng: 104.8916 }, SENSOK = { lat: 11.6100, lng: 104.8860 };
function setup() {
  const US = loadFoundation({ data: ["taxonomy", "khans", "places", "popgrid", "roads"] });
  US.storage.set("userEmail", "t@x.com");
  const biz = US.business.create({ name: "Cafe", mode: "planned", typeId: "specialty_cafe", budget: { intent: "rent", mode: "range", min: 1500, max: 2500 } }).business;
  return { US, biz };
}
const type = (US) => US.types.get("specialty_cafe");

test("benchmark: percentiles are relative to inhabited Phnom Penh and ordered sensibly", () => {
  const { US } = setup();
  const a = (p) => US.scoring.analyze({ ...p, radius: 1000, type: type(US) });
  const centre = US.insight.benchmark(a(BKK1)), edge = US.insight.benchmark(a(SENSOK));
  assert.ok(centre.overall > 60 && edge.overall < 30, `centre ${centre.overall} vs edge ${edge.overall}`);
  assert.ok(centre.overall > edge.overall + 30);
  assert.match(centre.text, /above \d+% of inhabited Phnom Penh/);
  assert.ok(Object.values(centre.factors).every((v) => v === null || (v >= 0 && v <= 100)));
  assert.ok(centre.n >= 250, "uses a resident-weighted sample");
});

test("benchmark: a missing factor stays null (never 0th percentile)", () => {
  const { US } = setup();
  const a = US.scoring.analyze({ ...BKK1, radius: 1000, type: US.types.get("coworking") });
  const b = US.insight.benchmark(a);
  assert.equal(b.factors.competition, null);
});

test("histogram: bins cover every score exactly once", () => {
  const { US } = setup();
  const d = US.insight.cityDistribution(type(US), 1000);
  const h = US.insight.histogram(d, 10);
  assert.equal(h.length, 10);
  assert.equal(h.reduce((s, x) => s + x.count, 0), d.scores.length);
  assert.equal(h[0].from, 0); assert.equal(h[9].to, 100);
});

test("competitor mix: counts add up, nearest first, density per km2", () => {
  const { US } = setup();
  const mix = US.insight.competitorMix(BKK1.lat, BKK1.lng, 500, type(US));
  assert.ok(mix.total > 20);
  assert.equal(mix.rows.reduce((s, r) => s + r.count, 0), mix.total);
  assert.ok(mix.nearest[0].d <= mix.nearest[1].d);
  assert.ok(Math.abs(mix.perKm2 - mix.total / (Math.PI * 0.25)) < 0.1);
});

test("opportunity map: scores the city, respects must-haves, top spots are spread out", () => {
  const { US, biz } = setup();
  const strict = US.business.update(biz.id, { criteria: [{ kind: "khan_include", strength: "must", params: { khans: ["toul_kork"] } }] }).business;
  const m = US.insight.opportunityMap(strict, 1000, 6);
  assert.ok(m.points.length > 200);
  assert.ok(m.top.length >= 1 && m.top.length <= 5);
  assert.ok(m.top.every((p) => p.eligible && p.khan === "Toul Kork"), "only eligible spots, all in Toul Kork");
  for (let i = 0; i < m.top.length; i++) for (let j = i + 1; j < m.top.length; j++) assert.ok(US.geo.haversine(m.top[i].lat, m.top[i].lng, m.top[j].lat, m.top[j].lng) >= 900);
  assert.ok(m.top[0].score >= m.top[m.top.length - 1].score);
  assert.equal(US.insight.opportunityMap(strict, 1000, 6), m, "cached for the same business revision");
  const none = US.business.update(biz.id, { criteria: [{ kind: "khan_include", strength: "must", params: { khans: ["nowhere"] } }] }).business;
  assert.equal(US.insight.opportunityMap(none, 1000, 6).top.length, 0, "an impossible must-have yields no spots, not a fake one");
});

test("opportunity map: async variant gives the same answer and reports progress", async () => {
  const { US, biz } = setup();
  const seen = [];
  const a = await US.insight.opportunityMapAsync(biz, 1000, 8, (p) => seen.push(p));
  const b = US.insight.opportunityMap(biz, 1000, 8);
  assert.equal(a, b);
  assert.ok(seen.length > 1 && seen[seen.length - 1] === 1);
});

test("portfolio: one row per business with best, chosen and in-budget counts", () => {
  const { US, biz } = setup();
  const other = US.business.create({ name: "Bakery", mode: "planned", typeId: "bakery", budget: { intent: "explore" } }).business;
  const a = US.sites.create({ businessId: biz.id, name: "Site one", ...BKK1, rent: 2000 }).site;
  US.sites.create({ businessId: biz.id, name: "Site two", ...TK, rent: 3500 });
  US.sites.setDecision(a.id, "chosen", "Best fit");
  const rows = US.insight.portfolio();
  assert.equal(rows.length, 2);
  const r = rows.find((x) => x.business.id === biz.id);
  assert.equal(r.sites, 2); assert.equal(r.chosen.name, "Site one"); assert.equal(r.withinBudget, 1); assert.ok(r.best.analysis.score >= 0);
  assert.equal(rows.find((x) => x.business.id === other.id).sites, 0);
});

test("ideas: skips thin types, ranks by under-served share, carries the OSM caveat", () => {
  const { US } = setup();
  const res = US.insight.ideas(1000);
  assert.ok(res.items.length >= 10);
  assert.ok(res.skipped.some((s) => s.type.id === "coworking"), "co-working (5 mapped) is skipped as too thin");
  assert.ok(!res.items.some((i) => i.type.id === "coworking"));
  for (let i = 1; i < res.items.length; i++) assert.ok(res.items[i - 1].gapShare >= res.items[i].gapShare);
  assert.ok(res.items.every((i) => i.gapShare >= 0 && i.gapShare <= 100 && i.gapShare <= i.uncoveredShare));
  assert.match(res.caveat, /under-map/);
});

// ------------------------------------------------------------------ advisor
test("advisor: no business -> asks for one; ideas mode works without a business", () => {
  const US = loadFoundation({ data: ["taxonomy", "khans", "places", "popgrid", "roads"] });
  US.storage.set("userEmail", "n@x.com");
  assert.match(US.advisor.reply("compare my sites", {}).text, /Create a business first/);
  const ideas = US.advisor.reply("give me ideas", { mode: "ideas" });
  assert.match(ideas.text, /under-served/); assert.match(ideas.text, /MAPPED/);
});

test("advisor: answers cite the user's data and never promise outcomes", () => {
  const { US, biz } = setup();
  const a = US.sites.create({ businessId: biz.id, name: "Corner BKK1", ...BKK1, rent: 2200 }).site;
  US.sites.create({ businessId: biz.id, name: "Toul Kork block", ...TK, rent: 3300 });
  US.sites.addPoint(a.id, "con", "Landlord wants 3-year lease");
  const ctx = { business: biz };
  const cmp = US.advisor.reply("Compare my sites", ctx).text;
  assert.match(cmp, /Corner BKK1/); assert.match(cmp, /Toul Kork block/); assert.match(cmp, /\/100/);
  const why = US.advisor.reply("Why does Corner BKK1 score that way?", ctx).text;
  assert.match(why, /Population/); assert.match(why, /above \d+% of the city/); assert.match(why, /not a probability of success/);
  const bud = US.advisor.reply("is it within my budget?", ctx).text;
  assert.match(bud, /no verified rent data/); assert.match(bud, /Over your range/);
  const comp = US.advisor.reply("who are the competitors", { business: biz, selectedSiteId: a.id }).text;
  assert.match(comp, /mapped competitors/);
  const where = US.advisor.reply("Where should I open?", ctx).text;
  assert.match(where, /Best open spots/); assert.match(where, /not guarantees/);
  for (const t of [cmp, why, bud, comp, where]) assert.ok(!/\b(will succeed|guarantee[sd]? (success|profit)|you will make)\b/i.test(t));
});

test("advisor: honest about empty state and about what it is", () => {
  const { US, biz } = setup();
  assert.match(US.advisor.reply("compare my sites", { business: biz }).text, /at least two saved sites/);
  assert.match(US.advisor.reply("is it within my budget", { business: biz }).text, /None of your saved sites has a price/);
  assert.match(US.advisor.reply("asdf", { business: biz }).text, /not a language model/);
  assert.match(US.advisor.welcome("ideas", {}).text, /not a language model/);
});
