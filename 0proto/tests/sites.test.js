"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFoundation } = require("./helpers");

const BKK1 = { lat: 11.5528, lng: 104.9255 }, TK = { lat: 11.5795, lng: 104.8916 }, TTP = { lat: 11.5388, lng: 104.9154 };
function setup() {
  const US = loadFoundation({ data: ["taxonomy", "khans", "places", "popgrid", "roads"] });
  US.storage.set("userEmail", "t@x.com");
  const biz = US.business.create({ name: "Cafe", mode: "planned", typeId: "specialty_cafe",
    budget: { intent: "rent", mode: "range", min: 1500, max: 2500 }, areaSqm: { min: 60, max: 120 } }).business;
  return { US, biz };
}

test("sites: create stores user fields and a calculated snapshot separately", () => {
  const { US, biz } = setup();
  const r = US.sites.create({ businessId: biz.id, name: "Corner unit", ...BKK1, rent: 2200, areaSqm: 90 });
  assert.equal(r.ok, true);
  const s = US.sites.get(r.site.id);
  assert.equal(s.cls, "user");
  assert.equal(s.analysis.cls, "calculated");
  assert.equal(s.analysis.modelVersion, "where2open-5f-v1");
  assert.equal(s.analysis.factors.length, 5);
  assert.equal(s.khan.id, "boeng_keng_kang");
  assert.equal(s.rent, 2200);
  assert.equal(s.status, "new");
  assert.equal(s.decision.outcome, "undecided");
});

test("sites: validation and duplicates are explained, nothing half-saved", () => {
  const { US, biz } = setup();
  const mk = (o) => US.sites.create({ businessId: biz.id, name: "Site", ...BKK1, ...o });
  assert.match(mk({ businessId: "nope" }).error, /business/i);
  assert.match(mk({ name: "x" }).error, /name/i);
  assert.match(mk({ lat: 48.8, lng: 2.3 }).error, /outside/i);
  assert.match(mk({ rent: -5 }).error, /negative/i);
  assert.match(mk({ areaSqm: 0 }).error, /greater than zero/i);
  assert.equal(US.sites.list(biz.id).length, 0);
  assert.equal(mk({ name: "Alpha" }).ok, true);
  const d = mk({ name: "Alpha 2", lat: BKK1.lat + 0.0001 });
  assert.equal(d.ok, false); assert.match(d.error, /already saved/); assert.equal(d.duplicateOf.name, "Alpha");
  assert.match(mk({ name: "alpha", ...TK }).error, /already saved a site called/i);
});

test("sites: a missing price stays missing (not free) and judged honestly against the budget", () => {
  const { US, biz } = setup();
  const noPrice = US.sites.create({ businessId: biz.id, name: "No price", ...BKK1 }).site;
  assert.equal(noPrice.rent, null);
  assert.equal(US.sites.fit(noPrice, biz).budget.status, "unknown");
  const cheap = US.sites.create({ businessId: biz.id, name: "Cheap", ...TK, rent: 900, areaSqm: 40 }).site;
  const f = US.sites.fit(cheap, biz);
  assert.equal(f.budget.status, "under");
  assert.equal(f.area.status, "under");
  const dear = US.sites.create({ businessId: biz.id, name: "Dear", ...TTP, rent: 3000, areaSqm: 150 }).site;
  assert.equal(US.sites.fit(dear, biz).budget.status, "over");
  assert.equal(US.sites.fit(dear, biz).area.status, "over");
});

test("sites: pros/cons and edits; decisions need a reason", () => {
  const { US, biz } = setup();
  const s = US.sites.create({ businessId: biz.id, name: "Site A", ...BKK1 }).site;
  assert.equal(US.sites.addPoint(s.id, "pro", "Near two universities").ok, true);
  assert.equal(US.sites.addPoint(s.id, "pro", "near two universities").ok, false, "duplicate refused");
  assert.equal(US.sites.addPoint(s.id, "con", "x").ok, false);
  const withCon = US.sites.addPoint(s.id, "con", "Landlord wants a 3-year lease").site;
  assert.equal(withCon.pros.length, 1); assert.equal(withCon.cons.length, 1);
  assert.equal(US.sites.removePoint(s.id, "pro", withCon.pros[0].id).site.pros.length, 0);

  assert.match(US.sites.setDecision(s.id, "rejected", "").error, /why/i);
  const rej = US.sites.setDecision(s.id, "rejected", "Rent is above our cap").site;
  assert.equal(rej.status, "rejected"); assert.ok(rej.decision.decidedAt);
  const back = US.sites.setDecision(s.id, "undecided", "").site;
  assert.equal(back.status, "new"); assert.equal(back.decision.reason, "");
  assert.equal(US.sites.update(s.id, { status: "bogus" }).ok, false);
  assert.equal(US.sites.update(s.id, { status: "visiting", rent: "" }).site.rent, null);
});

test("compare: 2–4 per business, capped, survives deletes, isolated per business", () => {
  const { US, biz } = setup();
  const pts = [BKK1, TK, TTP, { lat: 11.5700, lng: 104.9200 }, { lat: 11.5400, lng: 104.8900 }];
  const ids = pts.map((p, i) => US.sites.create({ businessId: biz.id, name: "Site " + i, ...p }).site.id);
  ids.slice(0, 4).forEach((id) => assert.equal(US.sites.toggleCompare(id).ok, true));
  const over = US.sites.toggleCompare(ids[4]);
  assert.equal(over.ok, false); assert.match(over.error, /up to 4/);
  assert.equal(US.sites.toggleCompare(ids[0]).added, false);
  assert.equal(US.sites.getCompare(biz.id).length, 3);
  US.sites.remove(ids[1]);
  assert.deepEqual(US.sites.getCompare(biz.id).sort(), [ids[2], ids[3]].sort());
  const other = US.business.create({ name: "Other", mode: "planned", typeId: "bakery", budget: { intent: "explore" } }).business;
  assert.equal(US.sites.getCompare(other.id).length, 0);
});

test("sites: re-analysing refreshes the snapshot; a different radius is honoured", () => {
  const { US, biz } = setup();
  const s = US.sites.create({ businessId: biz.id, name: "Site A", ...BKK1, radius: 500 }).site;
  assert.equal(s.analysis.radius, 500);
  const r = US.sites.reanalyse(s.id, 2000);
  assert.equal(r.site.analysis.radius, 2000);
  assert.ok(r.site.analysis.factors[0].raw > s.analysis.factors[0].raw);
});

test("sites: another account never sees them; the brief states the caveat and the reasons", () => {
  const { US, biz } = setup();
  const s = US.sites.create({ businessId: biz.id, name: "Picked", ...BKK1, rent: 2000 }).site;
  US.sites.addPoint(s.id, "pro", "Great footfall");
  US.sites.setDecision(s.id, "chosen", "Best balance of rent and customers");
  const text = US.sites.brief(US.sites.list(biz.id), US.business.get(biz.id));
  assert.match(text, /not a probability of success/);
  assert.match(text, /Pros: Great footfall/);
  assert.match(text, /CHOSEN — Best balance/);
  US.storage.set("userEmail", "other@x.com");
  assert.equal(US.sites.list().length, 0);
});
