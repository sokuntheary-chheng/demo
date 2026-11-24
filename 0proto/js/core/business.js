/* UrbanScope — business profiles (the user's ventures).
 *
 * A business is USER-class data. It stores what the person told us: type, mode, budget, area,
 * priorities and hard/soft criteria. It never stores scores (those are calculated, per site).
 *
 * Also provides toLegacy(): a projection onto the fields the older scoring/UI code still reads,
 * so nothing breaks while Phase C moves scoring onto real data.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var num = function (v) { return US.util.num(v); };

  var PARKING = ["limited", "moderate", "extensive"];
  var ACTIVE_KEY = "activeBusinessId";
  var MIGRATED_KEY = "businessMigratedFromLegacy";

  function repo() { return US.storage.repo("business"); }

  function money(n) { return "$" + Math.round(n).toLocaleString("en-US"); }

  /** Plain-language budget, never inventing a number. */
  function describeBudget(budget) {
    var b = US.schema.normalizeBudget(budget);
    var unit = b.intent === "buy" ? "" : (b.basis === "sqm" ? " / m² / month" : " / month");
    if (b.mode === "none") return b.intent === "explore" ? "No budget yet — exploring" : "No budget limit";
    if (b.mode === "cap") return "Up to " + money(b.max) + unit;
    if (b.mode === "range") return money(b.min) + " – " + money(b.max) + unit;
    if (b.mode === "exact") return "Around " + money(b.max) + unit;
    return "Up to " + money(b.max) + unit + " (can stretch " + b.flexPct + "% to " + money(b.max * (1 + b.flexPct / 100)) + ")";
  }

  /** Validate a draft from the wizard. Returns { ok, errors:{field:message}, clean }. */
  function validate(draft, opts) {
    draft = draft || {}; opts = opts || {};
    var errors = {}, clean = {};
    var name = String(draft.name || "").trim();
    if (name.length < 2) errors.name = "Give your business a name (at least 2 characters).";
    else if (name.length > 60) errors.name = "Name is too long (60 max).";
    else {
      var dupe = repo().list(function (e) { return e.id !== opts.ignoreId && String(e.name).toLowerCase() === name.toLowerCase(); });
      if (dupe.length) errors.name = "You already have a business with this name.";
    }
    clean.name = name;

    clean.mode = US.schema.BUSINESS_MODE.indexOf(draft.mode) >= 0 ? draft.mode : null;
    if (!clean.mode) errors.mode = "Choose whether you are planning a new business or analysing an existing one.";

    var type = draft.typeId ? US.types.get(draft.typeId) : null;
    if (!type) errors.typeId = "Choose a business type, or create your own.";
    clean.typeId = type ? type.id : null;

    var b = US.schema.normalizeBudget(draft.budget);
    if (b.mode === "cap" || b.mode === "exact" || b.mode === "flex") {
      if (b.max === null || b.max <= 0) errors.budget = "Enter an amount greater than zero.";
    } else if (b.mode === "range") {
      if (b.min === null || b.max === null || b.max <= 0) errors.budget = "Enter both a minimum and a maximum.";
      else if (b.min <= 0) errors.budget = "The minimum must be greater than zero.";
    }
    clean.budget = b;

    var area = draft.areaSqm || {}, lo = num(area.min), hi = num(area.max);
    if ((lo !== null && lo <= 0) || (hi !== null && hi <= 0)) errors.area = "Floor area must be greater than zero.";
    else if (lo !== null && hi !== null && lo > hi) { var t = lo; lo = hi; hi = t; }
    clean.areaSqm = { min: lo, max: hi };

    var tr = num(draft.traffic), co = num(draft.competition);
    clean.traffic = US.util.clamp(tr === null ? 3 : Math.round(tr), 1, 5);
    clean.competition = US.util.clamp(co === null ? 3 : Math.round(co), 1, 5);
    clean.parking = PARKING.indexOf(draft.parking) >= 0 ? draft.parking : "moderate";

    clean.criteria = [];
    (draft.criteria || []).forEach(function (c) {
      var r = US.schema.normalizeCriterion(c);
      if (r.ok) clean.criteria.push(r.criterion);
      else { errors.criteria = r.error; }
    });
    clean.notes = String(draft.notes || "").slice(0, 500);
    return { ok: Object.keys(errors).length === 0, errors: errors, clean: clean };
  }

  function create(draft) {
    var v = validate(draft);
    if (!v.ok) return { ok: false, errors: v.errors };
    var biz = US.schema.make("business", Object.assign({ status: "active" }, v.clean));
    var chk = US.schema.validate(biz);
    if (!chk.ok) return { ok: false, errors: { _: chk.errors.join(" ") } };
    repo().put(biz);
    return { ok: true, business: biz };
  }

  function update(id, patch) {
    var cur = repo().get(id);
    if (!cur) return { ok: false, errors: { _: "Business not found." } };
    var v = validate(Object.assign({}, cur, patch), { ignoreId: id });
    if (!v.ok) return { ok: false, errors: v.errors };
    var next = Object.assign({}, cur, v.clean);
    repo().put(next);
    return { ok: true, business: next };
  }

  function remove(id) {
    var ok = repo().remove(id);
    if (ok && getActiveId() === id) setActive(null);
    return ok;
  }

  function list() { return repo().list().sort(function (a, b) { return String(a.createdAt) < String(b.createdAt) ? -1 : 1; }); }
  function get(id) { return repo().get(id); }

  function getActiveId() {
    var id = US.storage.get(ACTIVE_KEY, null);
    if (id && get(id)) return id;
    var first = list()[0];
    return first ? first.id : null;
  }
  function setActive(id) { if (id) US.storage.set(ACTIVE_KEY, id); else US.storage.remove(ACTIVE_KEY); }

  // ---- projection for the pre-Phase-C scoring code -------------------------------------------
  // Sample-site scoring only knows 4 concepts. Until Phase C scores any point from real data, each
  // type is mapped to its closest sample concept. The mapping is shown to the user (scoringNote).
  var LEGACY_OF = { specialty_cafe: "Specialty Café", fast_casual: "Fast-Casual Dining", boutique: "Boutique Retail", coworking: "Co-working & Studio" };
  var PROXY_BY_CAT = { food: "Fast-Casual Dining", retail: "Boutique Retail", personal_care: "Boutique Retail",
    professional: "Co-working & Studio", health: "Boutique Retail", hospitality: "Co-working & Studio" };

  function scoringConcept(type) {
    if (!type) return "Specialty Café";
    if (LEGACY_OF[type.id]) return LEGACY_OF[type.id];
    if (type.parentCat === "food" && (type.competitorSubs || []).indexOf("cafe") >= 0) return "Specialty Café";
    return PROXY_BY_CAT[type.parentCat] || "Specialty Café";
  }
  function scoringNote(biz) {
    var type = US.types.get(biz.typeId);
    if (!type) return "";
    var c = scoringConcept(type);
    return LEGACY_OF[type.id] ? "" : "Sample-site scores use the closest built-in model (" + c + ") until real-data scoring arrives.";
  }

  function toLegacy(biz) {
    var type = US.types.get(biz.typeId);
    var b = US.schema.normalizeBudget(biz.budget);
    return {
      id: biz.id, name: biz.name,
      concept: scoringConcept(type), conceptLabel: type ? type.label : "Unknown type",
      maxBudget: b.max !== null ? b.max : 99999,
      trafficWeight: biz.traffic, lowCompWeight: biz.competition, parkingNeed: biz.parking,
      createdAt: biz.createdAt, typeId: biz.typeId, mode: biz.mode, budget: b
    };
  }

  /** One-time import of the previous "userBusinesses" JSON list into the repository. */
  function migrateLegacy() {
    if (US.storage.get(MIGRATED_KEY, null)) return 0;
    var n = 0, raw = US.storage.get("userBusinesses", null);
    US.storage.set(MIGRATED_KEY, "1");
    if (!raw) return 0;
    var arr; try { arr = JSON.parse(raw); } catch (e) { return 0; }
    if (!Array.isArray(arr)) return 0;
    arr.forEach(function (o) {
      if (!o || !o.name) return;
      var typeId = US.types.fromLegacy(o.concept) || "specialty_cafe";
      var r = create({
        name: o.name, mode: "planned", typeId: typeId,
        budget: { intent: "rent", mode: "cap", max: num(o.maxBudget) || 2500 },
        traffic: o.trafficWeight, competition: o.lowCompWeight, parking: o.parkingNeed
      });
      if (r.ok) {
        if (o.createdAt) { r.business.createdAt = o.createdAt; repo().put(r.business); }
        if (o.id && US.storage.get(ACTIVE_KEY, null) === o.id) setActive(r.business.id);
        n++;
      }
    });
    return n;
  }

  US.business = {
    PARKING: PARKING, repo: repo, validate: validate, create: create, update: update, remove: remove,
    list: list, get: get, getActiveId: getActiveId, setActive: setActive,
    describeBudget: describeBudget, toLegacy: toLegacy, scoringConcept: scoringConcept, scoringNote: scoringNote,
    migrateLegacy: migrateLegacy
  };
})(typeof window !== "undefined" ? window : globalThis);
