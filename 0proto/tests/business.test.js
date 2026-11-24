"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFoundation } = require("./helpers");

function signedIn(email = "owner@example.com") {
  const US = loadFoundation();
  US.storage.set("userEmail", email);
  return US;
}
const good = (over = {}) => Object.assign({
  name: "Green Lantern Café", mode: "planned", typeId: "specialty_cafe",
  budget: { intent: "rent", mode: "cap", max: 2500 }, traffic: 4, competition: 3, parking: "moderate",
}, over);

// ---------------------------------------------------------------- auth
test("auth: password rules, register, wrong password, correct password", async () => {
  const US = loadFoundation();
  assert.equal((await US.auth.register({ email: "bad", name: "Ann", password: "longenough1" })).field, "email");
  assert.equal((await US.auth.register({ email: "a@x.com", name: "A", password: "longenough1" })).field, "name");
  assert.equal((await US.auth.register({ email: "a@x.com", name: "Ann", password: "short" })).field, "password");
  assert.equal((await US.auth.register({ email: "a@x.com", name: "Ann", password: "aaaaaaaaaa" })).field, "password");
  assert.equal((await US.auth.register({ email: "a@x.com", name: "Ann", password: "longenough1", confirm: "different1" })).field, "confirm");
  const ok = await US.auth.register({ email: "a@x.com", name: "Ann", password: "longenough1", confirm: "longenough1" });
  assert.equal(ok.ok, true);
  assert.equal((await US.auth.register({ email: "A@X.com", name: "Ann", password: "longenough1" })).ok, false, "duplicate email (case-insensitive)");
  const bad = await US.auth.login({ email: "a@x.com", password: "wrongpassword" });
  assert.equal(bad.ok, false); assert.equal(bad.field, "password");
  const good1 = await US.auth.login({ email: "a@x.com", password: "longenough1" });
  assert.equal(good1.ok, true); assert.equal(good1.name, "Ann");
});

test("auth: the stored credential never contains the password", async () => {
  const US = loadFoundation();
  await US.auth.register({ email: "a@x.com", name: "Ann", password: "SuperSecret99" });
  const raw = JSON.stringify([...localStorage._map.values()]);
  assert.ok(!raw.includes("SuperSecret99"));
});

test("auth: unknown email is told to create an account; 5 wrong tries lock the account briefly", async () => {
  const US = loadFoundation();
  const unknown = await US.auth.login({ email: "nobody@x.com", password: "whatever123" });
  assert.equal(unknown.noAccount, true);
  await US.auth.register({ email: "a@x.com", name: "Ann", password: "longenough1" });
  for (let i = 0; i < 5; i++) await US.auth.login({ email: "a@x.com", password: "nope-nope-" + i });
  const locked = await US.auth.login({ email: "a@x.com", password: "longenough1" });
  assert.equal(locked.ok, false);
  assert.match(locked.error, /Too many attempts/);
});

test("auth: a legacy account (data, no password) is claimed by choosing a password at first sign-in", async () => {
  const US = loadFoundation();
  localStorage.setItem("us:old@x.com:userBusinesses", "[]");
  assert.equal(US.auth.isLegacyAccount("old@x.com"), true);
  const weak = await US.auth.login({ email: "old@x.com", password: "short" });
  assert.equal(weak.ok, false); assert.equal(weak.setup, true);
  assert.equal((await US.auth.login({ email: "old@x.com", password: "newpassword1" })).ok, true);
  assert.equal(US.auth.isLegacyAccount("old@x.com"), false);
  assert.equal((await US.auth.login({ email: "old@x.com", password: "otherpassword" })).ok, false);
});

// ---------------------------------------------------------------- business
test("business: create, list, isolation between users", () => {
  let US = signedIn("a@x.com");
  assert.equal(US.business.create(good()).ok, true);
  assert.equal(US.business.list().length, 1);
  US.storage.set("userEmail", "b@x.com");
  assert.equal(US.business.list().length, 0, "another user sees none of A's businesses");
});

test("business: new accounts start empty (no sample business seeded)", () => {
  const US = signedIn();
  assert.equal(US.business.list().length, 0);
  assert.equal(US.business.getActiveId(), null);
});

test("business: validation names the field; duplicates rejected case-insensitively", () => {
  const US = signedIn();
  const r = US.business.create(good({ name: " ", typeId: "nope", mode: "x" }));
  assert.equal(r.ok, false);
  assert.ok(r.errors.name && r.errors.typeId && r.errors.mode);
  assert.equal(US.business.create(good()).ok, true);
  assert.ok(US.business.create(good({ name: "green lantern café" })).errors.name);
});

test("business: budget modes validate and describe themselves without inventing numbers", () => {
  const US = signedIn();
  const mk = (budget) => US.business.validate(good({ budget }));
  assert.ok(mk({ intent: "rent", mode: "cap" }).errors.budget, "cap without an amount");
  assert.ok(mk({ intent: "rent", mode: "range", max: 3000 }).errors.budget, "range missing min");
  assert.ok(mk({ intent: "rent", mode: "exact", max: 0 }).errors.budget, "zero is not an amount");
  assert.equal(mk({ intent: "explore" }).ok, true, "exploring needs no budget");
  assert.equal(US.business.describeBudget({ intent: "rent", mode: "cap", max: 2500 }), "Up to $2,500 / month");
  assert.equal(US.business.describeBudget({ intent: "rent", mode: "range", min: 1500, max: 2500 }), "$1,500 – $2,500 / month");
  assert.equal(US.business.describeBudget({ intent: "rent", mode: "range", min: 2500, max: 1500 }), "$1,500 – $2,500 / month", "reversed range is swapped");
  assert.equal(US.business.describeBudget({ intent: "buy", mode: "cap", max: 300000 }), "Up to $300,000");
  assert.equal(US.business.describeBudget({ intent: "explore" }), "No budget yet — exploring");
  assert.match(US.business.describeBudget({ intent: "rent", mode: "flex", max: 2000, flexPct: 10 }), /stretch 10% to \$2,200/);
});

test("business: custom type can back a business, is labelled generic, and maps to a scoring proxy", () => {
  const US = signedIn();
  const t = US.types.createCustom({ label: "Pet Grooming", parentCat: "personal_care", competitorSubs: ["beauty_salon"], driverSubs: ["apartment"] });
  assert.equal(t.ok, true);
  const r = US.business.create(good({ name: "Paws", typeId: t.type.id }));
  assert.equal(r.ok, true);
  const legacy = US.business.toLegacy(r.business);
  assert.equal(legacy.conceptLabel, "Pet Grooming");
  assert.ok(["Specialty Café", "Fast-Casual Dining", "Boutique Retail", "Co-working & Studio"].includes(legacy.concept));
  assert.match(US.business.scoringNote(r.business), /closest built-in model/);
  assert.equal(US.business.scoringNote(US.business.create(good({ name: "Cafe Two" })).business), "", "tuned types need no caveat");
});

test("business: toLegacy never returns null budgets (exploring => effectively uncapped)", () => {
  const US = signedIn();
  const r = US.business.create(good({ name: "Idea", mode: "planned", budget: { intent: "explore" } }));
  assert.equal(r.ok, true);
  assert.equal(typeof US.business.toLegacy(r.business).maxBudget, "number");
});

test("business: update re-validates; remove clears the active business", () => {
  const US = signedIn();
  const a = US.business.create(good()).business;
  const b = US.business.create(good({ name: "Second" })).business;
  assert.equal(US.business.update(a.id, { name: "Second" }).ok, false, "rename into a duplicate");
  assert.equal(US.business.update(a.id, { traffic: 5 }).business.traffic, 5);
  US.business.setActive(b.id);
  assert.equal(US.business.getActiveId(), b.id);
  US.business.remove(b.id);
  assert.equal(US.business.getActiveId(), a.id, "falls back to the remaining business");
});

test("business: legacy userBusinesses list migrates exactly once", () => {
  const US = signedIn();
  US.storage.set("userBusinesses", JSON.stringify([
    { id: "biz-1", name: "Old Café", concept: "Specialty Café", maxBudget: 2200, trafficWeight: 5, lowCompWeight: 2, parkingNeed: "limited", createdAt: "2026-01-01T00:00:00.000Z" },
  ]));
  assert.equal(US.business.migrateLegacy(), 1);
  assert.equal(US.business.migrateLegacy(), 0, "second run imports nothing");
  const l = US.business.list();
  assert.equal(l.length, 1);
  assert.equal(l[0].typeId, "specialty_cafe");
  assert.equal(l[0].budget.max, 2200);
  assert.equal(l[0].traffic, 5);
});
