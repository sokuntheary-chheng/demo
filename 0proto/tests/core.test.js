"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFoundation } = require("./helpers");

// ---------------------------------------------------------------- storage
test("storage: two accounts in one browser never see each other's data", () => {
  const US = loadFoundation();
  US.storage.set("userEmail", "a@example.com");
  US.storage.set("userBusinesses", "[\"A-data\"]");
  US.storage.set("userEmail", "b@example.com");
  assert.equal(US.storage.get("userBusinesses", null), null, "B must not see A's businesses");
  US.storage.set("userBusinesses", "[\"B-data\"]");
  US.storage.set("userEmail", "a@example.com");
  assert.equal(US.storage.get("userBusinesses", null), "[\"A-data\"]");
});

test("storage: sign-out keeps the user's data for next sign-in; guest is separate", () => {
  const US = loadFoundation();
  US.storage.set("userEmail", "a@example.com");
  US.storage.set("urbanProfile", "{\"x\":1}");
  US.storage.remove("userEmail");
  assert.equal(US.session.current().signedIn, false);
  assert.equal(US.storage.get("urbanProfile", null), null, "guest namespace is empty");
  US.storage.set("userEmail", "a@example.com");
  assert.equal(US.storage.get("urbanProfile", null), "{\"x\":1}");
});

test("storage: legacy un-namespaced keys migrate once, are not lost", () => {
  const US = loadFoundation();
  localStorage.setItem("userEmail", "a@example.com");
  localStorage.setItem("urbanProfile", "{\"concept\":\"Specialty Café\"}");
  localStorage.setItem("userBusinesses", "[1]");
  const r = US.storage.migrateLegacy();
  assert.equal(r.moved, 2);
  assert.equal(localStorage.getItem("urbanProfile"), null, "old key removed");
  assert.equal(US.storage.get("urbanProfile", null), "{\"concept\":\"Specialty Café\"}");
  assert.equal(US.storage.migrateLegacy().moved, 0, "second run is a no-op");
});

test("storage: export then import round-trips; foreign files are rejected", () => {
  const US = loadFoundation();
  US.storage.set("userEmail", "a@example.com");
  US.storage.set("urbanProjects", "[{\"id\":\"p1\"}]");
  const dump = US.storage.exportAll();
  assert.equal(dump.app, "where2open");
  US.storage.set("userEmail", "b@example.com");
  assert.equal(US.storage.importAll(dump).ok, true);
  assert.equal(US.storage.get("urbanProjects", null), "[{\"id\":\"p1\"}]");
  assert.equal(US.storage.importAll({ app: "other", data: {} }).ok, false);
  assert.equal(US.storage.importAll({ app: "urbanscope", schema: 999, data: {} }).ok, false);
  assert.equal(US.storage.importAll({ app: "urbanscope", schema: dump.schema, data: {} }).ok, true, "exports made before the rename still import");
});

test("storage: falls back to memory when localStorage throws", () => {
  const US = loadFoundation();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); },
      removeItem() { throw new Error("blocked"); }, length: 0, key() { return null; } },
  });
  US.storage.set("urbanProfile", "x");
  assert.equal(US.storage.get("urbanProfile", null), "x");
  assert.equal(US.storage.isPersistent(), false);
});

test("repo: stamps owner, bumps rev, soft-deletes, isolates owners", () => {
  const US = loadFoundation();
  US.storage.set("userEmail", "a@example.com");
  const r = US.storage.repo("project");
  const p = r.put({ name: "P1" });
  assert.ok(p.id && p.ownerId === "a@example.com" && p.rev === 1);
  p.name = "P1b"; r.put(p);
  assert.equal(r.get(p.id).rev, 2);
  assert.equal(r.count(), 1);
  US.storage.set("userEmail", "b@example.com");
  assert.equal(US.storage.repo("project").count(), 0, "B sees none of A's projects");
  US.storage.set("userEmail", "a@example.com");
  assert.equal(r.remove(p.id), true);
  assert.equal(r.count(), 0);
});

// ---------------------------------------------------------------- budget / criteria
test("budget: every mode normalises and judges prices without guessing", () => {
  const { schema } = loadFoundation();
  const cap = schema.normalizeBudget({ mode: "cap", max: 2500, min: 100 });
  assert.equal(cap.min, null);
  assert.equal(schema.budgetVerdict(cap, 2400).status, "within");
  assert.equal(schema.budgetVerdict(cap, 2600).status, "over");
  const range = schema.normalizeBudget({ mode: "range", min: 3000, max: 1500 });
  assert.deepEqual([range.min, range.max], [1500, 3000], "reversed range is swapped");
  assert.equal(schema.budgetVerdict(range, 1000).status, "under");
  assert.equal(schema.budgetVerdict(range, 2000).status, "within");
  const flex = schema.normalizeBudget({ mode: "flex", max: 2000, flexPct: 15 });
  assert.equal(schema.budgetVerdict(flex, 2250).status, "stretch");
  assert.equal(schema.budgetVerdict(flex, 2400).status, "over");
  const exact = schema.normalizeBudget({ mode: "exact", max: 2000 });
  assert.equal(schema.budgetVerdict(exact, 2050).status, "within");
  assert.equal(schema.budgetVerdict(exact, 2500).status, "over");
  assert.equal(schema.budgetVerdict(schema.normalizeBudget({ intent: "explore" }), 99999).status, "none");
  assert.equal(schema.budgetVerdict(cap, null).status, "unknown", "missing price is unknown, not 0");
  assert.equal(schema.normalizeBudget({ intent: "buy", mode: "cap", max: 1e5 }).basis, "total");
});

test("criteria: validates distances, keeps must/prefer", () => {
  const { schema } = loadFoundation();
  assert.equal(schema.normalizeCriterion({ kind: "nope" }).ok, false);
  assert.equal(schema.normalizeCriterion({ kind: "near_poi", params: { sub: "university", maxM: -5 } }).ok, false);
  const ok = schema.normalizeCriterion({ kind: "near_poi", strength: "must", params: { sub: "university", maxM: "1000" } });
  assert.equal(ok.ok, true);
  assert.equal(ok.criterion.params.maxM, 1000);
  assert.equal(ok.criterion.strength, "must");
  assert.equal(schema.normalizeCriterion({ kind: "area", params: { minSqm: 200, maxSqm: 50 } }).criterion.params.minSqm, 50);
});

test("schema: validate catches missing fields and out-of-city coordinates", () => {
  const { schema } = loadFoundation();
  assert.equal(schema.validate(schema.make("business", { name: "X" })).ok, false);
  const site = schema.make("site", { businessId: "b", lat: 48.85, lng: 2.35 });
  assert.match(schema.validate(site).errors.join(" "), /Phnom Penh/);
  assert.equal(schema.validate(schema.make("site", { businessId: "b", lat: 11.55, lng: 104.92 })).ok, true);
  assert.equal(schema.make("analysis", {}).cls, "calculated");
  assert.equal(schema.make("note", {}).cls, "user");
});

// ---------------------------------------------------------------- provenance
test("provenance: missing stays missing, badge carries text and escapes", () => {
  const { prov } = loadFoundation();
  const m = prov.tag(NaN, { cls: "open" });
  assert.equal(m.v, null);
  assert.equal(m.mode, "missing");
  assert.equal(prov.show(m), "No data");
  assert.equal(prov.tag(0, { cls: "open", mode: "bundled" }).v, 0, "a real zero is kept as zero");
  const html = prov.badge(prov.tag(5, { cls: "open", source: "<img onerror=x>" }));
  assert.ok(!html.includes("<img"), "source is escaped");
  assert.match(html, /Open/);
});

// ---------------------------------------------------------------- types
test("types: custom type is created, labelled generic, duplicates and empties rejected", () => {
  const US = loadFoundation({ data: ["taxonomy"] });
  US.open.build("taxonomy");
  US.storage.set("userEmail", "a@example.com");
  assert.equal(US.types.fromLegacy("Specialty Café"), "specialty_cafe");
  const bad = US.types.createCustom({ label: "", parentCat: "food", competitorSubs: [] });
  assert.equal(bad.ok, false);
  const t = US.types.createCustom({ label: "Board-game Café", parentCat: "food",
    competitorSubs: ["cafe", "not_a_real_sub"], driverSubs: ["university"] });
  assert.equal(t.ok, true);
  assert.deepEqual(t.type.competitorSubs, ["cafe"], "unknown sub ids are dropped");
  assert.match(US.types.modelNote(US.types.get(t.type.id)), /generic model/);
  assert.match(US.types.modelNote(US.types.get("specialty_cafe")), /Built-in/);
  assert.equal(US.types.createCustom({ label: "board-game café", parentCat: "food", competitorSubs: ["cafe"] }).ok, false);
  assert.ok(US.types.all().length > US.types.BUILTIN.length);
});

test("types: every builtin references real taxonomy subs", () => {
  const US = loadFoundation({ data: ["taxonomy"] });
  US.open.build("taxonomy");
  const subs = new Set(US.open.taxonomy().subs.map((s) => s.id));
  for (const t of US.types.BUILTIN) {
    for (const s of t.competitorSubs.concat(t.driverSubs)) assert.ok(subs.has(s), `${t.id} -> unknown sub ${s}`);
  }
});

// ---------------------------------------------------------------- geo
test("geo: haversine, segment distance, polygon containment", () => {
  const { geo } = loadFoundation();
  const d = geo.haversine(11.55, 104.92, 11.56, 104.92);
  assert.ok(Math.abs(d - 1111) < 15, "0.01 deg lat is ~1.11 km, got " + d);
  assert.ok(Math.abs(geo.pointSegmentM(11.5500, 104.9200, 11.5495, 104.9100, 11.5495, 104.9300) - 55) < 3);
  const sq = { type: "Polygon", coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]] };
  assert.equal(geo.inGeometry(2, 2, sq), true);
  assert.equal(geo.inGeometry(5, 5, sq), false, "inside the hole");
  assert.equal(geo.inGeometry(20, 2, sq), false);
  const idx = new geo.PointIndex([{ lat: 11.55, lng: 104.92 }, { lat: 11.56, lng: 104.92 }], 0.005);
  assert.equal(idx.within(11.55, 104.92, 500).length, 1);
  assert.equal(idx.within(11.55, 104.92, 1500).length, 2);
});
