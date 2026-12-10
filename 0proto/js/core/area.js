/* Where2Open — what is around a point, what could go wrong, and what changed.
 *
 *  US.area.profile  who is around (residents, workers, students, visitors, shoppers) + how people get there
 *  US.area.risks    derived cautions for a location, plus an honest list of what is NOT covered
 *  US.watch         remember the picture of an area today so a later data refresh can show what changed
 *
 * Rules: counts of places are NOT counts of people; missing data is "No data", never low risk;
 * no age, income or household data is shown because the bundled sources do not contain it.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var cache = {};

  var GROUPS = [
    { key: "workers", label: "Workplaces", subs: ["office", "bank", "coworking"], note: "offices, banks and co-working spaces" },
    { key: "students", label: "Schools & universities", subs: ["school", "kindergarten", "university", "training_center"], note: "schools, universities and training centres" },
    { key: "visitors", label: "Visitor draws", subs: ["hotel", "guesthouse", "attraction", "entertainment"], note: "hotels, guesthouses, attractions and entertainment" },
    { key: "shoppers", label: "Shops & markets", subs: ["mall", "marketplace", "supermarket", "convenience", "clothing", "beauty_retail", "electronics", "other_shop"], note: "shops, markets and malls" },
    { key: "health", label: "Health services", subs: ["hospital", "clinic", "dentist", "pharmacy"], note: "hospitals, clinics, dentists and pharmacies" }
  ];
  var NOT_COVERED = [
    ["Age, income and household make-up", "The bundled sources (OpenStreetMap, WorldPop residents) do not include them."],
    ["Flood and drainage", "No verified flood data is included. Ask neighbours and look at the street after heavy rain."],
    ["Crime and safety", "No verified source is included."],
    ["Zoning, licences and lease law", "Rules depend on your business type and the exact building. Confirm with the relevant authority."],
    ["Foot traffic and parking in practice", "Roads and bus stops are mapped; actual pavement use, congestion and parking are not. Count them yourself on a visit."],
    ["Landlord and building condition", "Only a visit and a conversation can show these."]
  ];

  function fmt(n) { return Math.round(n).toLocaleString("en-US"); }

  /** Distribution of a metric over inhabited grid cells (area-based: it asks "how does this place compare with the rest of the city"). */
  function reference(key, fn) {
    if (cache[key]) return cache[key];
    var pts = US.open.gridPoints(6, 30);      // built-up cells only (≈600+ people/km²), so "denser than X%" compares with other built-up areas
    if (!pts || !pts.length) return null;
    var vals = pts.map(function (p) { return fn(p[0], p[1]); }).sort(function (a, b) { return a - b; });
    return (cache[key] = vals);
  }
  function pct(vals, v) { return vals ? US.insight.pctRank(vals, v) : null; }

  function profile(lat, lng, r) {
    var pop = US.open.populationWithin(lat, lng, r);
    if (pop === null || !US.open.has("places")) return null;
    var km2 = Math.PI * Math.pow(r / 1000, 2), density = pop / km2;
    var dRef = reference("density|" + r, function (a, b) { return US.open.populationWithin(a, b, r) / km2; });
    var groups = GROUPS.map(function (g) {
      var n = US.open.countWithin(lat, lng, r, g.subs);
      var ref = reference(g.key + "|" + r, function (a, b) { return US.open.countWithin(a, b, r, g.subs); });
      return { key: g.key, label: g.label, count: n, note: g.note, percentile: n === null ? null : pct(ref, n) };
    });
    var road = US.open.nearestRoad(lat, lng, 600);
    var bus = US.open.countWithin(lat, lng, r, ["bus_stop"]), parking = US.open.countWithin(lat, lng, r, ["parking"]), fuel = US.open.countWithin(lat, lng, r, ["fuel"]);
    return {
      radius: r, residents: pop, areaKm2: km2, density: density, densityPercentile: pct(dRef, density), groups: groups,
      mobility: { roadM: road && road.d !== null ? Math.round(road.d) : null, roadClass: road ? road.clsName : null, roadName: road ? road.name : "", busStops: bus, parking: parking, fuel: fuel },
      notCovered: NOT_COVERED
    };
  }

  // ================================================================ risks
  function R(id, level, title, detail, cls) { return { id: id, level: level, title: title, detail: detail, cls: cls || "calculated" }; }

  /**
   * Derived cautions. `a` is an analysis; opts.business / opts.site optional.
   * Levels: high (a hard problem), watch (worth checking), info (something is simply unknown).
   */
  function risks(a, opts) {
    opts = opts || {};
    if (!a || !a.factors) return { items: [], notCovered: NOT_COVERED, high: 0, watch: 0 };
    var out = [], f = {};
    a.factors.forEach(function (x) { f[x.key] = x; });
    var b = opts.business, site = opts.site;

    if (a.checks && a.eligibility && !a.eligibility.eligible) out.push(R("must", "high", "Fails a must-have you set", a.eligibility.failedMust.map(function (c) { return c.note; }).join(" "), "user"));
    if (site && b) {
      var fit = US.sites.fit(site, b);
      if (fit.budget.status === "over") out.push(R("budget", "high", "Over your budget", fit.budget.note, "user"));
      else if (fit.budget.status === "stretch") out.push(R("budget", "watch", "Stretches your budget", fit.budget.note, "user"));
      else if (fit.budget.status === "under") out.push(R("budget", "watch", "Cheaper than your range", fit.budget.note + " Find out why before assuming a bargain.", "user"));
      if (fit.area.status === "under") out.push(R("area", "high", "Smaller than you need", fit.area.note, "user"));
      if (US.manage && !US.manage.visits.list(site.id).length) out.push(R("novisit", "info", "You have not visited yet", "Open data cannot replace standing on the street at the times your customers come.", "user"));
    }
    var comp = f.competition, ctx = a.context || {};
    if (comp && comp.status !== "missing") {
      if (comp.value <= 30 && ctx.competitorCount >= 20) out.push(R("crowded", "watch", "Crowded with competitors", ctx.competitorCount + " mapped competitors within " + a.radius + " m. Consider what would make you different."));
      else if (ctx.competitorCount === 0) out.push(R("nocomp", "info", "No mapped competitors", "This may mean untapped demand, no demand, or a gap in OpenStreetMap. Look on foot."));
    }
    if (f.population && f.population.status !== "missing" && f.population.value < 30) out.push(R("lowpop", "watch", "Few residents nearby", f.population.evidence + ". Customers would have to come from elsewhere."));
    if (f.target && f.target.status !== "missing" && f.target.value < 35) out.push(R("lowtarget", "watch", "Few places that bring your customers", f.target.evidence));
    var acc = f.accessibility && f.accessibility.raw;
    if (acc && acc.roadM !== null && acc.roadM !== undefined && acc.roadM > 300) out.push(R("access", "watch", "Far from a major road", "Nearest mapped major road is " + Math.round(acc.roadM) + " m away."));
    else if (f.accessibility && f.accessibility.status !== "missing" && f.accessibility.value < 40) out.push(R("access", "watch", "Weak road and bus access", f.accessibility.evidence));
    var present = a.factors.filter(function (x) { return x.status !== "missing"; });
    var big = present.filter(function (x) { return a.score > 0 && x.contribution / a.score > 0.4; })[0];
    if (big && present.length >= 3) out.push(R("lean", "info", "The score leans on one factor", big.label + " supplies " + Math.round(100 * big.contribution / a.score) + "% of it. If that factor is wrong for your plan, the score will mislead."));
    if (a.missingFactors.length) out.push(R("missing", "info", "Some evidence is missing", a.missingFactors.join(", ") + " could not be scored and " + (a.missingFactors.length > 1 ? "were" : "was") + " left out."));
    if (a.thinCoverage && a.thinCoverage.length) out.push(R("thin", "watch", "OpenStreetMap is thin here", "Thinly mapped: " + a.thinCoverage.join("; ") + ". Counts may understate reality."));
    if (a.confidence === "low") out.push(R("lowconf", "watch", "Low confidence", a.confidenceReason));
    if (site && US.scoring.isStale(a)) out.push(R("stale", "info", "Analysis is out of date", "It used an older model or dataset version. Re-run it."));

    var order = { high: 0, watch: 1, info: 2 };
    out.sort(function (x, y) { return order[x.level] - order[y.level]; });
    return { items: out, notCovered: NOT_COVERED, high: out.filter(function (x) { return x.level === "high"; }).length, watch: out.filter(function (x) { return x.level === "watch"; }).length };
  }

  // ================================================================ area watch
  function col() { return US.storage.repo("watch"); }
  function refOf(p) { return p.osm ? "osm:" + p.osm : "pt:" + p.lat.toFixed(5) + "," + p.lng.toFixed(5); }
  function datasetDates() { var o = {}; US.open.status().forEach(function (s) { if (s.loaded) o[s.id] = s.retrieved; }); return o; }

  /** What the open data says about an area right now (the thing a watch remembers). */
  function snapshot(lat, lng, r, business) {
    var type = business && US.types.get(business.typeId);
    var comp = type ? (US.open.placesWithin(lat, lng, r, type.competitorSubs || []) || []) : [];
    var commercial = US.open.taxonomy() ? US.open.taxonomy().subs.filter(function (s) { return ["food", "retail", "personal_care", "professional", "health", "hospitality"].indexOf(s.cat) >= 0; }).map(function (s) { return s.id; }) : [];
    var fac = US.open.countWithin(lat, lng, r, commercial);
    var a = business ? US.scoring.analyze({ lat: lat, lng: lng, radius: r, business: business }) : null;
    return {
      at: US.util.now(), datasets: datasetDates(), population: Math.round(US.open.populationWithin(lat, lng, r)), commercial: fac,
      competitors: comp.length, competitorRefs: comp.slice(0, 300).map(function (p) { return { ref: refOf(p), name: p.name || "(unnamed)" }; }),
      score: a && a.ok ? a.score : null
    };
  }
  /** Pure comparison of two snapshots. */
  function compare(base, now) {
    var changes = [];
    function delta(kind, label, a, b) { if (a !== null && b !== null && a !== b) changes.push({ kind: kind, label: label, from: a, to: b, delta: b - a }); }
    delta("population", "Residents (estimate)", base.population, now.population);
    delta("commercial", "Commercial places", base.commercial, now.commercial);
    delta("competitors", "Mapped competitors", base.competitors, now.competitors);
    delta("score", "Suitability score", base.score, now.score);
    var before = {}, after = {};
    (base.competitorRefs || []).forEach(function (c) { before[c.ref] = c.name; }); (now.competitorRefs || []).forEach(function (c) { after[c.ref] = c.name; });
    var added = Object.keys(after).filter(function (k) { return !(k in before); }).map(function (k) { return after[k]; });
    var removed = Object.keys(before).filter(function (k) { return !(k in after); }).map(function (k) { return before[k]; });
    var dsChanged = Object.keys(now.datasets || {}).filter(function (k) { return (base.datasets || {})[k] !== now.datasets[k]; });
    return { changes: changes, added: added, removed: removed, datasetsChanged: dsChanged, changed: changes.length > 0 || added.length > 0 || removed.length > 0, dataRefreshed: dsChanged.length > 0 };
  }

  var watch = {
    create: function (input) {
      input = input || {};
      var b = US.business.get(input.businessId); if (!b) return { ok: false, error: "Choose a business first." };
      var lat = US.util.num(input.lat), lng = US.util.num(input.lng), r = US.scoring.RADII.indexOf(Number(input.radius)) >= 0 ? Number(input.radius) : 1000;
      if (lat === null || lng === null) return { ok: false, error: "A watch needs a location." };
      if (!US.open.has("places") || !US.open.has("popgrid")) return { ok: false, error: "Open data is still loading." };
      var name = String(input.name || "").trim();
      if (name.length < 2 || name.length > 80) return { ok: false, error: "Name the area (2–80 characters)." };
      if (col().list(function (w) { return w.businessId === b.id && ((input.siteId && w.siteId === input.siteId) || w.name.toLowerCase() === name.toLowerCase()); }).length) return { ok: false, error: "You are already watching “" + name + "”." };
      var w = { kind: "watch", cls: "calculated", businessId: b.id, siteId: input.siteId || null, name: name, lat: lat, lng: lng, radius: r, baseline: snapshot(lat, lng, r, b) };
      col().put(w); return { ok: true, watch: w };
    },
    list: function (businessId) { return col().list(function (w) { return !businessId || w.businessId === businessId; }).sort(function (a, b) { return String(a.createdAt) < String(b.createdAt) ? -1 : 1; }); },
    forSite: function (siteId) { return col().list(function (w) { return w.siteId === siteId; })[0] || null; },
    remove: function (id) { return col().remove(id); },
    /** Compare the stored baseline with the open data as it is today. */
    check: function (w) {
      var b = US.business.get(w.businessId); if (!b) return null;
      var now = snapshot(w.lat, w.lng, w.radius, b);
      var c = compare(w.baseline, now);
      return Object.assign(c, { now: now, since: w.baseline.at });
    },
    /** Move the baseline to today (after the person has seen the changes). */
    rebaseline: function (id) {
      var w = col().get(id); if (!w) return { ok: false }; var b = US.business.get(w.businessId); if (!b) return { ok: false };
      w.baseline = snapshot(w.lat, w.lng, w.radius, b); col().put(w); return { ok: true, watch: w };
    },
    compare: compare, snapshot: snapshot
  };

  US.area = { GROUPS: GROUPS, NOT_COVERED: NOT_COVERED, profile: profile, risks: risks, reset: function () { cache = {}; } };
  US.watch = watch;
})(typeof window !== "undefined" ? window : globalThis);
