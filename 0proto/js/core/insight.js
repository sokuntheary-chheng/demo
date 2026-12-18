/* Where2Open — market intelligence (class: "calculated").
 *
 *  benchmark         where a score sits among inhabited Phnom Penh ("better than 78% of where people live")
 *  histogram         the city's score distribution for a business type
 *  opportunityMap    score a regular grid over the city -> gap map + top white-space spots
 *  competitorMix     who the competitors around a point are, by kind
 *  portfolio         one row per business the user owns
 *  ideas             for people with no business yet: which kinds of business look under-served, and where
 *
 * Everything is derived from the bundled open data and the frozen scoring model; nothing is invented.
 * "Under-served" means "few MAPPED competitors". OSM can under-map a place, so every idea carries that caveat.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var THIN = 20, SAMPLE = 300;
  var cache = {};

  function typeOf(b) { return b && US.types.get(b.typeId); }
  function pctRank(sorted, v) {
    if (!sorted.length || v === null || v === undefined) return null;
    var lo = 0, eq = 0;
    for (var i = 0; i < sorted.length; i++) { if (sorted[i] < v) lo++; else if (sorted[i] === v) eq++; else break; }
    return Math.round(100 * (lo + eq / 2) / sorted.length);
  }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); return s[Math.floor((s.length - 1) / 2)]; }
  function reset() { cache = {}; }

  // ---------------------------------------------------------------- city distribution / benchmark
  function cityDistribution(type, radius) {
    var key = "dist|" + type.id + "|" + radius;
    if (cache[key]) return cache[key];
    var pts = US.open.samplePoints(SAMPLE, 5);
    if (!pts) return null;
    var scores = [], factors = { population: [], target: [], competition: [], accessibility: [], facilities: [] };
    pts.forEach(function (p) {
      var a = US.scoring.analyze({ lat: p[0], lng: p[1], radius: radius, type: type });
      if (!a.ok) return;
      if (a.score !== null) scores.push(a.score);
      a.factors.forEach(function (f) { if (f.status !== "missing") factors[f.key].push(f.value); });
    });
    scores.sort(function (a, b) { return a - b; });
    Object.keys(factors).forEach(function (k) { factors[k].sort(function (a, b) { return a - b; }); });
    return (cache[key] = { n: scores.length, scores: scores, factors: factors, typeId: type.id, radius: radius });
  }

  /** Percentile of an analysis against inhabited Phnom Penh. 78 means "scores above 78% of where people live". */
  function benchmark(analysis) {
    var type = US.types.get(analysis.typeId);
    if (!type) return null;
    var dist = cityDistribution(type, analysis.radius);
    if (!dist || !dist.n) return null;
    var f = {};
    analysis.factors.forEach(function (x) { f[x.key] = x.status === "missing" ? null : pctRank(dist.factors[x.key], x.value); });
    var overall = analysis.score === null ? null : pctRank(dist.scores, analysis.score);
    var cityMedian = dist.scores[Math.floor((dist.scores.length - 1) / 2)];
    return { overall: overall, factors: f, cityMedian: cityMedian, n: dist.n,
      text: overall === null ? "No score to benchmark." : "Scores above " + overall + "% of inhabited Phnom Penh for " + analysis.typeLabel + " (city median " + cityMedian + ")." };
  }

  function histogram(dist, bins) {
    var n = bins || 10, out = [];
    for (var i = 0; i < n; i++) out.push({ from: Math.round(100 * i / n), to: Math.round(100 * (i + 1) / n), count: 0 });
    dist.scores.forEach(function (s) { out[Math.min(n - 1, Math.floor(s / (100 / n)))].count++; });
    return out;
  }

  // ---------------------------------------------------------------- competitors around a point
  function competitorMix(lat, lng, radius, type) {
    var list = US.open.placesWithin(lat, lng, radius, type.competitorSubs || []);
    if (list === null) return null;
    var by = {};
    list.forEach(function (p) { by[p.sub] = (by[p.sub] || 0) + 1; });
    var tax = US.open.taxonomy();
    function label(id) { var s = tax && tax.subs.filter(function (x) { return x.id === id; })[0]; return s ? s.label : id; }
    var rows = Object.keys(by).map(function (k) { return { sub: k, label: label(k), count: by[k] }; }).sort(function (a, b) { return b.count - a.count; });
    var perKm2 = list.length / (Math.PI * Math.pow(radius / 1000, 2));
    return { total: list.length, perKm2: Math.round(perKm2 * 10) / 10, rows: rows, nearest: list.slice(0, 5).map(function (p) { return { name: p.name || "(unnamed)", d: Math.round(p.d), sub: label(p.sub) }; }) };
  }

  // ---------------------------------------------------------------- opportunity (gap) map
  function spots(points, n, minGapM) {
    var cand = points.filter(function (p) { return p.eligible && p.score !== null; }).sort(function (a, b) { return b.score - a.score; });
    var out = [];
    cand.forEach(function (p) {
      if (out.length >= n) return;
      if (out.every(function (q) { return US.geo.haversine(p.lat, p.lng, q.lat, q.lng) >= minGapM; })) out.push(p);
    });
    return out;
  }
  function pointFor(business, radius, lat, lng) {
    var a = US.scoring.analyze({ lat: lat, lng: lng, radius: radius, business: business });
    if (!a.ok) return null;
    return { lat: lat, lng: lng, score: a.score, eligible: a.eligibility.eligible, competitors: a.context.competitorCount, confidence: a.confidence, khan: a.khan ? a.khan.name : null };
  }
  function finishMap(business, radius, pts, stride) {
    var top = spots(pts, 5, 900).map(function (p) {
      var near = (US.open.placesWithin(p.lat, p.lng, 250, null) || []).filter(function (x) { return x.name; })[0];
      return Object.assign({ label: near ? "Near " + near.name : (p.khan ? "In " + p.khan : "Unnamed area") }, p);
    });
    return { businessId: business.id, radius: radius, stride: stride, points: pts, top: top, computedAt: US.util.now(), modelVersion: US.scoring.MODEL };
  }
  function mapKey(b, r, stride) { return "map|" + b.id + "|" + (b.rev || 0) + "|" + r + "|" + stride; }
  function opportunityMap(business, radius, stride) {
    var k = mapKey(business, radius, stride || 4);
    if (cache[k]) return cache[k];
    var grid = US.open.gridPoints(stride || 4, 5); if (!grid) return null;
    var pts = [];
    grid.forEach(function (g) { var p = pointFor(business, radius, g[0], g[1]); if (p) pts.push(p); });
    return (cache[k] = finishMap(business, radius, pts, stride || 4));
  }
  /** Same result, computed in small slices so the page stays responsive. */
  function opportunityMapAsync(business, radius, stride, onProgress) {
    var st = stride || 4, k = mapKey(business, radius, st);
    if (cache[k]) return Promise.resolve(cache[k]);
    var grid = US.open.gridPoints(st, 5);
    if (!grid) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var pts = [], i = 0;
      (function tick() {
        var end = Math.min(grid.length, i + 60);
        for (; i < end; i++) { var p = pointFor(business, radius, grid[i][0], grid[i][1]); if (p) pts.push(p); }
        if (onProgress) onProgress(i / grid.length);
        if (i < grid.length) root.setTimeout(tick, 0); else resolve((cache[k] = finishMap(business, radius, pts, st)));
      })();
    });
  }

  // ---------------------------------------------------------------- portfolio
  function portfolio() {
    return US.business.list().map(function (b) {
      var sites = US.sites.list(b.id), type = typeOf(b);
      var scored = sites.filter(function (s) { return s.analysis && s.analysis.score !== null; }).sort(function (a, c) { return c.analysis.score - a.analysis.score; });
      var chosen = sites.filter(function (s) { return s.decision.outcome === "chosen"; })[0] || null;
      var within = sites.filter(function (s) { return US.sites.fit(s, b).budget.status === "within"; }).length;
      return { business: b, typeLabel: type ? type.label : "", tuned: !!(type && type.tuned), sites: sites.length, best: scored[0] || null, chosen: chosen, withinBudget: within,
        rejected: sites.filter(function (s) { return s.decision.outcome === "rejected"; }).length };
    });
  }

  // ---------------------------------------------------------------- ideas for people with no business yet
  function ideas(radius) {
    var r = radius || 1000, key = "ideas|" + r;
    if (cache[key]) return cache[key];
    var pts = US.open.samplePoints(SAMPLE, 5);
    if (!pts) return null;
    var khanOf = pts.map(function (p) { var k = US.open.khanAt(p[0], p[1]); return k ? k.name : null; });
    var out = [], skipped = [];
    US.types.BUILTIN.forEach(function (t) {
      var total = (t.competitorSubs || []).reduce(function (a, s) { return a + (root.US_OPEN.places.manifest.counts[s] || 0); }, 0);
      if (total < THIN) { skipped.push({ type: t, mapped: total }); return; }
      var comp = pts.map(function (p) { return US.open.countWithin(p[0], p[1], r, t.competitorSubs); });
      var hasD = (t.driverSubs || []).length > 0;
      var drv = hasD ? pts.map(function (p) { return US.open.countWithin(p[0], p[1], r, t.driverSubs); }) : null;
      var dmed = hasD ? Math.max(1, median(drv)) : 0;
      var gap = pts.map(function (p, i) { return comp[i] === 0 && (!hasD || drv[i] >= dmed); });
      var share = gap.filter(Boolean).length / pts.length;
      var uncovered = comp.filter(function (c) { return c === 0; }).length / pts.length;
      var byK = {};
      gap.forEach(function (g, i) { var k = khanOf[i]; if (!k) return; byK[k] = byK[k] || { n: 0, g: 0 }; byK[k].n++; if (g) byK[k].g++; });
      var topKhans = Object.keys(byK).filter(function (k) { return byK[k].n >= 8; })
        .map(function (k) { return { name: k, share: Math.round(100 * byK[k].g / byK[k].n), n: byK[k].n }; })
        .sort(function (a, b) { return b.share - a.share; }).slice(0, 3);
      out.push({ type: t, gapShare: Math.round(100 * share), uncoveredShare: Math.round(100 * uncovered), mapped: total, driverMedian: dmed, topKhans: topKhans });
    });
    out.sort(function (a, b) { return b.gapShare - a.gapShare; });
    return (cache[key] = { radius: r, items: out, skipped: skipped, sample: pts.length,
      caveat: "Under-served means few MAPPED competitors. OpenStreetMap can under-map places, so check on the ground before betting on a gap." });
  }

  US.insight = { cityDistribution: cityDistribution, benchmark: benchmark, histogram: histogram, competitorMix: competitorMix,
    opportunityMap: opportunityMap, opportunityMapAsync: opportunityMapAsync, portfolio: portfolio, ideas: ideas, reset: reset, pctRank: pctRank };
})(typeof window !== "undefined" ? window : globalThis);
