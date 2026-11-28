"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFoundation } = require("./helpers");

const BKK1 = { lat: 11.5528, lng: 104.9255 }, TK = { lat: 11.5795, lng: 104.8916 };
function setup() {
  const US = loadFoundation({ data: ["taxonomy", "khans", "places", "popgrid", "roads"] });
  US.storage.set("userEmail", "m@x.com");
  const biz = US.business.create({ name: "Cafe", mode: "planned", typeId: "specialty_cafe", budget: { intent: "explore" } }).business;
  const site = US.sites.create({ businessId: biz.id, name: "BKK1 corner", ...BKK1, rent: 2000 }).site;
  return { US, biz, site };
}

// ------------------------------------------------------------------ dates
test("dates: next Friday is strictly after today; months clamp; leap years; diffs", () => {
  const { dates } = setup().US.manage;
  assert.equal(dates.nextWeekday("2026-11-24", 5), "2026-11-27");   // Tue -> that Friday
  assert.equal(dates.nextWeekday("2026-11-27", 5), "2026-12-04");   // Fri -> a week later, not today
  assert.equal(dates.addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(dates.addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(dates.addMonths("2026-12-15", 1), "2027-01-15");
  assert.equal(dates.addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(dates.diffDays("2026-11-01", "2026-11-24"), 23);
  assert.equal(dates.isValid("2026-02-30"), false);
  assert.equal(dates.isValid("24/11/2026"), false);
});

// ------------------------------------------------------------------ reminders
test("reminders: presets match the examples, validate, bucket by urgency, never lose a repeat", () => {
  const { US, biz, site } = setup(), R = US.manage.reminders, T = "2026-11-24";   // a Tuesday
  const p = Object.fromEntries(R.PRESETS.map((x) => [x.id, x.when(T)]));
  assert.equal(p.revisit, "2026-11-27"); assert.equal(p.recheck, "2026-12-24"); assert.equal(p.contact, "2026-11-27"); assert.equal(p.finance, "2026-12-08");
  assert.match(R.create({ text: "x", dueAt: T }).error, /few words/);
  assert.match(R.create({ text: "Call landlord", dueAt: "nope" }).error, /valid date/);
  assert.match(R.create({ text: "Call landlord", dueAt: T, siteId: "nope" }).error, /no longer exists/);
  const mk = (text, dueAt, extra = {}) => R.create({ text, dueAt, businessId: biz.id, siteId: site.id, ...extra }).reminder;
  const a = mk("Overdue thing", "2026-11-20"), b = mk("Today thing", T), c = mk("This week", "2026-11-27"), d = mk("Later thing", "2026-12-25");
  const e = mk("Done thing", "2026-11-22"); R.complete(e.id);
  const bk = R.buckets(R.list(), T);
  assert.deepEqual([bk.overdue.length, bk.today.length, bk.week.length, bk.later.length, bk.done.length], [1, 1, 1, 1, 1]);
  assert.equal(R.dueCount(T), 2);
  const rep = mk("Weekly check", "2026-11-10", { repeat: "weekly" });
  const done = R.complete(rep.id);
  assert.ok(done.next && done.next.repeat === "weekly" && done.next.done === false);
  assert.ok(done.next.dueAt > rep.dueAt, "repeat is scheduled after the old date");
  assert.equal(R.complete(rep.id).next, undefined, "completing twice does not spawn twice");
  assert.equal(R.reopen(a.id).reminder.done, false);
  assert.equal(R.reschedule(a.id, "2026-12-01").reminder.dueAt, "2026-12-01");
  assert.equal(R.reschedule(a.id, "bad").ok, false);
});

test("reminders: belong to the account", () => {
  const { US, biz } = setup();
  US.manage.reminders.create({ text: "Mine", dueAt: "2026-12-01", businessId: biz.id });
  US.storage.set("userEmail", "other@x.com");
  assert.equal(US.manage.reminders.list().length, 0);
});

// ------------------------------------------------------------------ visits
test("visits: validation, no future visits, counts are normalised per 10 minutes", () => {
  const { US, site } = setup(), V = US.manage.visits;
  assert.match(V.create({ siteId: "x", visitedAt: "2026-01-01", notes: "hi" }).error, /saved site/);
  assert.match(V.create({ siteId: site.id, visitedAt: "2999-01-01", notes: "hi" }).error, /future/);
  assert.match(V.create({ siteId: site.id, visitedAt: "2026-01-01" }).error, /at least/);
  assert.match(V.create({ siteId: site.id, visitedAt: "2026-01-01", passersBy: 40 }).error, /minutes/);
  assert.match(V.create({ siteId: site.id, visitedAt: "2026-01-01", rating: 9 }).error, /1 to 5/);
  assert.match(V.create({ siteId: site.id, visitedAt: "2026-01-01", passersBy: -2, countMinutes: 10 }).error, /whole number/);
  assert.equal(V.create({ siteId: site.id, visitedAt: "2026-11-02", timeOfDay: "morning", passersBy: 40, countMinutes: 10, rating: 4, notes: "Queue next door" }).ok, true);
  assert.equal(V.create({ siteId: site.id, visitedAt: "2026-11-09", timeOfDay: "evening", passersBy: 30, countMinutes: 5, rating: 5 }).ok, true);   // 60 per 10 min
  assert.equal(V.create({ siteId: site.id, visitedAt: "2026-11-16", timeOfDay: "morning", passersBy: 20, countMinutes: 10 }).ok, true);
  const s = V.summary(site.id);
  assert.equal(s.visits, 3); assert.equal(s.lastVisit, "2026-11-16"); assert.equal(s.avgRating, 4.5);
  assert.equal(s.byTime.morning, 30); assert.equal(s.byTime.evening, 60);
  assert.equal(s.avgPer10, 40);
  assert.equal(V.list(site.id)[0].visitedAt, "2026-11-16", "newest first");
  assert.equal(V.summary("none").avgRating, null, "no data stays null, not 0");
});

// ------------------------------------------------------------------ competitors
test("competitor tracker: track from open data or by hand, dedupe, observations, price trend, recheck due", () => {
  const { US, biz } = setup(), C = US.manage.competitors;
  const cands = C.candidates(biz.id, BKK1.lat, BKK1.lng, 500, 5);
  assert.ok(cands.length >= 3 && cands.every((c) => c.name && c.d <= 500 && c.placeRef));
  const t = C.track({ businessId: biz.id, ...cands[0] });
  assert.equal(t.ok, true); assert.equal(t.competitor.source, "open");
  assert.match(C.track({ businessId: biz.id, ...cands[0] }).error, /already tracking/);
  assert.ok(!C.candidates(biz.id, BKK1.lat, BKK1.lng, 500, 50).some((c) => c.placeRef === cands[0].placeRef), "tracked ones leave the candidate list");
  const m = C.track({ businessId: biz.id, name: "Corner stall" });
  assert.equal(m.competitor.source, "manual");
  assert.match(C.track({ businessId: biz.id, name: "x" }).error, /name/i);
  assert.match(C.track({ businessId: biz.id, name: "Half", lat: 11.5 }).error, /both/i);

  const id = t.competitor.id;
  assert.match(C.observe(id, { observedAt: "2026-10-01" }).error, /Record a price/);
  assert.match(C.observe(id, { observedAt: "2026-10-01", price: 3.5 }).error, /what the price is for/);
  assert.match(C.observe(id, { observedAt: "2999-01-01", busy: "busy" }).error, /future/);
  assert.match(C.observe(id, { observedAt: "2026-10-01", item: "Latte", price: -1 }).error, /negative/);
  C.observe(id, { observedAt: "2026-10-01", item: "Latte", price: 3.5, busy: "quiet" });
  C.observe(id, { observedAt: "2026-10-31", item: "latte", price: 4, notes: "New menu" });
  C.observe(id, { observedAt: "2026-11-01", item: "Croissant", price: 2 });
  const st = C.status(C.get(id), "2026-11-24");
  assert.equal(st.observations, 3);
  assert.equal(st.trend, null, "latest reading is a different item, so no cross-item trend");
  C.observe(id, { observedAt: "2026-11-20", item: "Croissant", price: 2.5 });
  const st2 = C.status(C.get(id), "2026-11-24");
  assert.equal(st2.trend.item, "Croissant"); assert.equal(st2.trend.pct, 25); assert.equal(st2.trend.days, 19);
  assert.equal(st2.recheckDue, false); assert.equal(C.status(C.get(id), "2026-12-31").recheckDue, true);
  assert.equal(C.status(C.get(m.competitor.id), "2026-11-24").recheckDue, true, "never observed => due");
  C.untrack(id);
  assert.equal(C.observations(id).length, 0, "untracking removes its observations");
});

// ------------------------------------------------------------------ checklist
test("checklist: seed once from a generic template, add, toggle, progress, no legal claims", () => {
  const { US, biz } = setup(), K = US.manage.checklist;
  assert.equal(K.progress(biz.id).total, 0);
  const s = K.seed(biz.id); assert.ok(s.ok && s.count >= 20);
  assert.match(K.seed(biz.id).error, /already/);
  const all = K.list(biz.id);
  assert.ok(new Set(all.map((i) => i.group)).size >= 5);
  K.toggle(all[0].id); K.toggle(all[1].id); K.toggle(all[1].id);
  assert.deepEqual(K.progress(biz.id), { done: 1, total: all.length, pct: Math.round(100 / all.length) });
  assert.equal(K.add(biz.id, "Premises", "Ask about parking for deliveries", "2026-12-01").ok, true);
  assert.match(K.add(biz.id, "Premises", "ask about parking for deliveries").error, /already/);
  assert.match(K.add(biz.id, "x", "ab").error, /few words/);
  assert.match(K.add(biz.id, "x", "Valid task", "31/12").error, /valid date/);
  const text = all.map((i) => i.text).join(" ");
  assert.ok(!/\$\d|\bUSD\b|\b\d+ ?%/.test(text), "template states no fees or percentages");
  assert.ok(all.filter((i) => /Find out|Check whether|Confirm/i.test(i.text)).length >= 3, "legal items tell the person to confirm, not assert");
});

// ------------------------------------------------------------------ planner
const base = { rent: 1000, staffMonthly: 1500, utilitiesMonthly: 300, otherMonthly: 200, avgTicket: 5, marginPct: 70, customersPerDay: 60, fitOut: 10000, equipment: 5000 };

test("planner: break-even, profit, payback and cash needed match hand arithmetic", () => {
  const { US } = setup(), r = US.planner.calc(base);
  assert.equal(r.ok, true);
  assert.equal(r.fixedMonthly, 3000);
  assert.equal(r.contributionPerCustomer, 3.5);
  assert.ok(Math.abs(r.breakEvenCustomersMonth - 3000 / 3.5) < 1e-9);
  assert.ok(Math.abs(r.breakEvenCustomersDay - 3000 / 3.5 / 26) < 1e-9);
  assert.equal(r.steadyCustomersMonth, 1560);
  assert.equal(r.steadyProfit, 1560 * 3.5 - 3000);
  assert.equal(r.upfront, 17000);               // 10k + 5k + 2 months deposit
  assert.equal(r.paybackMonths, 9);             // ramp 50% -> 75% -> 100%, then 2,460 a month
  assert.equal(r.cashNeeded, 17270);
  assert.ok(Math.abs(r.marginOfSafety - (60 - 3000 / 3.5 / 26) / 60) < 1e-9);
  assert.equal(r.leaseTotalRent, 36000);
});

test("planner: validation names fields; nothing is guessed; impossible and unprofitable cases are explained", () => {
  const { US } = setup(), P = US.planner;
  const bad = P.calc({});
  assert.equal(bad.ok, false);
  assert.ok(["rent", "avgTicket", "marginPct", "customersPerDay"].every((k) => bad.errors[k]));
  assert.match(P.calc({ ...base, marginPct: 120 }).errors.marginPct, /0 and 100/);
  assert.match(P.calc({ ...base, rent: -5 }).errors.rent, /negative/);
  assert.match(P.calc({ ...base, daysPerMonth: 40 }).errors.daysPerMonth, /1–31/);
  const loss = P.calc({ ...base, customersPerDay: 20 });
  assert.ok(loss.steadyProfit < 0 && loss.paybackMonths === null);
  assert.ok(loss.notes.some((n) => /loses/.test(n)) && loss.notes.some((n) => /not recovered/.test(n)));
  const free = P.calc({ ...base, rent: 0, depositMonths: 0 });
  assert.equal(free.ok, true, "free premises are allowed");
  assert.equal(P.calc({ ...base, rent: "" }).errors.rent.includes("Enter"), true, "empty rent is missing, not zero");
});

test("planner: sensitivity moves in the expected direction; catchment share uses open data", () => {
  const { US } = setup(), P = US.planner;
  const rows = P.sensitivity(base, "rent", [-0.2, 0, 0.2]);
  assert.equal(rows.length, 3);
  assert.ok(rows[0].breakEvenDay < rows[1].breakEvenDay && rows[1].breakEvenDay < rows[2].breakEvenDay);
  assert.ok(rows[0].steadyProfit > rows[2].steadyProfit);
  assert.deepEqual(P.sensitivity(base, "nonsense", [0.1]), []);
  const r = P.calc(base), residents = US.open.populationWithin(BKK1.lat, BKK1.lng, 1000);
  const share = P.catchmentShare(r, residents);
  assert.ok(share > 0 && share < 0.1, "break-even needs a small share of nearby residents: " + share);
  assert.equal(P.catchmentShare(r, null), null);
});

test("scenarios: saved by name, validated, one list per business, inputs only", () => {
  const { US, biz } = setup(), S = US.manage.scenarios;
  assert.match(S.save(biz.id, "", base).error, /Name/);
  assert.equal(S.save(biz.id, "Base", { ...base, rent: "" }).ok, false);
  const a = S.save(biz.id, "Base", base);
  assert.equal(a.ok, true); assert.equal(a.scenario.plannerVersion, "planner-v1");
  assert.ok(!("result" in a.scenario) && !("breakEvenCustomersDay" in a.scenario), "results are recomputed, not stored");
  assert.match(S.save(biz.id, "base", base).error, /already/);
  const b = S.save(biz.id, "Rent +20%", { ...base, rent: 1200 });
  assert.equal(S.list(biz.id).length, 2);
  assert.equal(S.save(biz.id, "Base", { ...base, rent: 900 }, a.scenario.id).scenario.assumptions.rent, 900, "update in place");
  assert.equal(S.list(biz.id).length, 2);
  S.remove(b.scenario.id); assert.equal(S.list(biz.id).length, 1);
});
