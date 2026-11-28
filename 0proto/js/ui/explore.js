/* UrbanScope — Explore: click ANY point in Phnom Penh and see why it scores the way it does.
 *
 * Everything shown is traceable: each factor lists the real counts behind it, tagged as open data;
 * the score itself is tagged calculated; the price and area a person types are tagged yours.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  var CENTER = [11.5585, 104.9225];
  var TILE = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
  var ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>';

  var map = null, layers = {}, built = false;
  var radius = 1000, current = null;        // current = { lat, lng, analysis, siteId|null, label }
  var showCompetitors = true, showDrivers = true, showListings = false;

  function $(id) { return doc.getElementById(id); }
  function toast(m) { if (typeof root.showToast === "function") root.showToast(m); }
  function biz() { return US.business.get(US.business.getActiveId()); }
  function haveL() { return typeof root.L !== "undefined"; }

  // ---------------------------------------------------------------- skeleton
  function build() {
    var host = $("exploreRoot");
    if (!host || built) return;
    built = true;
    host.innerHTML =
      '<div class="page-heading"><div><div class="eyebrow">Interactive Spatial Explorer</div>' +
      '<h1 id="explore-h" tabindex="-1">Explore Phnom Penh</h1>' +
      "<p>Click anywhere on the map, or search a place, to score that exact point for your business from open data.</p></div>" +
      '<div class="page-actions"><button class="btn" data-nav="saved">Saved sites <span class="nav-badge" id="exSavedBadge">0</span></button>' +
      '<button class="btn btn-primary" data-nav="compare">Compare sites <span class="nav-badge" id="exCmpBadge">0</span></button></div></div>' +
      '<div class="ex-layout"><aside class="ex-side">' +
      '<div class="ex-card" id="exBiz"></div>' +
      '<div class="ex-card"><label class="ex-label" for="exSearch">Find a place</label>' +
      '<input type="search" id="exSearch" class="field-input" placeholder="Street, landmark, khan — or paste lat, lng" autocomplete="off" aria-controls="exResults">' +
      '<ul class="ex-results" id="exResults" role="listbox" hidden></ul>' +
      '<label class="ex-label" for="exRadius" style="margin-top:12px">Catchment radius</label>' +
      '<select id="exRadius" class="field-select"><option value="500">500 m (walking)</option><option value="1000" selected>1 km</option><option value="2000">2 km</option></select>' +
      '<div class="ex-toggles"><label><input type="checkbox" id="exShowComp" checked> Show competitors</label>' +
      '<label><input type="checkbox" id="exShowDrv" checked> Show customer magnets</label>' +
      '<label><input type="checkbox" id="exShowLs"> Community listings <span class="ex-muted">(unverified)</span></label></div></div>' +
      '<div class="ex-card" id="exGapCard"><div class="ex-label">Opportunity map</div>' +
      '<p class="ex-muted">Scores the whole inhabited city for your business, after your must-haves, and shows the best open spots.</p>' +
      '<button type="button" class="btn btn-sm" id="exGapBtn">Show opportunity map</button>' +
      '<div class="ex-progress" id="exGapProg" hidden><span id="exGapBar"></span></div><div id="exGapOut"></div></div>' +
      '<div class="ex-card"><div class="ex-label">Saved for this business</div><div id="exSavedList"></div></div>' +
      '</aside><div class="ex-map-wrap"><div id="exploreMap" role="application" aria-label="Map of Phnom Penh. Click a point to analyse it."></div>' +
      '<div class="ex-hint" id="exHint">Click the map to analyse a location</div></div></div>' +
      '<div id="exAnalysis" class="ex-analysis" aria-live="polite"></div>';
    wire();
  }

  function ensureMap() {
    if (map || !haveL() || !$("exploreMap")) return;
    map = root.L.map("exploreMap", { zoomControl: false, preferCanvas: true }).setView(CENTER, 13);
    root.L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(map);
    root.L.control.zoom({ position: "bottomright" }).addTo(map);
    drawBase();
    layers.gap = root.L.layerGroup().addTo(map);
    layers.listings = root.L.layerGroup().addTo(map);
    layers.saved = root.L.layerGroup().addTo(map);
    layers.evidence = root.L.layerGroup().addTo(map);
    layers.pick = root.L.layerGroup().addTo(map);
    var b = US.open.bounds();
    if (b) map.setMaxBounds([[b.south - 0.05, b.west - 0.05], [b.north + 0.05, b.east + 0.05]]);
    map.on("click", function (e) { analysePoint(e.latlng.lat, e.latlng.lng); });
  }

  // Real open data drawn as the map itself, so it is useful even when the tile server is
  // unreachable or refuses a file:// page: khan boundaries + major roads from the bundled datasets.
  function drawBase() {
    var open = root.US_OPEN || {};
    if (open.khans && open.khans.features) {
      root.L.geoJSON(open.khans, {
        style: { color: "#64748B", weight: 1.2, fillColor: "#E7EEFC", fillOpacity: 0.12, dashArray: "4 3" },
        onEachFeature: function (f, layer) { layer.bindTooltip(esc(f.properties.name) + " khan", { sticky: true }); }
      }).addTo(map);
    }
    if (open.roads && open.roads.ways) {
      var cls = open.roads.manifest.classes, W = [4, 3.5, 3, 2, 1.2], C = ["#475569", "#475569", "#64748B", "#94A3B8", "#B6C0CF"];
      open.roads.ways.forEach(function (w) {
        var pts = w[2].map(function (p) { return [p[1], p[0]]; });
        root.L.polyline(pts, { color: C[w[0]] || "#B6C0CF", weight: W[w[0]] || 1.2, opacity: 0.8, interactive: false }).addTo(map);
      });
    }
  }

  // ---------------------------------------------------------------- wiring
  function parseLatLng(q) {
    var m = String(q).trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
    return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
  }
  function wire() {
    var s = $("exSearch"), list = $("exResults");
    function close() { list.hidden = true; list.innerHTML = ""; }
    s.addEventListener("input", function () {
      var ll = parseLatLng(s.value);
      if (ll) { list.hidden = false; list.innerHTML = '<li role="option"><button type="button" data-go="' + ll.lat + "," + ll.lng + '">Analyse ' + esc(ll.lat + ", " + ll.lng) + "</button></li>"; return; }
      var res = US.open.searchPlaces(s.value, 8);
      if (!res.length) { list.hidden = s.value.trim().length < 2; list.innerHTML = s.value.trim().length < 2 ? "" : '<li class="ex-none">No match. Try another spelling, or click the map.</li>'; return; }
      list.hidden = false;
      list.innerHTML = res.map(function (r) {
        return '<li role="option"><button type="button" data-go="' + r.lat + "," + r.lng + '" data-label="' + esc(r.label) + '"><strong>' + esc(r.label) + "</strong><span>" + esc(r.sub) + "</span></button></li>";
      }).join("");
    });
    s.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { var b = list.querySelector("button"); if (b) { e.preventDefault(); b.click(); } }
      if (e.key === "Escape") close();
    });
    list.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-go]"); if (!b) return;
      var p = b.dataset.go.split(",").map(Number);
      s.value = b.dataset.label || ""; close();
      if (map) map.setView(p, 16);
      analysePoint(p[0], p[1], b.dataset.label);
    });
    $("exRadius").addEventListener("change", function (e) {
      radius = Number(e.target.value);
      if (gapOn) { gapOn = false; clearGap(); $("exGapBtn").textContent = "Show opportunity map"; $("exGapOut").innerHTML = ""; }
      if (current) analysePoint(current.lat, current.lng, current.label, true);
    });
    $("exShowComp").addEventListener("change", function (e) { showCompetitors = e.target.checked; drawEvidence(); });
    $("exShowDrv").addEventListener("change", function (e) { showDrivers = e.target.checked; drawEvidence(); });
    $("exShowLs").addEventListener("change", function (e) { showListings = e.target.checked; drawListings(); });
    $("exploreRoot").addEventListener("click", onAction);
    $("exGapBtn").addEventListener("click", toggleGap);
  }

  // ---------------------------------------------------------------- analysis
  function nearestName(lat, lng) {
    var l = US.open.placesWithin(lat, lng, 250, null) || [];
    var named = l.filter(function (p) { return p.name; })[0];
    return named ? named.name : null;
  }

  function analysePoint(lat, lng, label, keepSelection) {
    var b = biz();
    if (!b) { renderNoBusiness(); return; }
    var a = US.scoring.analyze({ lat: lat, lng: lng, radius: radius, business: b });
    if (!a.ok) { toast(a.error); return; }
    var near = US.sites.list(b.id).filter(function (s) { return US.geo.haversine(lat, lng, s.lat, s.lng) < 40; })[0] || null;
    current = { lat: lat, lng: lng, analysis: a, siteId: near ? near.id : null, label: label || nearestName(lat, lng), listing: null };
    drawPick(); drawEvidence(); renderAnalysis();
    var hint = $("exHint"); if (hint) hint.hidden = true;
  }

  function showSaved(siteId) {
    var s = US.sites.get(siteId); if (!s) return;
    current = { lat: s.lat, lng: s.lng, analysis: s.analysis, siteId: s.id, label: s.name, fromSnapshot: true };
    if (map) map.setView([s.lat, s.lng], Math.max(map.getZoom(), 15));
    drawPick(); drawEvidence(); renderAnalysis();
  }

  // ---------------------------------------------------------------- map layers
  function dot(color, size) { return root.L.divIcon({ className: "", html: '<span class="ex-dot" style="background:' + color + ";width:" + size + "px;height:" + size + 'px"></span>', iconSize: [size, size], iconAnchor: [size / 2, size / 2] }); }
  function drawPick() {
    if (!map) return; layers.pick.clearLayers();
    if (!current) return;
    root.L.circle([current.lat, current.lng], { radius: current.analysis.radius, color: "#2563EB", weight: 2, opacity: 0.8, fillOpacity: 0.05, interactive: false }).addTo(layers.pick);
    root.L.marker([current.lat, current.lng], { icon: root.L.divIcon({ className: "", html: '<div class="us-marker selected">' + (current.analysis.score === null ? "—" : current.analysis.score) + "</div>", iconSize: [38, 38], iconAnchor: [19, 19] }), keyboard: false }).addTo(layers.pick);
  }
  function drawEvidence() {
    if (!map) return; layers.evidence.clearLayers();
    if (!current) return;
    var a = current.analysis, b = biz(); if (!b) return;
    var type = US.types.get(b.typeId); if (!type) return;
    if (showCompetitors) (US.open.placesWithin(a.lat, a.lng, a.radius, type.competitorSubs || []) || []).slice(0, 150).forEach(function (p) {
      root.L.marker([p.lat, p.lng], { icon: dot("#c25949", 9), keyboard: false }).bindTooltip(esc(p.name || "Competitor") + " · " + Math.round(p.d) + " m", { direction: "top" }).addTo(layers.evidence);
    });
    if (showDrivers && (type.driverSubs || []).length) (US.open.placesWithin(a.lat, a.lng, a.radius, type.driverSubs) || []).slice(0, 150).forEach(function (p) {
      root.L.marker([p.lat, p.lng], { icon: dot("#0D9488", 9), keyboard: false }).bindTooltip(esc(p.name || "Customer magnet") + " · " + Math.round(p.d) + " m", { direction: "top" }).addTo(layers.evidence);
    });
  }
  function drawSaved() {
    if (!map) return; layers.saved.clearLayers();
    var b = biz(); if (!b) return;
    US.sites.list(b.id).forEach(function (s) {
      var sc = s.analysis && s.analysis.score !== null ? s.analysis.score : "—";
      var m = root.L.marker([s.lat, s.lng], { icon: root.L.divIcon({ className: "", html: '<div class="us-marker saved ' + esc(s.status) + '" title="' + esc(s.name) + '">' + sc + "</div>", iconSize: [34, 34], iconAnchor: [17, 17] }), keyboard: false });
      m.bindTooltip(esc(s.name) + " · " + sc + " · " + esc(s.status), { direction: "top", offset: [0, -14] });
      m.on("click", function (e) { root.L.DomEvent.stopPropagation(e); showSaved(s.id); });
      m.addTo(layers.saved);
    });
  }

  // ---------------------------------------------------------------- opportunity (gap) map
  var gapOn = false, gapBusy = false;
  var RAMP = ["#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#1c5cab", "#104281"];
  function gapColor(v) { return RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.round(v / 100 * (RAMP.length - 1))))]; }
  function clearGap() { if (layers.gap) layers.gap.clearLayers(); }
  function toggleGap() {
    var b = biz(); if (!b) { toast("Create a business first."); return; }
    if (gapOn) { gapOn = false; clearGap(); $("exGapBtn").textContent = "Show opportunity map"; $("exGapOut").innerHTML = ""; return; }
    if (gapBusy) return;
    if (!US.plans.can("feature.gapMap").ok) { US.ui.plans.showUpgrade(US.plans.can("feature.gapMap")); return; }
    gapBusy = true; $("exGapBtn").disabled = true; $("exGapProg").hidden = false;
    US.insight.opportunityMapAsync(b, radius, 4, function (p) { $("exGapBar").style.width = Math.round(p * 100) + "%"; }).then(function (m) {
      gapBusy = false; $("exGapBtn").disabled = false; $("exGapProg").hidden = true;
      if (!m) { toast("Open data is still loading."); return; }
      gapOn = true; $("exGapBtn").textContent = "Hide opportunity map"; drawGap(m);
    });
  }
  function drawGap(m) {
    if (!map) return; clearGap();
    m.points.forEach(function (p) {
      root.L.circle([p.lat, p.lng], { radius: 430, stroke: false, fillColor: p.eligible ? gapColor(p.score) : "#94A3B8", fillOpacity: p.eligible ? 0.5 : 0.16, interactive: false }).addTo(layers.gap);
    });
    var out = '<div class="ex-legend" aria-hidden="true"><span>0</span><i></i><span>100</span></div><p class="ex-muted">Suitability for your business at ' + m.radius + ' m. Grey = fails a must-have. Calculated, model ' + esc(m.modelVersion) + ".</p>";
    out += m.top.length ? '<ol class="ex-spots">' + m.top.map(function (p, i) {
      return '<li><button type="button" data-spot="' + p.lat + "," + p.lng + '" data-label="' + esc(p.label) + '"><span class="ex-sc">' + p.score + "</span><span>" + esc(p.label) + "<small>" + esc(p.khan || "") + " · " + p.competitors + " mapped competitors</small></span></button></li>";
    }).join("") + "</ol>" : '<p class="ex-muted">No point passes your must-haves. Loosen a requirement in the business brief.</p>';
    $("exGapOut").innerHTML = out;
  }

  // ---------------------------------------------------------------- panels
  function renderBizCard() {
    var b = biz(), el = $("exBiz"); if (!el) return;
    if (!b) { el.innerHTML = '<div class="ex-label">Scoring for</div><p class="ex-muted">Create a business first: every score depends on what you are opening.</p><button class="btn btn-primary btn-sm" data-biz-action="new">+ Create business</button>'; return; }
    var t = US.types.get(b.typeId);
    el.innerHTML = '<div class="ex-label">Scoring for</div><strong>' + esc(b.name) + "</strong><div class=\"ex-muted\">" + esc(t ? t.label : "") + " · " + esc(US.business.describeBudget(b.budget)) + "</div>" +
      (t && !t.tuned ? '<div class="ex-muted">Custom type: generic model.</div>' : "");
  }
  function renderSavedList() {
    var b = biz(), el = $("exSavedList"); if (!el) return;
    var sites = b ? US.sites.list(b.id) : [];
    $("exSavedBadge").textContent = sites.length;
    $("exCmpBadge").textContent = b ? US.sites.getCompare(b.id).length : 0;
    if (!sites.length) { el.innerHTML = '<p class="ex-muted">Nothing saved yet. Analyse a point, then choose “Save site”.</p>'; return; }
    el.innerHTML = '<ul class="ex-saved">' + sites.slice(0, 8).map(function (s) {
      return '<li><button type="button" data-show="' + esc(s.id) + '"><span class="ex-sc">' + (s.analysis && s.analysis.score !== null ? s.analysis.score : "—") + "</span><span>" + esc(s.name) + "<small>" + esc(s.khan ? s.khan.name : "") + " · " + esc(s.status) + "</small></span></button></li>";
    }).join("") + "</ul>" + (sites.length > 8 ? '<button class="btn btn-sm" data-nav="saved">All ' + sites.length + " →</button>" : "");
  }

  function renderNoBusiness() {
    var el = $("exAnalysis"); if (!el) return;
    el.innerHTML = '<div class="biz-empty"><h3>Choose a business to score locations for</h3><p>Scores depend on what you are opening and who your competitors are.</p><button class="btn btn-primary" data-biz-action="new">+ Create business</button></div>';
  }

  var benchNow = null;
  function factorRow(f) {
    var tag = US.prov.tag(f.status === "missing" ? null : f.value, { cls: "open", mode: "bundled", source: "OSM / WorldPop" });
    var pct = benchNow && benchNow.factors[f.key] !== null && benchNow.factors[f.key] !== undefined ? ' <span class="ex-pct">above ' + benchNow.factors[f.key] + '% of the city</span>' : "";
    var w = f.status === "missing" ? "left out" : Math.round(f.effWeight * 100) + "% weight";
    return '<li class="ex-factor' + (f.status === "missing" ? " missing" : "") + '"><div class="ex-f-head"><strong>' + esc(f.label) + "</strong><span class=\"ex-f-w\">" + w + "</span>" +
      '<span class="ex-f-v">' + (f.status === "missing" ? "No data" : f.value + "/100") + "</span></div>" +
      '<div class="ex-bar" role="img" aria-label="' + esc(f.label) + " " + (f.status === "missing" ? "no data" : f.value + " out of 100") + '"><span style="width:' + (f.status === "missing" ? 0 : f.value) + '%"></span></div>' +
      '<div class="ex-f-ev">' + esc(f.evidence) + pct + "</div>" + (f.note ? '<div class="ex-f-note">' + esc(f.note) + "</div>" : "") +
      '<div>' + US.prov.badge(tag) + "</div></li>";
  }
  function checkRow(c) {
    var sym = c.pass === true ? "✓" : c.pass === false ? "✗" : "?";
    var cls = c.pass === true ? "ok" : c.pass === false ? "bad" : "unk";
    var txt = US.ui.critText ? US.ui.critText(c.criterion) : c.kind;
    return '<li class="ex-check ' + cls + '"><span class="ex-sym" aria-hidden="true">' + sym + '</span><span class="sr-only">' + (c.pass === true ? "Met" : c.pass === false ? "Not met" : "Unknown") + ': </span>' +
      '<span><span class="wz-pill ' + c.strength + '">' + (c.strength === "must" ? "Must" : "Prefer") + "</span> " + esc(txt) + "<small>" + esc(c.note) + "</small></span></li>";
  }
  function placeList(title, list, total) {
    if (!list.length) return "";
    return '<div class="ex-near"><h4>' + esc(title) + " <small>(" + total + " within the radius)</small></h4><ul>" + list.slice(0, 5).map(function (p) { return "<li>" + esc(p.name) + " <small>" + p.d + " m</small></li>"; }).join("") + "</ul></div>";
  }

  function renderAnalysis() {
    var el = $("exAnalysis"); if (!el) return;
    renderSavedList(); renderBizCard();
    if (!current) { el.innerHTML = ""; return; }
    var a = current.analysis, b = biz(), site = current.siteId ? US.sites.get(current.siteId) : null;
    benchNow = US.insight.benchmark(a);
    var stale = site && US.scoring.isStale(a);
    var elig = a.eligibility;
    var eligHtml = !a.checks.length ? "" : elig.eligible
      ? '<div class="ex-banner ok">Meets every must-have you set' + (elig.unknownMust.length ? " that can be checked (" + elig.unknownMust.length + " could not be)." : ".") + "</div>"
      : '<div class="ex-banner bad">Fails ' + elig.failedMust.length + " must-have" + (elig.failedMust.length > 1 ? "s" : "") + ". It would be filtered out of your shortlist.</div>";
    var scoreTag = US.prov.tag(a.score, { cls: "calculated", mode: "estimated", source: a.modelVersion });
    var road = a.factors[3] && a.factors[3].raw && a.factors[3].raw.roadM !== null && a.factors[3].raw.roadM !== undefined ? Math.round(a.factors[3].raw.roadM) : null;

    el.innerHTML =
      '<div class="ex-panel"><div class="ex-p-head"><div><div class="eyebrow">' + (site ? "Saved site" : "Selected location") + "</div>" +
      '<h2 id="exTitle" tabindex="-1">' + esc(current.label || "Point at " + a.lat.toFixed(4) + ", " + a.lng.toFixed(4)) + "</h2>" +
      '<div class="ex-muted">' + esc(a.khan ? a.khan.name + " khan" : "Outside the mapped khans") + " · " + a.lat.toFixed(5) + ", " + a.lng.toFixed(5) + " · " + a.radius + " m catchment</div></div>" +
      '<div class="ex-score" aria-label="Suitability score ' + (a.score === null ? "unavailable" : a.score + " out of 100") + '"><strong>' + (a.score === null ? "—" : a.score) + "</strong><span>/100</span></div></div>" +
      '<div class="ex-chips"><span class="ex-conf ' + a.confidence + '">' + esc(a.confidence) + " confidence</span>" + US.prov.badge(scoreTag) +
      '<span class="ex-muted">Suitability for ' + esc(a.typeLabel) + ", relative to Phnom Penh. Not a probability of success.</span></div>" +
      (benchNow ? '<p class="ex-bench"><strong>How it compares:</strong> ' + esc(benchNow.text) + "</p>" : "") +
      '<p class="ex-muted">' + esc(a.confidenceReason) + (a.thinCoverage.length ? " Thinly mapped: " + esc(a.thinCoverage.join("; ")) + "." : "") + "</p>" +
      (stale ? '<div class="ex-banner warn">This analysis used an older model or data version. <button class="wz-link" data-reanalyse="' + esc(site.id) + '">Re-run it</button></div>' : "") +
      (current.fromSnapshot ? '<div class="ex-muted">Snapshot from ' + esc(new Date(a.computedAt).toLocaleDateString()) + ". <button class=\"wz-link\" data-reanalyse=\"" + esc(current.siteId) + '">Re-run at ' + radius + " m</button></div>" : "") +
      eligHtml +
      '<div class="ex-cols"><section><h3>Why this score</h3><ul class="ex-factors">' + a.factors.map(factorRow).join("") + "</ul>" +
      '<details class="ex-how"><summary>How the score is built</summary><p>S = 0.25·Population + 0.25·Target customers + 0.20·Competition + 0.15·Accessibility + 0.15·Facilities (model ' + esc(a.modelVersion) + '). A factor with no usable data is left out and the others are re-weighted. Budget is never part of the score.</p></details></section>' +
      "<section>" + (a.checks.length ? "<h3>Your requirements</h3><ul class=\"ex-checks\">" + a.checks.map(checkRow).join("") + "</ul>" : "") +
      "<h3>Around this point</h3>" +
      placeList("Competitors nearby", a.context.competitors, a.context.competitorCount) +
      placeList("Customer magnets nearby", a.context.drivers, a.context.driverCount) +
      (road !== null ? '<p class="ex-muted">Nearest mapped major road: ' + road + " m.</p>" : "") +
      (US.ui.area ? US.ui.area.profileHtml(a) + US.ui.area.riskHtml(a, { business: b, site: site }) : "") +
      '<p class="ex-muted">Data: ' + Object.keys(a.datasets).map(function (k) { return esc(k) + " " + esc(a.datasets[k].retrieved || ""); }).join(" · ") + "</p></section></div>" +
      listingBox() + '<div class="ex-actions">' + saveForm(site) + "</div></div>";
  }

  function listingBox() {
    var l = current && current.listing; if (!l) return "";
    return '<div class="ex-banner warn"><strong>Community listing, unverified.</strong> ' + esc(l.title) + " · $" + Math.round(l.price).toLocaleString("en-US") + (l.intent === "rent" ? " per month" : " for sale") + (l.areaSqm ? " · " + l.areaSqm + " m²" : "") +
      " · posted by " + esc(l.ownerName) + (l.contact ? " · contact " + esc(l.contact) : "") + ". UrbanScope has not checked the price, size or availability.</div>";
  }
  function drawListings() {
    if (!map || !layers.listings) return; layers.listings.clearLayers();
    if (!showListings) return;
    US.listings.approved().forEach(function (l) {
      var m = root.L.marker([l.lat, l.lng], { icon: root.L.divIcon({ className: "", html: '<div class="us-marker ls" title="' + esc(l.title) + '">⌂</div>', iconSize: [30, 30], iconAnchor: [15, 15] }), keyboard: false });
      m.bindTooltip(esc(l.title) + " · $" + Math.round(l.price).toLocaleString("en-US") + (l.intent === "rent" ? "/mo" : "") + " (unverified)", { direction: "top", offset: [0, -12] });
      m.on("click", function (e) { root.L.DomEvent.stopPropagation(e); focusPoint(l.lat, l.lng, l.title, l); });
      m.addTo(layers.listings);
    });
  }
  /** Open Explore on a point (used by listings). Optionally remembers the listing it came from. */
  function focusPoint(lat, lng, label, listing) {
    root.switchView("explore"); render();
    if (map) map.setView([lat, lng], 16);
    analysePoint(lat, lng, label);
    if (current && listing) { current.listing = listing; renderAnalysis(); }
  }
  function saveForm(site) {
    if (site) {
      var inCmp = US.sites.getCompare(site.businessId).indexOf(site.id) >= 0;
      return '<span class="ex-muted">Saved as <strong>' + esc(site.name) + "</strong>.</span>" +
        '<button class="btn btn-sm' + (inCmp ? " btn-soft" : "") + '" data-cmp="' + esc(site.id) + '">' + (inCmp ? "✓ In comparison (remove)" : "+ Add to comparison") + "</button>" +
        (US.ui.area ? US.ui.area.watchButton(site) : "") +
        '<button class="btn btn-sm" data-nav="saved">Open in saved sites →</button>';
    }
    var a = current.analysis, def = current.label || (a.khan ? "Site in " + a.khan.name : "New site");
    var ls = current.listing, bz = biz(), pre = ls && bz ? US.listings.asSiteInput(ls, bz) : null;
    return '<form class="ex-save" id="exSaveForm" novalidate><div class="field"><label for="exSName">Site name</label><input id="exSName" class="field-input" maxlength="80" value="' + esc(def) + '"></div>' +
      '<div class="field"><label for="exSRent">Price you were quoted <span class="wz-opt">optional · yours</span></label><div class="wz-money"><span>$</span><input id="exSRent" type="number" min="0" step="any" class="field-input" placeholder="per month" value="' + esc(pre && pre.rent !== null && pre.rent !== undefined ? pre.rent : "") + '"></div></div>' +
      '<div class="field"><label for="exSArea">Floor area (m²) <span class="wz-opt">optional · yours</span></label><input id="exSArea" type="number" min="0" step="any" class="field-input" value="' + esc(pre && pre.areaSqm ? pre.areaSqm : "") + '"></div>' +
      '<button type="submit" class="btn btn-primary">Save site</button><div class="wz-error" id="exSErr" role="alert"></div></form>';
  }

  // ---------------------------------------------------------------- actions
  function onAction(e) {
    var t;
    if ((t = e.target.closest("[data-spot]"))) { var sp = t.dataset.spot.split(",").map(Number); if (map) map.setView(sp, 15); analysePoint(sp[0], sp[1], t.dataset.label); return; }
    if ((t = e.target.closest("[data-show]"))) { showSaved(t.dataset.show); return; }
    if ((t = e.target.closest("[data-cmp]"))) {
      var r = US.ui.plans.toggleCompare(t.dataset.cmp);
      if (!r.ok) return;
      toast(r.added ? "Added to comparison" : "Removed from comparison"); renderAnalysis(); return;
    }
    if ((t = e.target.closest("[data-reanalyse]"))) {
      var res = US.sites.reanalyse(t.dataset.reanalyse, radius);
      if (!res.ok) { toast(res.error); return; }
      toast("Re-analysed"); showSaved(t.dataset.reanalyse); drawSaved(); return;
    }
  }
  doc.addEventListener("submit", function (e) {
    if (!e.target || e.target.id !== "exSaveForm") return;
    e.preventDefault();
    var b = biz(); if (!b || !current) return;
    var gate = US.plans.can("site.save"); if (!gate.ok) { US.ui.plans.showUpgrade(gate); return; }
    var r = US.sites.create({ businessId: b.id, name: $("exSName").value, lat: current.lat, lng: current.lng, radius: current.analysis.radius, rent: $("exSRent").value, areaSqm: $("exSArea").value });
    if (!r.ok) { $("exSErr").textContent = r.error; if (r.duplicateOf) { current.siteId = r.duplicateOf.id; } return; }
    toast("Saved “" + r.site.name + "”");
    if (typeof root.logActivity === "function") root.logActivity("save", "Saved site " + r.site.name);
    current.siteId = r.site.id; current.analysis = r.site.analysis; current.label = r.site.name;
    drawSaved(); renderAnalysis();
    if (typeof root.renderAll === "function") root.renderAll();
  });

  // ---------------------------------------------------------------- lifecycle
  function render() {
    build(); ensureMap();
    renderBizCard(); renderSavedList(); drawSaved(); drawListings();
    if (!biz() && current) { current = null; drawPick(); drawEvidence(); }
    if (current && biz() && current.analysis && current.analysis.typeId !== biz().typeId) { current = null; drawPick(); drawEvidence(); $("exAnalysis").innerHTML = ""; }
    if (!current) { var hint = $("exHint"); if (hint) hint.hidden = false; if (!biz()) renderNoBusiness(); }
  }
  doc.addEventListener("us:view", function (e) {
    if (e.detail && e.detail.view === "explore") {
      render();
      if (map) root.setTimeout(function () { map.invalidateSize(); }, 60);
    }
  });
  doc.addEventListener("us:open-ready", function () { US.scoring.resetReferences(); });

  /** Used by the top search box: open Explore and run the first match. */
  function search(q) {
    root.switchView("explore"); render();
    var s = $("exSearch"); if (!s) return;
    s.value = q; s.dispatchEvent(new root.Event("input"));
    var b = $("exResults").querySelector("button");
    if (b) b.click(); else toast("No place matches “" + q + "”.");
  }

  /** Open Explore on a specific saved site (used by the Saved view). */
  function focusSite(id) { root.switchView("explore"); render(); showSaved(id); }

  US.ui = US.ui || {};
  US.ui.explore = { search: search, rerender: function () { if (built && current) renderAnalysis(); }, render: render, focusSite: focusSite, focusPoint: focusPoint, currentPoint: function () { return current ? { lat: current.lat, lng: current.lng } : null; }, map: function () { return map; }, currentSiteId: function () { return current ? current.siteId : null; }, refresh: function () { if (built) { renderSavedList(); renderBizCard(); drawSaved(); } } };
})(typeof window !== "undefined" ? window : globalThis);
