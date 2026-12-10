/* Where2Open — scoring any point from open data (class: "calculated").
 *
 *   S = 0.25 P + 0.25 T + 0.20 C + 0.15 A + 0.15 F          (where2open-5f-v1, FROZEN)
 *
 *   P  Population         WorldPop 2020 residents within the radius
 *   T  Target customers   places that bring YOUR kind of customer (type.driverSubs) within the radius
 *   C  Competition        places that compete with you (type.competitorSubs); inverted-U
 *   A  Accessibility      nearest major road (class + distance), road length, bus stops
 *   F  Facilities         commercial places (food, retail, services, offices, health, hotels) nearby
 *
 * Rules that never bend:
 *  - A factor with no usable data is MISSING, never zero. It is dropped and the remaining weights are
 *    renormalised and shown (FR-SCORE-005).
 *  - T / C / F / A are scaled against the city itself (10th-90th percentile of inhabited places), so a
 *    score means "relative to Phnom Penh", and the reference is shown in the evidence text.
 *  - Budget is NOT a factor. It is judged separately per site (US.schema.budgetVerdict).
 *  - The output is a suitability score, never a probability of success.
 *  - Thin OSM coverage is disclosed and lowers confidence; it is not hidden.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var MODEL = "where2open-5f-v1";
  var LEGACY_MODEL = "urbanscope-5f-v1";     // analyses saved before the rename use the same maths
  var METHOD = "open-data-v1";
  var WEIGHTS = { population: 0.25, target: 0.25, competition: 0.20, accessibility: 0.15, facilities: 0.15 };
  var LABELS = { population: "Population", target: "Target Customers", competition: "Competition", accessibility: "Accessibility", facilities: "Commercial Facilities" };
  var ORDER = ["population", "target", "competition", "accessibility", "facilities"];
  var RADII = [500, 1000, 2000];
  var POP_BOUNDS = { 500: [2000, 30000], 1000: [10000, 130000], 2000: [60000, 400000] };   // same bounds the validated bundle used
  var COMMERCIAL_CATS = ["food", "retail", "personal_care", "professional", "health", "hospitality"];
  var ROAD_CLASS_SCORE = [100, 100, 90, 75, 60];       // motorway … tertiary
  var THIN_CITYWIDE = 20;                              // fewer mapped places than this => too thin to score from
  var SIGMA = 1.15;

  var refCache = {};

  function round(n) { return Math.round(n); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
  function subLabel(id) {
    var t = US.open.taxonomy(), s = t && t.subs.filter(function (x) { return x.id === id; })[0];
    return s ? s.label.toLowerCase() : id;
  }
  function subsText(ids) { return (ids || []).map(subLabel).join(", "); }

  function commercialSubs() {
    var t = US.open.taxonomy();
    return t ? t.subs.filter(function (s) { return COMMERCIAL_CATS.indexOf(s.cat) >= 0; }).map(function (s) { return s.id; }) : [];
  }
  function citywide(subs) {
    var p = US.open.has("places") && root.US_OPEN.places.manifest;
    if (!p) return null;
    return (subs || []).reduce(function (a, s) { return a + (p.counts[s] || 0); }, 0);
  }

  /** City reference for a metric: percentiles over inhabited sample points. Cached per metric+radius. */
  function reference(key, fn) {
    if (refCache[key]) return refCache[key];
    var pts = US.open.samplePoints(400, 5);
    if (!pts || !pts.length) return null;
    var vals = pts.map(function (p) { return fn(p[0], p[1]); }).filter(function (v) { return v !== null; }).sort(function (a, b) { return a - b; });
    if (!vals.length) return null;
    function q(f) { return vals[Math.min(vals.length - 1, Math.floor(f * (vals.length - 1)))]; }
    return (refCache[key] = { p10: q(0.10), p50: q(0.50), p75: q(0.75), p90: q(0.90), p98: q(0.98), n: vals.length });
  }
  function relScore(v, ref) {
    var lo = Math.log(1 + ref.p10), hi = Math.log(1 + ref.p98);
    if (hi - lo < 1e-9) return null;                         // no spread in the city => cannot scale
    return clamp(100 * (Math.log(1 + v) - lo) / (hi - lo), 0, 100);
  }
  function resetReferences() { refCache = {}; }

  function missing(key, why) {
    return { key: key, label: LABELS[key], weight: WEIGHTS[key], value: null, status: "missing", raw: null, evidence: why, effWeight: 0, contribution: 0 };
  }
  function real(key, value, raw, evidence, note) {
    return { key: key, label: LABELS[key], weight: WEIGHTS[key], value: round(value), status: "real", raw: raw, evidence: evidence, note: note || "", effWeight: 0, contribution: 0 };
  }

  // ------------------------------------------------------------------ factors
  function fPopulation(lat, lng, r) {
    var pop = US.open.populationWithin(lat, lng, r);
    if (pop === null) return missing("population", "Population grid not loaded.");
    var b = POP_BOUNDS[r];
    var v = 100 * (Math.log(1 + pop) - Math.log(1 + b[0])) / (Math.log(1 + b[1]) - Math.log(1 + b[0]));
    return real("population", clamp(v, 0, 100), pop, "≈" + fmt(pop) + " residents within " + r + " m", "WorldPop 2020 model estimate (residents, not foot traffic).");
  }

  function countFactor(key, subs, lat, lng, r, what) {
    var n = US.open.countWithin(lat, lng, r, subs);
    if (n === null) return { n: null, missing: missing(key, "Places dataset not loaded.") };
    var ref = reference(key + "|" + subs.join(",") + "|" + r, function (a, b) { return US.open.countWithin(a, b, r, subs); });
    return { n: n, ref: ref };
  }

  function fTarget(type, lat, lng, r) {
    var subs = type.driverSubs || [];
    if (!subs.length) return missing("target", "No customer-magnet places were chosen for this business type, so this factor is left out.");
    var total = citywide(subs);
    if (total !== null && total < THIN_CITYWIDE) return missing("target", "Only " + total + " " + subsText(subs) + " are mapped in the whole city, too few to judge from.");
    var c = countFactor("target", subs, lat, lng, r);
    if (c.missing) return c.missing;
    var v = c.ref ? relScore(c.n, c.ref) : null;
    if (v === null) return missing("target", "Not enough variation in the data to scale this factor.");
    return real("target", v, c.n, c.n + " places that bring your customers within " + r + " m (" + subsText(subs) + "). City middle: " + Math.round(c.ref.p50) + ".",
      "Scaled against inhabited parts of Phnom Penh (10th–98th percentile).");
  }

  function fCompetition(type, lat, lng, r) {
    var subs = type.competitorSubs || [];
    if (!subs.length) return missing("competition", "No competing place types are defined for this business.");
    var total = citywide(subs);
    if (total !== null && total < THIN_CITYWIDE) return missing("competition", "Only " + total + " " + subsText(subs) + " are mapped in the whole city. OSM is too thin here to judge competition.");
    var c = countFactor("competition", subs, lat, lng, r);
    if (c.missing) return c.missing;
    if (!c.ref) return missing("competition", "City reference unavailable.");
    var ref = Math.max(3, c.ref.p90);
    var d = (Math.log(1 + c.n) - Math.log(1 + ref)) / SIGMA;
    var v = 100 * Math.exp(-0.5 * d * d);
    var note = c.n === 0 ? "None mapped: could mean untapped demand or no demand. Scored low on purpose." : c.n > ref * 2 ? "Well above the city's busy level (" + Math.round(ref) + "): crowded." : "";
    return real("competition", v, c.n, c.n + " mapped " + subsText(subs) + " within " + r + " m. City busy level: " + Math.round(ref) + ".",
      "Inverted-U: no competition and heavy saturation both score lower. " + note);
  }

  var ROAD_MAXM = 500;
  function roadAccess(lat, lng) {
    var nr = US.open.nearestRoad(lat, lng, ROAD_MAXM);
    if (nr === null) return null;
    if (nr.d === null) return { score: 0, text: "no mapped major road within " + ROAD_MAXM + " m", nr: nr };
    var cls = ROAD_CLASS_SCORE[nr.cls] === undefined ? 50 : ROAD_CLASS_SCORE[nr.cls];
    var dist = nr.d <= 60 ? 1 : 1 - 0.7 * ((nr.d - 60) / (ROAD_MAXM - 60));
    return { score: cls * dist, text: nr.clsName + (nr.name ? " " + nr.name : "") + " road " + Math.round(nr.d) + " m away", nr: nr };
  }
  function fAccessibility(lat, lng, r) {
    var parts = [], texts = [];
    var ra = roadAccess(lat, lng);
    if (ra) { parts.push(ra.score); texts.push(ra.text); }
    var rl = US.open.roadLengthWithin(lat, lng, r);
    if (rl !== null) {
      var refL = reference("road|" + r, function (a, b) { return US.open.roadLengthWithin(a, b, r); });
      var sL = refL ? relScore(rl, refL) : null;
      if (sL !== null) { parts.push(sL); texts.push((rl / 1000).toFixed(1) + " km of major road within " + r + " m"); }
    }
    var bus = US.open.countWithin(lat, lng, r, ["bus_stop"]);
    if (bus !== null) {
      var refB = reference("bus|" + r, function (a, b) { return US.open.countWithin(a, b, r, ["bus_stop"]); });
      var sB = refB ? relScore(bus, refB) : null;
      if (sB !== null) { parts.push(sB); texts.push(bus + " mapped bus stops within " + r + " m"); }
    }
    if (!parts.length) return missing("accessibility", "Road and transit data not loaded.");
    var v = parts.reduce(function (a, b) { return a + b; }, 0) / parts.length;
    return real("accessibility", v, { roadM: ra && ra.nr ? ra.nr.d : null, roadKm: rl === null ? null : rl / 1000, bus: bus },
      texts.join("; ") + ".", "Derived from mapped major roads and bus stops. Footpaths, traffic and parking are not in this data.");
  }

  function fFacilities(lat, lng, r) {
    var subs = commercialSubs();
    if (!subs.length) return missing("facilities", "Place taxonomy not loaded.");
    var c = countFactor("facilities", subs, lat, lng, r);
    if (c.missing) return c.missing;
    var v = c.ref ? relScore(c.n, c.ref) : null;
    if (v === null) return missing("facilities", "Not enough variation in the data to scale this factor.");
    return real("facilities", v, c.n, c.n + " mapped commercial places within " + r + " m. City middle: " + Math.round(c.ref.p50) + ".",
      "Shops, food, services, offices, health and hotels. Scaled against the city.");
  }

  // ------------------------------------------------------------------ requirements (hard "must" / soft "prefer")
  function nameKhans(ids) {
    var ks = US.open.khans() || [];
    return (ids || []).map(function (id) { var k = ks.filter(function (x) { return x.id === id; })[0]; return k ? k.name : id; }).join(", ");
  }
  function checkCriteria(business, lat, lng, khan) {
    var out = [];
    (business && business.criteria || []).forEach(function (c) {
      var p = c.params || {}, pass = null, note = "";
      if (c.kind === "khan_include") {
        if (!khan) { pass = false; note = "Outside the mapped khans, so it cannot be in " + nameKhans(p.khans) + "."; }
        else { pass = (p.khans || []).indexOf(khan.id) >= 0; note = pass ? "In " + khan.name + "." : "Is in " + khan.name + ", not " + nameKhans(p.khans) + "."; }
      } else if (c.kind === "khan_exclude") {
        if (!khan) { pass = true; note = "Outside the mapped khans, so not in an excluded one."; }
        else { pass = (p.khans || []).indexOf(khan.id) < 0; note = pass ? "Not in an excluded khan." : "Is in " + khan.name + "."; }
      } else if (c.kind === "near_poi") {
        var n = US.open.nearest(lat, lng, [p.sub], 1, Math.max(p.maxM || 0, 1));
        if (n === null) { pass = null; note = "Places data not loaded."; }
        else { pass = n.length > 0; note = pass ? "Nearest " + subLabel(p.sub) + ": " + Math.round(n[0].d) + " m." : "No mapped " + subLabel(p.sub) + " within " + p.maxM + " m."; }
      } else if (c.kind === "away_from") {
        var nn = US.open.nearest(lat, lng, [p.sub], 1, Math.max(p.minM || 0, 1));
        if (nn === null) { pass = null; note = "Places data not loaded."; }
        else { pass = nn.length === 0; note = pass ? "None within " + p.minM + " m." : "A " + subLabel(p.sub) + " is only " + Math.round(nn[0].d) + " m away."; }
      } else { note = "Checked against site details you enter."; }
      out.push({ id: c.id, kind: c.kind, strength: c.strength, pass: pass, note: note, criterion: c });
    });
    return out;
  }
  function eligibility(checks) {
    var failedMust = checks.filter(function (c) { return c.strength === "must" && c.pass === false; });
    var unknownMust = checks.filter(function (c) { return c.strength === "must" && c.pass === null; });
    return { eligible: failedMust.length === 0, failedMust: failedMust, unknownMust: unknownMust,
      preferMet: checks.filter(function (c) { return c.strength === "prefer" && c.pass === true; }).length,
      preferTotal: checks.filter(function (c) { return c.strength === "prefer"; }).length };
  }

  // ------------------------------------------------------------------ main entry
  /**
   * Score one point for one business. Pure with respect to inputs + loaded datasets.
   * Returns an immutable-style "analysis": inputs, model version, dataset provenance, factors, score.
   */
  function analyze(input) {
    input = input || {};
    var lat = US.util.num(input.lat), lng = US.util.num(input.lng);
    var r = RADII.indexOf(Number(input.radius)) >= 0 ? Number(input.radius) : 1000;
    var type = input.type || (input.business && US.types.get(input.business.typeId)) || null;
    if (lat === null || lng === null) return { ok: false, error: "A location needs a latitude and longitude." };
    if (!type) return { ok: false, error: "Choose a business first: scores depend on its type." };
    if (!US.open.has("places") || !US.open.has("popgrid")) return { ok: false, error: "Open data is still loading. Try again in a moment." };
    var b = US.open.bounds();
    if (b && (lat < b.south || lat > b.north || lng < b.west || lng > b.east)) return { ok: false, error: "That point is outside the mapped Phnom Penh area." };

    var factors = [fPopulation(lat, lng, r), fTarget(type, lat, lng, r), fCompetition(type, lat, lng, r), fAccessibility(lat, lng, r), fFacilities(lat, lng, r)];
    var present = factors.filter(function (f) { return f.status !== "missing"; });
    var pw = present.reduce(function (a, f) { return a + f.weight; }, 0);
    factors.forEach(function (f) {
      if (f.status === "missing" || pw === 0) { f.effWeight = 0; f.contribution = 0; }
      else { f.effWeight = f.weight / pw; f.contribution = f.effWeight * f.value; }
    });
    var score = pw > 0 ? round(clamp(factors.reduce(function (a, f) { return a + f.contribution; }, 0), 0, 100)) : null;
    var missingN = factors.length - present.length;

    var compTotal = citywide(type.competitorSubs), drvTotal = citywide(type.driverSubs);
    var thin = [];
    if (compTotal !== null && compTotal < 60) thin.push("competitors (" + compTotal + " mapped citywide)");
    if (drvTotal !== null && (type.driverSubs || []).length && drvTotal < 60) thin.push("customer magnets (" + drvTotal + " mapped citywide)");
    var confidence, why;
    if (missingN === 0 && !thin.length) { confidence = "high"; why = "All five factors come from open data."; }
    else if (missingN === 0) { confidence = "medium"; why = "All five factors present, but OSM is thin for " + thin.join(" and ") + "."; }
    else if (missingN === 1) { confidence = "medium"; why = "One factor has no usable data and is left out; the other four are re-weighted."; }
    else { confidence = "low"; why = missingN + " factors have no usable data, so this rests on partial evidence."; }
    if (confidence === "high" && !type.tuned) { confidence = "medium"; why = "Custom business type uses a generic model."; }

    var khan = US.open.khanAt(lat, lng);
    var checks = checkCriteria(input.business, lat, lng, khan);
    var strong = factors.filter(function (f) { return f.status !== "missing" && f.value >= 65; });
    var weak = factors.filter(function (f) { return f.status !== "missing" && f.value < 45; });

    var manifests = {};
    US.open.status().forEach(function (s) { if (s.loaded) manifests[s.id] = { retrieved: s.retrieved, licence: s.licence }; });

    var comp = US.open.placesWithin(lat, lng, r, type.competitorSubs || []) || [];
    var drv = (type.driverSubs || []).length ? (US.open.placesWithin(lat, lng, r, type.driverSubs) || []) : [];
    function brief(list, n) { return list.slice(0, n).map(function (p) { return { name: p.name || "(unnamed " + subLabel(p.sub) + ")", sub: p.sub, d: Math.round(p.d), lat: p.lat, lng: p.lng }; }); }

    return {
      ok: true, cls: "calculated", kind: "analysis",
      modelVersion: MODEL, method: METHOD, computedAt: US.util.now(),
      lat: lat, lng: lng, radius: r, typeId: type.id, typeLabel: type.label,
      khan: khan ? { id: khan.id, name: khan.name } : null,
      score: score, scoreKind: "suitability",
      factors: factors, missingFactors: factors.filter(function (f) { return f.status === "missing"; }).map(function (f) { return f.label; }),
      confidence: confidence, confidenceReason: why, thinCoverage: thin,
      strengths: strong.map(function (f) { return f.label + " " + f.value + "/100: " + f.evidence; }),
      concerns: weak.map(function (f) { return f.label + " " + f.value + "/100: " + f.evidence; })
        .concat(factors.filter(function (f) { return f.status === "missing"; }).map(function (f) { return f.label + ": no data. " + f.evidence; })),
      checks: checks, eligibility: eligibility(checks),
      context: { competitors: brief(comp, 8), competitorCount: comp.length, drivers: brief(drv, 8), driverCount: drv.length,
        population: factors[0].raw },
      datasets: manifests
    };
  }

  /** Does a stored analysis still match today's model and data? */
  function isStale(analysis) {
    if (!analysis) return true;
    var sameModel = analysis.modelVersion === MODEL || analysis.modelVersion === LEGACY_MODEL;   // same maths, renamed
    if (!sameModel || analysis.method !== METHOD) return true;
    var now = {};
    US.open.status().forEach(function (s) { if (s.loaded) now[s.id] = s.retrieved; });
    return Object.keys(analysis.datasets || {}).some(function (k) { return now[k] && analysis.datasets[k].retrieved !== now[k]; });
  }

  US.scoring = {
    MODEL: MODEL, METHOD: METHOD, WEIGHTS: WEIGHTS, LABELS: LABELS, ORDER: ORDER, RADII: RADII,
    analyze: analyze, checkCriteria: checkCriteria, eligibility: eligibility, isStale: isStale, resetReferences: resetReferences
  };
})(typeof window !== "undefined" ? window : globalThis);
