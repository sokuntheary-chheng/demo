/* UrbanScope foundation — entity schemas, budget model, criteria.
 *
 * Pure functions + definitions. Entities are plain objects stored through US.storage.repo().
 * Each entity declares its data CLASS (see provenance.js):
 *   user       -> typed by a person
 *   calculated -> produced by the system; must store inputs + model version (immutable snapshot)
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var num = function (v) { return US.util.num(v); };

  var BUDGET_INTENTS = ["rent", "buy", "explore"];
  var BUDGET_MODES = ["cap", "range", "exact", "flex", "none"];
  var PROJECT_STATUS = ["draft", "researching", "shortlisted", "decided", "archived"];
  var SITE_STATUS = ["new", "visiting", "negotiating", "rejected", "chosen"];
  var BUSINESS_MODE = ["planned", "existing"];   // "find a location" vs "analyze existing"

  /** Entity catalogue: name -> { cls, required[] }. */
  var ENTITIES = {
    business:       { cls: "user",       required: ["name", "typeId", "mode"] },
    businessType:   { cls: "user",       required: ["label", "parentCat"] },
    project:        { cls: "user",       required: ["businessId", "name"] },
    site:           { cls: "user",       required: ["businessId", "lat", "lng"] },
    analysis:       { cls: "calculated", required: ["siteId", "modelVersion", "radius", "factors"] },
    note:           { cls: "user",       required: ["parentId", "text"] },
    reminder:       { cls: "user",       required: ["text", "dueAt"] },
    visit:          { cls: "user",       required: ["siteId", "visitedAt"] },
    competitor:     { cls: "user",       required: ["businessId", "name"] },
    competitorObs:  { cls: "user",       required: ["competitorId", "observedAt"] },
    checklistItem:  { cls: "user",       required: ["businessId", "text"] },
    scenario:       { cls: "user",       required: ["businessId", "name", "assumptions"] },
    listing:        { cls: "user",       required: ["title", "intent", "lat", "lng", "price"] },
    workspace:      { cls: "user",       required: ["name"] },
    membership:     { cls: "user",       required: ["workspaceId", "userId", "role"] },
    subscription:   { cls: "user",       required: ["workspaceId", "planId", "status"] }
  };

  /** Normalise any budget input into one canonical shape. Never invents a number. */
  function normalizeBudget(b) {
    b = b || {};
    var intent = BUDGET_INTENTS.indexOf(b.intent) >= 0 ? b.intent : "rent";
    var mode = BUDGET_MODES.indexOf(b.mode) >= 0 ? b.mode : (intent === "explore" ? "none" : "cap");
    var min = num(b.min), max = num(b.max), flexPct = num(b.flexPct);
    if (min !== null && min < 0) min = null;
    if (max !== null && max < 0) max = null;
    if (mode === "range" && min !== null && max !== null && min > max) { var t = min; min = max; max = t; }
    if (mode === "exact") { var v = max !== null ? max : min; min = v; max = v; }
    if (mode === "cap") min = null;
    if (mode === "flex") { min = null; flexPct = flexPct === null ? 10 : US.util.clamp(flexPct, 0, 50); }
    else flexPct = null;
    if (mode === "none" || intent === "explore") { mode = "none"; min = null; max = null; flexPct = null; }
    return {
      intent: intent, mode: mode, min: min, max: max, flexPct: flexPct,
      basis: b.basis === "sqm" ? "sqm" : (intent === "buy" ? "total" : "month"),
      currency: "USD"
    };
  }

  /** Does a price satisfy the budget?  -> { status, note }  (status never guessed when unknown). */
  function budgetVerdict(budget, price) {
    var b = normalizeBudget(budget), p = num(price);
    if (b.mode === "none") return { status: "none", note: "No budget requirement set." };
    if (p === null) return { status: "unknown", note: "No price available for this site." };
    if (b.mode === "cap") {
      return p <= b.max ? { status: "within", note: "Within your cap." }
        : { status: "over", note: "Over your cap by " + Math.round(p - b.max) + "." };
    }
    if (b.mode === "range") {
      if (p < b.min) return { status: "under", note: "Below your minimum — check why it is cheap." };
      return p <= b.max ? { status: "within", note: "Inside your range." }
        : { status: "over", note: "Over your range by " + Math.round(p - b.max) + "." };
    }
    if (b.mode === "exact") {
      var off = Math.abs(p - b.max) / (b.max || 1);
      return off <= 0.05 ? { status: "within", note: "Within 5% of your target." }
        : { status: p > b.max ? "over" : "under", note: "Differs from your target by " + Math.round(off * 100) + "%." };
    }
    // flex: cap with a stretch tolerance
    if (p <= b.max) return { status: "within", note: "Within your cap." };
    var stretchMax = b.max * (1 + b.flexPct / 100);
    return p <= stretchMax ? { status: "stretch", note: "Above your cap but inside your " + b.flexPct + "% stretch." }
      : { status: "over", note: "Beyond your stretch limit." };
  }

  // ---- criteria: every preference is a hard "must" or a ranking "prefer" ----
  var CRITERION_KINDS = {
    budget: [], area: ["minSqm", "maxSqm"], property_type: ["types"], floor: ["ground"],
    parking: ["need"], khan_include: ["khans"], khan_exclude: ["khans"],
    near_poi: ["sub", "maxM"], away_from: ["sub", "minM"], near_landmark: ["lat", "lng", "name", "maxM"]
  };
  function normalizeCriterion(c) {
    c = c || {};
    if (!CRITERION_KINDS[c.kind]) return { ok: false, error: "Unknown criterion: " + c.kind };
    var out = { id: c.id || US.util.uid("crit"), kind: c.kind, strength: c.strength === "must" ? "must" : "prefer", params: {} };
    CRITERION_KINDS[c.kind].forEach(function (k) { if (c.params && c.params[k] !== undefined) out.params[k] = c.params[k]; });
    if (c.kind === "near_poi" || c.kind === "near_landmark") {
      var m = num(out.params.maxM);
      if (m === null || m <= 0) return { ok: false, error: "Maximum distance must be a positive number of metres." };
      out.params.maxM = m;
    }
    if (c.kind === "away_from") {
      var mm = num(out.params.minM);
      if (mm === null || mm < 0) return { ok: false, error: "Minimum distance must be zero or more." };
      out.params.minM = mm;
    }
    if (c.kind === "area") {
      var lo = num(out.params.minSqm), hi = num(out.params.maxSqm);
      if (lo !== null && hi !== null && lo > hi) { out.params.minSqm = hi; out.params.maxSqm = lo; }
    }
    return { ok: true, criterion: out };
  }

  /** Create a stamped entity of a known kind. Throws on unknown kind; returns {ok,errors} via validate(). */
  function make(kind, props) {
    var def = ENTITIES[kind];
    if (!def) throw new Error("Unknown entity: " + kind);
    var e = Object.assign({}, props || {});
    e.kind = kind;
    e.cls = def.cls;
    e.id = e.id || US.util.uid(kind);
    e.schema = US.storage ? US.storage.SCHEMA_VERSION : 1;
    return e;
  }
  function validate(entity) {
    var def = ENTITIES[entity && entity.kind];
    if (!def) return { ok: false, errors: ["Unknown entity kind."] };
    var errors = [];
    def.required.forEach(function (f) {
      var v = entity[f];
      if (v === undefined || v === null || v === "") errors.push("Missing " + f + ".");
    });
    if (entity.kind === "project" && entity.status && PROJECT_STATUS.indexOf(entity.status) < 0) errors.push("Bad project status.");
    if (entity.kind === "site" && entity.status && SITE_STATUS.indexOf(entity.status) < 0) errors.push("Bad site status.");
    if (entity.kind === "business" && BUSINESS_MODE.indexOf(entity.mode) < 0) errors.push("Bad business mode.");
    if ((entity.kind === "site" || entity.kind === "listing")) {
      var la = num(entity.lat), ln = num(entity.lng);
      if (la === null || ln === null || la < 11.3 || la > 11.8 || ln < 104.6 || ln > 105.2) {
        errors.push("Coordinates must be inside the Phnom Penh area.");
      }
    }
    return { ok: errors.length === 0, errors: errors };
  }

  US.schema = {
    ENTITIES: ENTITIES, PROJECT_STATUS: PROJECT_STATUS, SITE_STATUS: SITE_STATUS, BUSINESS_MODE: BUSINESS_MODE,
    BUDGET_INTENTS: BUDGET_INTENTS, BUDGET_MODES: BUDGET_MODES, CRITERION_KINDS: CRITERION_KINDS,
    normalizeBudget: normalizeBudget, budgetVerdict: budgetVerdict, normalizeCriterion: normalizeCriterion,
    make: make, validate: validate
  };
})(typeof window !== "undefined" ? window : globalThis);
