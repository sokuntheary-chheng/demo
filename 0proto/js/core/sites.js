/* Where2Open — candidate sites a business is considering.
 *
 * A site keeps the three data classes apart on purpose:
 *   user fields        name, rent, floor area, status, notes, pros, cons, decision    (typed by the person)
 *   site.analysis      the calculated snapshot (model + data versions, factors, score)  (system-calculated)
 *   open data          never copied in wholesale; the analysis records what it used and when
 * Analyses are snapshots: they do not silently change. When the model or data changes they are flagged
 * stale and the person re-runs them.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var num = function (v) { return US.util.num(v); };
  var MAX_COMPARE = 4, MIN_COMPARE = 2;
  var DUPLICATE_M = 40;

  function repo() { return US.storage.repo("site"); }
  function cmpKey(bizId) { return "compare:" + bizId; }

  function list(businessId) {
    return repo().list(function (s) { return !businessId || s.businessId === businessId; })
      .sort(function (a, b) { return String(b.createdAt) < String(a.createdAt) ? -1 : 1; });
  }
  function get(id) { return repo().get(id); }

  function analyse(business, lat, lng, radius) {
    return US.scoring.analyze({ lat: lat, lng: lng, radius: radius, business: business });
  }

  function create(input) {
    input = input || {};
    var biz = US.business.get(input.businessId);
    if (!biz) return { ok: false, error: "Choose a business first." };
    var name = String(input.name || "").trim();
    if (name.length < 2) return { ok: false, error: "Give this site a name (at least 2 characters)." };
    if (name.length > 80) return { ok: false, error: "Site name is too long (80 max)." };
    var lat = num(input.lat), lng = num(input.lng);
    var rent = input.rent === undefined || input.rent === "" ? null : num(input.rent);
    if (rent !== null && rent < 0) return { ok: false, error: "Price cannot be negative." };
    var area = input.areaSqm === undefined || input.areaSqm === "" ? null : num(input.areaSqm);
    if (area !== null && area <= 0) return { ok: false, error: "Floor area must be greater than zero." };

    var near = list(biz.id).filter(function (s) { return US.geo.haversine(lat, lng, s.lat, s.lng) < DUPLICATE_M; })[0];
    if (near) return { ok: false, duplicateOf: near, error: "This is within " + DUPLICATE_M + " m of “" + near.name + "”, which is already saved." };
    if (list(biz.id).some(function (s) { return s.name.toLowerCase() === name.toLowerCase(); })) return { ok: false, error: "You already saved a site called “" + name + "”." };

    var a = analyse(biz, lat, lng, input.radius);
    if (!a.ok) return { ok: false, error: a.error };

    var site = US.schema.make("site", {
      businessId: biz.id, name: name, lat: lat, lng: lng, radius: a.radius, khan: a.khan,
      rent: rent, areaSqm: area, status: "new", notes: String(input.notes || "").slice(0, 1000),
      pros: [], cons: [], decision: { outcome: "undecided", reason: "", decidedAt: null }, analysis: a
    });
    var chk = US.schema.validate(site);
    if (!chk.ok) return { ok: false, error: chk.errors.join(" ") };
    repo().put(site);
    return { ok: true, site: site };
  }

  var EDITABLE = { name: 1, rent: 1, areaSqm: 1, status: 1, notes: 1 };
  function update(id, patch) {
    var s = get(id);
    if (!s) return { ok: false, error: "Site not found." };
    patch = patch || {};
    var next = Object.assign({}, s);
    if ("name" in patch) {
      var nm = String(patch.name || "").trim();
      if (nm.length < 2 || nm.length > 80) return { ok: false, error: "Site name must be 2–80 characters." };
      if (list(s.businessId).some(function (o) { return o.id !== id && o.name.toLowerCase() === nm.toLowerCase(); })) return { ok: false, error: "Another site already has that name." };
      next.name = nm;
    }
    if ("rent" in patch) { var r = patch.rent === "" || patch.rent === null ? null : num(patch.rent); if (r !== null && r < 0) return { ok: false, error: "Price cannot be negative." }; next.rent = r; }
    if ("areaSqm" in patch) { var a = patch.areaSqm === "" || patch.areaSqm === null ? null : num(patch.areaSqm); if (a !== null && a <= 0) return { ok: false, error: "Floor area must be greater than zero." }; next.areaSqm = a; }
    if ("status" in patch) { if (US.schema.SITE_STATUS.indexOf(patch.status) < 0) return { ok: false, error: "Unknown status." }; next.status = patch.status; }
    if ("notes" in patch) next.notes = String(patch.notes || "").slice(0, 1000);
    repo().put(next);
    return { ok: true, site: next };
  }

  function addPoint(id, side, text) {
    var s = get(id); if (!s) return { ok: false, error: "Site not found." };
    var t = String(text || "").trim();
    if (t.length < 2) return { ok: false, error: "Write a few words." };
    if (t.length > 200) return { ok: false, error: "Keep it under 200 characters." };
    var key = side === "con" ? "cons" : "pros";
    if (s[key].some(function (p) { return p.text.toLowerCase() === t.toLowerCase(); })) return { ok: false, error: "Already listed." };
    s[key] = s[key].concat([{ id: US.util.uid("pt"), text: t, at: US.util.now() }]);
    repo().put(s);
    return { ok: true, site: s };
  }
  function removePoint(id, side, pointId) {
    var s = get(id); if (!s) return { ok: false };
    var key = side === "con" ? "cons" : "pros";
    s[key] = s[key].filter(function (p) { return p.id !== pointId; });
    repo().put(s);
    return { ok: true, site: s };
  }

  /** Record WHY a site was chosen or rejected. A decision without a reason is refused. */
  function setDecision(id, outcome, reason) {
    var s = get(id); if (!s) return { ok: false, error: "Site not found." };
    if (["undecided", "chosen", "rejected"].indexOf(outcome) < 0) return { ok: false, error: "Unknown decision." };
    var why = String(reason || "").trim();
    if (outcome !== "undecided" && why.length < 3) return { ok: false, error: "Say why you " + (outcome === "chosen" ? "chose" : "rejected") + " this site (a few words is enough)." };
    s.decision = { outcome: outcome, reason: outcome === "undecided" ? "" : why.slice(0, 500), decidedAt: outcome === "undecided" ? null : US.util.now() };
    if (outcome === "chosen") s.status = "chosen"; else if (outcome === "rejected") s.status = "rejected";
    else if (s.status === "chosen" || s.status === "rejected") s.status = "new";
    repo().put(s);
    return { ok: true, site: s };
  }

  function reanalyse(id, radius) {
    var s = get(id); if (!s) return { ok: false, error: "Site not found." };
    var biz = US.business.get(s.businessId);
    if (!biz) return { ok: false, error: "The business for this site no longer exists." };
    var a = analyse(biz, s.lat, s.lng, radius || s.radius);
    if (!a.ok) return { ok: false, error: a.error };
    s.analysis = a; s.radius = a.radius; s.khan = a.khan;
    repo().put(s);
    return { ok: true, site: s };
  }

  function remove(id) {
    var s = get(id);
    var ok = repo().remove(id);
    if (ok && s) setCompare(s.businessId, getCompare(s.businessId).filter(function (x) { return x !== id; }));
    return ok;
  }

  // ---- budget / size fit: user numbers vs the business brief (never a score factor) -------------
  function fit(site, business) {
    var verdict = US.schema.budgetVerdict(business.budget, site.rent);
    var area = business.areaSqm || {}, a = site.areaSqm, areaVerdict;
    if (a === null || a === undefined) areaVerdict = { status: "unknown", note: "No floor area entered." };
    else if (area.min !== null && area.min !== undefined && a < area.min) areaVerdict = { status: "under", note: "Smaller than the " + area.min + " m² you need." };
    else if (area.max !== null && area.max !== undefined && a > area.max) areaVerdict = { status: "over", note: "Larger than the " + area.max + " m² you wanted." };
    else areaVerdict = { status: (area.min === null || area.min === undefined) && (area.max === null || area.max === undefined) ? "none" : "within", note: "Fits your size range." };
    return { budget: verdict, area: areaVerdict };
  }

  // ---- compare set: 2–4 saved sites per business ------------------------------------------------
  function getCompare(bizId) {
    var ids = US.storage.getJSON(cmpKey(bizId), []);
    var live = {};
    list(bizId).forEach(function (s) { live[s.id] = 1; });
    return (Array.isArray(ids) ? ids : []).filter(function (id) { return live[id]; });
  }
  function setCompare(bizId, ids) { US.storage.setJSON(cmpKey(bizId), ids.slice(0, MAX_COMPARE)); }
  /** `cap` lets a plan lower the limit below MAX_COMPARE. */
  function toggleCompare(id, cap) {
    var s = get(id); if (!s) return { ok: false, error: "Site not found." };
    var ids = getCompare(s.businessId), at = ids.indexOf(id);
    if (at >= 0) ids.splice(at, 1);
    else {
      var limit = Math.min(MAX_COMPARE, cap || MAX_COMPARE);
      if (ids.length >= limit) return { ok: false, limit: limit, error: "You can compare up to " + limit + " sites at once. Remove one first." };
      ids.push(id);
    }
    setCompare(s.businessId, ids);
    return { ok: true, ids: ids, added: at < 0 };
  }

  // ---- plain-text decision brief (also what "Copy brief" copies) ---------------------------------
  function brief(sites, business) {
    var L = [];
    L.push("Where2Open decision brief — " + business.name + " (" + (US.types.get(business.typeId) || {}).label + ")");
    L.push("Budget: " + US.business.describeBudget(business.budget));
    L.push("Scores are suitability scores relative to Phnom Penh, from open data. They are not a probability of success.");
    L.push("");
    sites.forEach(function (s, i) {
      var a = s.analysis, f = fit(s, business);
      L.push((i + 1) + ". " + s.name + (s.khan ? " (" + s.khan.name + ")" : "") + " — " + (a && a.score !== null ? a.score + "/100" : "no score") +
        (a ? " [" + a.confidence + " confidence, " + a.radius + " m]" : ""));
      if (a) L.push("   " + a.factors.map(function (x) { return x.label + ": " + (x.status === "missing" ? "no data" : x.value); }).join(" · "));
      if (s.rent !== null && s.rent !== undefined) L.push("   Price you entered: $" + Number(s.rent).toLocaleString("en-US") + " (" + f.budget.note + ")");
      if (s.pros.length) L.push("   Pros: " + s.pros.map(function (p) { return p.text; }).join("; "));
      if (s.cons.length) L.push("   Cons: " + s.cons.map(function (p) { return p.text; }).join("; "));
      if (s.decision.outcome !== "undecided") L.push("   Decision: " + s.decision.outcome.toUpperCase() + " — " + s.decision.reason);
    });
    return L.join("\n");
  }

  US.sites = {
    MAX_COMPARE: MAX_COMPARE, MIN_COMPARE: MIN_COMPARE, list: list, get: get, create: create, update: update,
    addPoint: addPoint, removePoint: removePoint, setDecision: setDecision, reanalyse: reanalyse, remove: remove,
    fit: fit, getCompare: getCompare, toggleCompare: toggleCompare, setCompare: setCompare, brief: brief
  };
})(typeof window !== "undefined" ? window : globalThis);
