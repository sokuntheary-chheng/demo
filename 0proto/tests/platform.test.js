"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFoundation } = require("./helpers");

const BKK1 = { lat: 11.5528, lng: 104.9255 }, TK = { lat: 11.5795, lng: 104.8916 };
const DATA = ["taxonomy", "khans", "places", "popgrid", "roads"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function world() {
  const US = loadFoundation({ data: DATA });
  const reg = async (email, name) => { const r = await US.auth.register({ email, name, password: "password-" + name }); assert.equal(r.ok, true); await sleep(3); };
  await reg("founder@x.com", "Founder"); await reg("admin@x.com", "Admin"); await reg("sam@x.com", "Sam"); await reg("lee@x.com", "Lee");
  const as = (e) => US.storage.set("userEmail", e);
  as("sam@x.com");
  return { US, as };
}
const goodListing = (o = {}) => ({ title: "Corner shophouse", intent: "rent", propertyType: "shophouse", price: 2000, areaSqm: 80, ...BKK1, description: "Ground floor", contact: "sam@x.com", ...o });

// ------------------------------------------------------------------ roles
test("roles: the earliest account is super admin; only a super admin changes roles; never zero super admins", async () => {
  const { US } = await world(), R = US.roles;
  assert.equal(R.get("founder@x.com"), "super_admin");
  assert.equal(R.get("sam@x.com"), "user");
  assert.match(R.set("sam@x.com", "lee@x.com", "admin").error, /super admin/);
  assert.equal(R.set("founder@x.com", "admin@x.com", "admin").ok, true);
  assert.equal(R.isAdmin("admin@x.com"), true); assert.equal(R.isSuper("admin@x.com"), false);
  assert.match(R.set("admin@x.com", "lee@x.com", "admin").error, /super admin/, "an admin cannot promote");
  assert.match(R.set("founder@x.com", "founder@x.com", "user").error, /one super admin/);
  assert.equal(R.set("founder@x.com", "admin@x.com", "super_admin").ok, true);
  assert.equal(R.set("founder@x.com", "founder@x.com", "user").ok, true, "allowed once another super admin exists");
  assert.match(R.set("admin@x.com", "lee@x.com", "wizard").error, /Unknown role/);
  assert.equal(R.accounts().length, 4);
  assert.ok(US.audit.list().some((a) => a.action === "role.set"));
});

// ------------------------------------------------------------------ plans & entitlements
test("plans: free limits are enforced with reasons and an upgrade target; pro lifts them", async () => {
  const { US } = await world(), P = US.plans;
  assert.equal(P.current().plan.id, "free");
  assert.equal(P.can("business.create").ok, true);
  US.business.create({ name: "Cafe", mode: "planned", typeId: "specialty_cafe", budget: { intent: "explore" } });
  const c = P.can("business.create");
  assert.equal(c.ok, false); assert.equal(c.upgradeTo, "pro"); assert.match(c.reason, /Free includes 1 businesses|Free includes 1 business/);
  assert.equal(P.can("feature.gapMap").ok, false); assert.match(P.can("feature.reports").reason, /Pro/);
  assert.equal(P.can("compare.add", { count: 1 }).ok, true); assert.equal(P.can("compare.add", { count: 2 }).ok, false);
  assert.equal(P.can("nonsense").ok, false);
  const biz = US.business.list()[0];
  for (let i = 0; i < 5; i++) US.sites.create({ businessId: biz.id, name: "Site " + i, lat: 11.55 + i * 0.01, lng: 104.92 });
  assert.equal(P.usage().sites, 5); assert.equal(P.can("site.save").ok, false);
  const r = P.subscribe("pro", { name: "Sam", number: "4242 4242 4242 4242", expiry: "12/39", cvc: "123" });
  assert.equal(r.ok, true);
  assert.equal(P.current().plan.id, "pro");
  assert.equal(P.can("site.save").ok, true); assert.equal(P.can("feature.gapMap").ok, true); assert.equal(P.can("compare.add", { count: 3 }).ok, true);
  assert.equal(P.can("business.create").ok, true);
});

test("plans: the mock checkout never accepts or stores a real card", async () => {
  const { US } = await world(), P = US.plans;
  const bad = P.subscribe("pro", { name: "Sam", number: "5555 5555 5555 4444", expiry: "12/39", cvc: "123" });
  assert.equal(bad.ok, false); assert.match(bad.errors.number, /demo/i);
  assert.equal(P.current().plan.id, "free");
  assert.match(P.validateCard({ name: "S", number: "4242424242424242", expiry: "01/20", cvc: "12" }).errors.expiry, /expired/);
  assert.ok(P.validateCard({ number: "abc" }).errors.number && P.validateCard({}).errors.cvc && P.validateCard({}).errors.name);
  assert.equal(P.subscribe("free", {}).ok, false);
  assert.equal(P.subscribe("pro", { name: "Sam", number: "4242424242424242", expiry: "12/39", cvc: "123" }).ok, true);
  const raw = JSON.stringify([...localStorage._map.values()]);
  assert.ok(!raw.includes("4242424242424242") && !raw.includes("123\"") , "full card number and CVC are never stored");
  assert.equal(P.subscription().last4, "4242");
  assert.match(P.invoices()[0].note, /No money was taken/);
});

test("plans: cancelling keeps access until the paid period ends, then reverts to free", async () => {
  const { US } = await world(), P = US.plans;
  assert.match(P.cancel().error, /no active/i);
  P.subscribe("team", { name: "Sam", number: "4242424242424242", expiry: "12/39", cvc: "123" });
  assert.equal(P.cancel().ok, true);
  assert.equal(P.current().status, "canceled"); assert.equal(P.current().plan.id, "team", "still entitled until renewal date");
  const later = new Date(Date.now() + 40 * 86400000).toISOString();
  assert.equal(P.current(null, { now: later }).plan.id, "free"); assert.equal(P.current(null, { now: later }).status, "expired");
  assert.equal(P.resume().ok, true); assert.equal(P.current().status, "active");
  assert.equal(P.current(null, { now: later }).plan.id, "free", "a demo subscription that is not renewed lapses");
});

test("plans: admin grant is super-admin only, audited, and MRR counts only demo subscriptions", async () => {
  const { US, as } = await world(), P = US.plans;
  as("sam@x.com"); P.subscribe("pro", { name: "Sam", number: "4242424242424242", expiry: "12/39", cvc: "123" });
  as("lee@x.com"); assert.match(P.grant("lee@x.com", "lee@x.com", "team").error, /super admin/);
  as("founder@x.com"); assert.equal(P.grant("founder@x.com", "lee@x.com", "team").ok, true);
  as("lee@x.com"); assert.equal(P.current().plan.id, "team");
  assert.deepEqual(P.mrr(), { total: 19, byPlan: { pro: 1, team: 0 } }, "a granted plan is not revenue");
  assert.ok(US.audit.list().some((a) => a.action === "plan.grant" && a.target === "lee@x.com"));
  as("founder@x.com"); P.grant("founder@x.com", "lee@x.com", "free"); as("lee@x.com"); assert.equal(P.current().plan.id, "free");
});

// ------------------------------------------------------------------ listings & moderation
test("listings: validation, pending until approved, visibility rules, daily cap", async () => {
  const { US, as } = await world(), L = US.listings;
  assert.ok(L.create(goodListing({ title: "x", price: 0, lat: 48, lng: 2, intent: "?" })).errors.title);
  const e = L.create(goodListing({ title: "x", price: 0, lat: 48, lng: 2, intent: "?" })).errors;
  assert.ok(e.title && e.price && e.location && e.intent);
  const r = L.create(goodListing()); assert.equal(r.ok, true);
  assert.equal(r.listing.status, "pending"); assert.equal(r.listing.khan.id, "boeng_keng_kang"); assert.equal(r.listing.cls, "user");
  assert.match(L.create(goodListing()).errors.title, /already posted/);
  assert.equal(L.visible().length, 1, "the owner sees their own pending listing");
  as("lee@x.com"); assert.equal(L.visible().length, 0, "others do not see it until approved");
  as("admin@x.com"); US.roles.set("founder@x.com", "admin@x.com", "admin") || as("founder@x.com");
  as("founder@x.com"); US.roles.set("founder@x.com", "admin@x.com", "admin"); as("admin@x.com");
  assert.equal(L.moderate(r.listing.id, "approve").ok, true);
  as("lee@x.com"); assert.equal(L.visible().length, 1);
  as("sam@x.com");
  for (let i = 0; i < 4; i++) assert.equal(L.create(goodListing({ title: "Another " + i, lat: 11.56 + i * 0.01 })).ok, true);
  assert.match(L.create(goodListing({ title: "Sixth" })).error, /5 listings a day/);
});

test("moderation: only admins; rejection needs a reason; editing resubmits; owner or admin may remove; audit trail", async () => {
  const { US, as } = await world(), L = US.listings;
  as("founder@x.com"); US.roles.set("founder@x.com", "admin@x.com", "admin");
  as("sam@x.com"); const id = L.create(goodListing()).listing.id;
  assert.match(L.moderate(id, "approve").error, /Only admins/);
  as("admin@x.com");
  assert.match(L.moderate(id, "reject", "bad").error, /why/i);
  assert.equal(L.moderate(id, "reject", "Price looks like a typo, please check").ok, true);
  as("sam@x.com"); assert.equal(L.get(id).status, "rejected"); assert.match(L.get(id).moderation.reason, /typo/);
  const ed = L.edit(id, { price: 2100 }); assert.equal(ed.ok, true); assert.equal(ed.resubmitted, true); assert.equal(L.get(id).status, "pending");
  as("admin@x.com"); L.moderate(id, "approve");
  as("sam@x.com"); assert.equal(L.edit(id, { description: "Ground floor" }).resubmitted, false, "no change, no resubmission");
  assert.equal(L.edit(id, { contact: "new@x.com" }).resubmitted, true, "contact is a material field");
  as("lee@x.com"); assert.match(L.edit(id, { price: 1 }).error, /your own/); assert.match(L.remove(id).error, /your own/);
  as("admin@x.com"); L.moderate(id, "approve"); assert.equal(L.remove(id).ok, true);
  assert.equal(L.get(id), null);
  const actions = US.audit.list().map((a) => a.action);
  assert.ok(["listing.create", "listing.reject", "listing.approve", "listing.remove.admin"].every((a) => actions.includes(a)));
});

test("reports: one per user, not your own, 3 reports send an approved listing back to review", async () => {
  const { US, as } = await world(), L = US.listings;
  as("founder@x.com"); US.roles.set("founder@x.com", "admin@x.com", "admin");
  as("sam@x.com"); const id = L.create(goodListing()).listing.id;
  as("admin@x.com"); L.moderate(id, "approve");
  as("sam@x.com"); assert.match(L.report(id, "spam").error, /your own/);
  as("lee@x.com");
  assert.match(L.report(id, "nope").error, /reason/); assert.equal(L.report(id, "price_misleading").ok, true); assert.match(L.report(id, "spam").error, /already/);
  as("admin@x.com"); assert.equal(L.report(id, "spam").flagged, false);
  as("founder@x.com"); const third = L.report(id, "not_available");
  assert.equal(third.flagged, true); assert.equal(L.get(id).status, "pending");
  assert.equal(L.approved().length, 0);
  assert.equal(L.reported().length, 1);
  as("admin@x.com"); L.moderate(id, "approve"); assert.equal(L.get(id).reports.length, 0, "re-approval clears the reports");
});

test("moderator hints are calculated, never automatic decisions", async () => {
  const { US, as } = await world(), L = US.listings;
  as("founder@x.com"); US.roles.set("founder@x.com", "admin@x.com", "admin");
  as("sam@x.com");
  const ids = [0, 1, 2, 3].map((i) => L.create(goodListing({ title: "Peer " + i, lat: BKK1.lat + i * 0.002, price: 2000 + i * 50 })).listing.id);
  as("admin@x.com"); ids.forEach((id) => L.moderate(id, "approve"));
  as("lee@x.com");
  const dear = L.create(goodListing({ title: "Dear one", lat: BKK1.lat + 0.004, price: 9000, description: "Call +855 12 345 678" })).listing;
  const hints = L.hints(dear).join(" | ");
  assert.match(hints, /more than twice the median/); assert.match(hints, /contact details/);
  assert.equal(L.get(dear.id).status, "pending", "hints do not change the status");
  const dupe = L.create(goodListing({ title: "Dupe", lat: BKK1.lat + 0.00005, price: 2000 })).listing;
  assert.match(L.hints(dupe).join(" "), /Within 30 m/);
});

test("listing -> saved site: price carries over only when intent matches the business budget", async () => {
  const { US, as } = await world(), L = US.listings;
  const rentBiz = US.business.create({ name: "Cafe", mode: "planned", typeId: "specialty_cafe", budget: { intent: "rent", mode: "cap", max: 2500 } }).business;
  const l = L.create(goodListing()).listing;
  const a = L.asSiteInput(l, rentBiz); assert.equal(a.rent, 2000); assert.equal(a.sameKind, true);
  const sale = L.create(goodListing({ title: "For sale", intent: "sale", price: 300000, lat: TK.lat, lng: TK.lng })).listing;
  const b = L.asSiteInput(sale, rentBiz); assert.equal(b.rent, null, "a sale price is not a monthly rent"); assert.equal(b.sameKind, false);
  assert.equal(US.sites.create(a).ok, true);
  assert.match(a.notes, /unverified/);
});

// ------------------------------------------------------------------ reports
test("reports: built from stored analyses, escaped, caveated; CSV neutralises formulas and separates classes", async () => {
  const { US } = await world();
  const biz = US.business.create({ name: "<script>x</script> Cafe", mode: "planned", typeId: "specialty_cafe", budget: { intent: "rent", mode: "range", min: 1500, max: 2500 } }).business;
  const s = US.sites.create({ businessId: biz.id, name: "=HYPERLINK(\"evil\")", ...BKK1, rent: 2200 }).site;
  US.sites.addPoint(s.id, "pro", "<img src=x onerror=alert(1)>");
  US.sites.setDecision(s.id, "chosen", "Best balance");
  US.sites.create({ businessId: biz.id, name: "Toul Kork block", ...TK, rent: 3000 });
  const r = US.reports.build(biz.id, { ownerName: "Sam" });
  assert.equal(r.sites.length, 2); assert.ok(r.sites[0].site.analysis.score >= r.sites[1].site.analysis.score, "ranked by score");
  const html = US.reports.html(r);
  assert.ok(!/<script>x|<img src=x/.test(html), "user text is escaped in the report");
  assert.match(html, /not a forecast or a probability of success/); assert.match(html, /ODbL/); assert.match(html, /where2open-5f-v1/); assert.match(html, /Decision: chosen/);
  assert.ok(html.startsWith("<!doctype html>") && /<style>/.test(html), "self-contained file");
  const csv = US.reports.csv(r).split("\r\n");
  assert.equal(csv.length, 3);
  assert.match(csv[0], /score_calculated/); assert.match(csv[0], /price_entered/);
  assert.ok(csv.join("").includes("\"'=HYPERLINK"), "formula injection is neutralised");
  assert.equal(US.reports.build("nope"), null);
  assert.equal(US.reports.build(biz.id, { siteIds: [s.id] }).sites.length, 1);
});

test("sites.toggleCompare honours a plan cap", async () => {
  const { US } = await world();
  const biz = US.business.create({ name: "Cafe", mode: "planned", typeId: "specialty_cafe", budget: { intent: "explore" } }).business;
  const ids = [0, 1, 2].map((i) => US.sites.create({ businessId: biz.id, name: "S" + i, lat: 11.55 + i * 0.01, lng: 104.92 }).site.id);
  assert.equal(US.sites.toggleCompare(ids[0], 2).ok, true); assert.equal(US.sites.toggleCompare(ids[1], 2).ok, true);
  const r = US.sites.toggleCompare(ids[2], 2); assert.equal(r.ok, false); assert.equal(r.limit, 2); assert.match(r.error, /up to 2/);
});
