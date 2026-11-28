/* UrbanScope — Analytics for the active business, drawn from saved sites + open data.
 *
 * Chart choices (dataviz method): magnitude -> ranked bars and a sequential heat grid (one blue hue),
 * "where do I sit" -> histogram with the user's sites as the emphasis colour, price vs score -> scatter
 * with the budget band. No dual axes, no rainbow, no decorative colour: only ONE hue plus a neutral grey.
 * Every chart has a table view and hover/focus tooltips; values are never colour-only.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  // Sequential single hue (blue, light -> dark). Same hue family as the app's primary colour.
  var SEQ = ["#cde2fb", "#b7d3f6", "#9ec5f4", "#86b6ef", "#6da7ec", "#5598e7", "#3987e5", "#2a78d6", "#256abf", "#1c5cab", "#184f95", "#104281", "#0d366b"];
  var ACCENT = "#2563EB", GREY = "#CBD5E1", INK = "#172554", MUTED = "#64748B", TEAL = "#0D9488";
  var compareSite = null, radius = 1000;

  function $(id) { return doc.getElementById(id); }
  function biz() { return US.business.get(US.business.getActiveId()); }
  function seq(v) { return SEQ[Math.max(0, Math.min(SEQ.length - 1, Math.round(v / 100 * (SEQ.length - 1))))]; }
  function textOn(v) { return v >= 50 ? "#fff" : INK; }
  function sc(s) { return s.analysis && s.analysis.score !== null ? s.analysis.score : null; }

  function tableView(caption, head, rows) {
    return '<details class="viz-table"><summary>Table view</summary><table><caption class="sr-only">' + esc(caption) + "</caption><thead><tr>" +
      head.map(function (h) { return '<th scope="col">' + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + r.map(function (c, i) { return (i === 0 ? '<th scope="row">' : "<td>") + esc(c) + (i === 0 ? "</th>" : "</td>"); }).join("") + "</tr>"; }).join("") + "</tbody></table></details>";
  }
  function card(title, sub, body, wide) {
    return '<section class="viz-card' + (wide ? " wide" : "") + '"><h3>' + esc(title) + "</h3>" + (sub ? '<p class="viz-sub">' + sub + "</p>" : "") + body + "</section>";
  }
  function empty(msg) { return '<p class="viz-empty">' + msg + "</p>"; }

  // ---------------------------------------------------------------- KPI tiles
  function kpis(b, sites) {
    var scored = sites.filter(function (s) { return sc(s) !== null; }).sort(function (a, c) { return sc(c) - sc(a); });
    var best = scored[0], bm = best ? US.insight.benchmark(best.analysis) : null;
    var within = sites.filter(function (s) { return US.sites.fit(s, b).budget.status === "within"; }).length;
    var priced = sites.filter(function (s) { return s.rent !== null && s.rent !== undefined; }).length;
    var chosen = sites.filter(function (s) { return s.decision.outcome === "chosen"; }).length, rej = sites.filter(function (s) { return s.decision.outcome === "rejected"; }).length;
    function tile(label, value, note) { return '<div class="viz-tile"><div class="viz-tile-l">' + esc(label) + '</div><div class="viz-tile-v' + (value.length > 10 ? ' sm' : '') + '">' + esc(value) + '</div><div class="viz-tile-n">' + esc(note) + "</div></div>"; }
    return '<div class="viz-tiles">' +
      tile("Saved sites", String(sites.length), sites.length ? (sites.length - chosen - rej) + " still open" : "Save one from the map") +
      tile("Best score", best ? sc(best) + " / 100" : "—", best ? best.name : "No scored sites yet") +
      tile("Beats", bm && bm.overall !== null ? bm.overall + "%" : "—", bm ? "of inhabited Phnom Penh (best site)" : "needs a scored site") +
      tile("Within budget", priced ? within + " of " + priced : "—", priced ? "of sites with a price you entered" : "No prices entered") +
      tile("Decisions", chosen + " chosen · " + rej + " rejected", "recorded with a reason") + "</div>";
  }

  // ---------------------------------------------------------------- ranked bars (magnitude)
  function rankBars(sites) {
    var list = sites.filter(function (s) { return sc(s) !== null; }).sort(function (a, c) { return sc(c) - sc(a); });
    if (!list.length) return empty("No scored sites yet.");
    var W = 470, rowH = 30, labelW = 150, valW = 36, H = list.length * rowH + 6, barW = W - labelW - valW;
    var svg = '<svg class="viz-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Suitability score by saved site, highest first">';
    list.forEach(function (s, i) {
      var y = i * rowH + 4, v = sc(s), w = Math.max(2, barW * v / 100);
      var fill = s.decision.outcome === "chosen" ? TEAL : s.decision.outcome === "rejected" ? GREY : ACCENT;
      var tip = s.name + ": " + v + "/100, " + s.analysis.confidence + " confidence" + (s.decision.outcome !== "undecided" ? ", " + s.decision.outcome : "");
      svg += '<text x="' + (labelW - 8) + '" y="' + (y + 17) + '" text-anchor="end" class="viz-lbl">' + esc(s.name.length > 20 ? s.name.slice(0, 19) + "…" : s.name) + "</text>" +
        '<path tabindex="0" data-tip="' + esc(tip) + '" d="M' + labelW + " " + y + "h" + (w - 4) + "a4 4 0 0 1 4 4v14a4 4 0 0 1 -4 4h-" + (w - 4) + 'z" fill="' + fill + '"></path>' +
        '<text x="' + (labelW + w + 6) + '" y="' + (y + 17) + '" class="viz-val">' + v + "</text>";
    });
    svg += "</svg>";
    var legend = '<div class="viz-legend"><span><i style="background:' + ACCENT + '"></i>Open</span><span><i style="background:' + TEAL + '"></i>Chosen</span><span><i style="background:' + GREY + '"></i>Rejected</span></div>';
    return legend + svg + tableView("Suitability score by site", ["Site", "Score", "Confidence", "Decision"], list.map(function (s) { return [s.name, sc(s), s.analysis.confidence, s.decision.outcome]; }));
  }

  // ---------------------------------------------------------------- heat grid (sites x factors)
  function heat(sites) {
    var list = sites.filter(function (s) { return s.analysis; });
    if (!list.length) return empty("No sites to compare yet.");
    var keys = US.scoring.ORDER;
    var h = '<div class="viz-heat" role="table" aria-label="Factor scores by site"><div class="viz-heat-row head" role="row"><span role="columnheader">Site</span>' +
      keys.map(function (k) { return '<span role="columnheader">' + esc(US.scoring.LABELS[k].replace("Commercial ", "")) + "</span>"; }).join("") + "</div>";
    list.forEach(function (s) {
      h += '<div class="viz-heat-row" role="row"><span role="rowheader" class="viz-heat-name">' + esc(s.name) + "</span>" + keys.map(function (k) {
        var f = s.analysis.factors.filter(function (x) { return x.key === k; })[0];
        if (!f || f.status === "missing") return '<span role="cell" class="viz-cell nodata" tabindex="0" data-tip="' + esc(s.name + " · " + US.scoring.LABELS[k] + ": no data. " + (f ? f.evidence : "")) + '">No data</span>';
        return '<span role="cell" class="viz-cell" tabindex="0" style="background:' + seq(f.value) + ";color:" + textOn(f.value) + '" data-tip="' + esc(s.name + " · " + f.label + ": " + f.value + "/100. " + f.evidence) + '">' + f.value + "</span>";
      }).join("") + "</div>";
    });
    return h + "</div>" + '<div class="viz-ramp" aria-hidden="true"><span>0</span><i></i><span>100</span></div>';
  }

  // ---------------------------------------------------------------- distribution (where do I sit)
  function histogram(b, sites) {
    var type = US.types.get(b.typeId), dist = US.insight.cityDistribution(type, radius);
    if (!dist || !dist.n) return empty("Open data is still loading.");
    var bins = US.insight.histogram(dist, 10), max = Math.max.apply(null, bins.map(function (x) { return x.count; })) || 1;
    var W = 640, H = 220, padL = 34, padB = 34, padT = 24, innerW = W - padL - 10, innerH = H - padB - padT, bw = innerW / bins.length;
    var median = dist.scores[Math.floor((dist.scores.length - 1) / 2)];
    var mine = sites.filter(function (s) { return sc(s) !== null && s.analysis.radius === radius; });
    var svg = '<svg class="viz-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Distribution of scores across inhabited Phnom Penh, with your saved sites marked">';
    [0, 0.5, 1].forEach(function (f) { var y = padT + innerH * (1 - f); svg += '<line x1="' + padL + '" x2="' + (W - 10) + '" y1="' + y + '" y2="' + y + '" class="viz-grid"/><text x="' + (padL - 6) + '" y="' + (y + 4) + '" text-anchor="end" class="viz-axis">' + Math.round(100 * max / dist.n * f) + "%</text>"; });
    bins.forEach(function (bin, i) {
      var h = innerH * bin.count / max, x = padL + i * bw;
      svg += '<path tabindex="0" data-tip="' + esc(Math.round(100 * bin.count / dist.n) + "% of inhabited areas score " + bin.from + "–" + bin.to) + '" d="M' + (x + 1) + " " + (padT + innerH) + "v-" + Math.max(0, h - 4) + "a4 4 0 0 1 4 -4h" + (bw - 10) + "a4 4 0 0 1 4 4v" + Math.max(0, h - 4) + 'z" fill="' + SEQ[3] + '"></path>';
      svg += '<text x="' + (x + bw / 2) + '" y="' + (H - 16) + '" text-anchor="middle" class="viz-axis">' + bin.from + "</text>";
    });
    svg += '<line x1="' + (padL + innerW * median / 100) + '" x2="' + (padL + innerW * median / 100) + '" y1="' + padT + '" y2="' + (padT + innerH) + '" stroke="' + MUTED + '" stroke-dasharray="4 3"/><text x="' + (padL + innerW * median / 100 + 4) + '" y="' + (padT + 10) + '" class="viz-axis">city median ' + median + "</text>";
    mine.forEach(function (s, i) {
      var x = padL + innerW * sc(s) / 100;
      svg += '<g tabindex="0" data-tip="' + esc(s.name + ": " + sc(s) + " (above " + US.insight.pctRank(dist.scores, sc(s)) + "% of the city)") + '"><path d="M' + x + " " + (padT + innerH + 2) + "l-6 10h12z" + '" fill="' + ACCENT + '" stroke="#fff" stroke-width="2"></path>' +
        '<line x1="' + x + '" x2="' + x + '" y1="' + (padT + 4 + (i % 3) * 8) + '" y2="' + (padT + innerH) + '" stroke="' + ACCENT + '" stroke-width="2"/></g>';
    });
    svg += '<text x="' + (padL + innerW / 2) + '" y="' + (H - 2) + '" text-anchor="middle" class="viz-axis">Suitability score for ' + esc(type.label) + " (" + radius + " m)</text></svg>";
    var legend = '<div class="viz-legend"><span><i style="background:' + SEQ[3] + '"></i>Share of inhabited Phnom Penh (' + dist.n + " sample areas)</span><span><i style='background:" + ACCENT + "'></i>Your saved sites</span></div>";
    var note = mine.length < sites.length ? '<p class="viz-sub">' + (sites.length - mine.length) + " site(s) were analysed at another radius and are not marked.</p>" : "";
    return legend + svg + note + tableView("Score distribution", ["Score band", "Share of city"], bins.map(function (x) { return [x.from + "–" + x.to, Math.round(100 * x.count / dist.n) + "%"]; }));
  }

  // ---------------------------------------------------------------- price vs score
  function scatter(b, sites) {
    var pts = sites.filter(function (s) { return sc(s) !== null && s.rent !== null && s.rent !== undefined; });
    var missing = sites.length - pts.length;
    if (pts.length < 2) return empty("Enter prices on at least two saved sites to see price against score." + (missing ? " " + missing + " site(s) have no price." : ""));
    var bud = US.schema.normalizeBudget(b.budget);
    var maxP = Math.max.apply(null, pts.map(function (s) { return s.rent; }).concat(bud.max || 0)) * 1.1, minP = 0;
    var W = 470, H = 280, padL = 40, padB = 38, padT = 14, innerW = W - padL - 20, innerH = H - padB - padT;
    function X(p) { return padL + innerW * (p - minP) / (maxP - minP); }
    function Y(v) { return padT + innerH * (1 - v / 100); }
    var svg = '<svg class="viz-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Price you entered against suitability score, with your budget shaded">';
    if (bud.mode !== "none" && bud.max) {
      var x0 = X(bud.min || 0), x1 = X(bud.max);
      svg += '<rect x="' + x0 + '" y="' + padT + '" width="' + (x1 - x0) + '" height="' + innerH + '" fill="' + TEAL + '" opacity="0.12"/><text x="' + (x0 + 6) + '" y="' + (padT + 14) + '" class="viz-axis">your budget</text>';
    }
    [0, 50, 100].forEach(function (v) { svg += '<line x1="' + padL + '" x2="' + (W - 20) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="viz-grid"/><text x="' + (padL - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="viz-axis">' + v + "</text>"; });
    var ticks = 4;
    for (var i = 0; i <= ticks; i++) { var pv = Math.round(maxP * i / ticks / 100) * 100; svg += '<text x="' + X(pv) + '" y="' + (H - 18) + '" text-anchor="middle" class="viz-axis">$' + pv.toLocaleString() + "</text>"; }
    pts.forEach(function (s) {
      var fit = US.sites.fit(s, b).budget.status;
      svg += '<g tabindex="0" data-tip="' + esc(s.name + ": $" + Number(s.rent).toLocaleString() + ", score " + sc(s) + ", " + fit) + '"><circle cx="' + X(s.rent) + '" cy="' + Y(sc(s)) + '" r="7" fill="' + ACCENT + '" stroke="#fff" stroke-width="2"/>' +
        '<text x="' + (X(s.rent) + 11) + '" y="' + (Y(sc(s)) + 4) + '" class="viz-lbl">' + esc(s.name.length > 12 ? s.name.slice(0, 11) + "…" : s.name) + "</text></g>";
    });
    svg += '<text x="' + (padL + innerW / 2) + '" y="' + (H - 2) + '" text-anchor="middle" class="viz-axis">Price you entered (per month, or total if buying)</text></svg>';
    return svg + (missing ? '<p class="viz-sub">' + missing + " site(s) have no price and are not plotted.</p>" : "") +
      tableView("Price against score", ["Site", "Price", "Score", "Budget fit"], pts.map(function (s) { return [s.name, "$" + Number(s.rent).toLocaleString(), sc(s), US.sites.fit(s, b).budget.status]; }));
  }

  // ---------------------------------------------------------------- competitor mix around a site
  function mixChart(b, sites) {
    if (!sites.length) return empty("Save a site to see who competes around it.");
    var s = sites.filter(function (x) { return x.id === compareSite; })[0] || sites[0];
    compareSite = s.id;
    var type = US.types.get(b.typeId), mix = US.insight.competitorMix(s.lat, s.lng, s.analysis.radius, type);
    var sel = '<label class="viz-sel">Around <select id="vizSite" class="field-select">' + sites.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === s.id ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select></label>";
    if (!mix || !mix.total) return sel + empty("No mapped competitors within " + s.analysis.radius + " m. That can mean untapped demand, or a gap in OpenStreetMap.");
    var rows = mix.rows.slice(0, 8), max = rows[0].count, W = 470, rowH = 28, labelW = 150, H = rows.length * rowH + 6;
    var svg = '<svg class="viz-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Mapped competitors by kind near ' + esc(s.name) + '">';
    rows.forEach(function (r, i) {
      var y = i * rowH + 4, w = Math.max(2, (W - labelW - 50) * r.count / max);
      svg += '<text x="' + (labelW - 8) + '" y="' + (y + 16) + '" text-anchor="end" class="viz-lbl">' + esc(r.label) + '</text><path tabindex="0" data-tip="' + esc(r.label + ": " + r.count) + '" d="M' + labelW + " " + y + "h" + (w - 4) + "a4 4 0 0 1 4 4v12a4 4 0 0 1 -4 4h-" + (w - 4) + 'z" fill="' + SEQ[7] + '"></path><text x="' + (labelW + w + 6) + '" y="' + (y + 16) + '" class="viz-val">' + r.count + "</text>";
    });
    svg += "</svg>";
    return sel + '<p class="viz-sub">' + mix.total + " mapped competitors within " + s.analysis.radius + " m (" + mix.perKm2 + " per km²). Nearest: " + esc(mix.nearest.slice(0, 3).map(function (n) { return n.name + " " + n.d + " m"; }).join("; ")) + ".</p>" + svg +
      tableView("Competitors by kind", ["Kind", "Count"], mix.rows.map(function (r) { return [r.label, r.count]; }));
  }

  // ---------------------------------------------------------------- portfolio (table: more than 7 attributes)
  function portfolio() {
    var rows = US.insight.portfolio();
    if (!rows.length) return empty("No businesses yet.");
    return '<div class="viz-scroll"><table class="viz-portfolio"><thead><tr><th scope="col">Business</th><th scope="col">Type</th><th scope="col">Budget</th><th scope="col">Sites</th><th scope="col">Best score</th><th scope="col">Within budget</th><th scope="col">Chosen</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var active = r.business.id === US.business.getActiveId();
        return "<tr" + (active ? ' class="active"' : "") + '><th scope="row">' + esc(r.business.name) + (active ? ' <span class="biz-active">Active</span>' : "") + "</th><td>" + esc(r.typeLabel) + (r.tuned ? "" : " (custom)") + "</td><td>" + esc(US.business.describeBudget(r.business.budget)) + "</td><td>" + r.sites +
          "</td><td>" + (r.best ? esc(r.best.name) + " · " + r.best.analysis.score : "—") + "</td><td>" + (r.sites ? r.withinBudget + " of " + r.sites : "—") + "</td><td>" + (r.chosen ? esc(r.chosen.name) : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  // ---------------------------------------------------------------- page
  function render() {
    var host = $("analyticsRoot"); if (!host) return;
    var b = biz();
    var head = '<div class="page-heading"><div><div class="eyebrow">Analytics</div><h1 id="analytics-h" tabindex="-1">Your market picture</h1>' +
      "<p>Charts built from your saved sites and the open data. One colour for magnitude, grey for context. Every chart has a table view.</p></div>" +
      '<div class="page-actions"><button class="btn" data-open-report>Report</button><label class="viz-sel">Radius <select id="vizRadius" class="field-select"><option value="500">500 m</option><option value="1000">1 km</option><option value="2000">2 km</option></select></label></div></div>';
    if (!b) { host.innerHTML = head + '<div class="biz-empty"><h3>Create a business first</h3><p>Analytics are about your sites for your business.</p><button class="btn btn-primary" data-biz-action="new">+ Create business</button></div>'; return; }
    var sites = US.sites.list(b.id);
    host.innerHTML = head + '<div class="viz-root">' + kpis(b, sites) +
      '<div class="viz-grid2">' +
      card("Suitability by site", "Higher is a better fit for " + esc((US.types.get(b.typeId) || {}).label || "") + ", relative to Phnom Penh.", rankBars(sites)) +
      card("What drives each score", "Each cell is one factor, 0–100. Darker is higher; “No data” is never counted as zero.", heat(sites)) +
      card("Where your sites sit in the city", "Share of inhabited Phnom Penh at each score, with your saved sites marked.", histogram(b, sites), true) +
      card("Price against score", "Prices are ones you entered. UrbanScope has no verified rent data.", scatter(b, sites)) +
      card("Who competes nearby", "", mixChart(b, sites)) +
      card("Your businesses", "", portfolio(), true) + "</div></div>" +
      '<div class="viz-tip" id="vizTip" role="tooltip" hidden></div>';
    $("vizRadius").value = String(radius);
  }

  function wire() {
    var host = $("analyticsRoot"); if (!host) return;
    host.addEventListener("change", function (e) {
      if (e.target.id === "vizSite") { compareSite = e.target.value; render(); }
      if (e.target.id === "vizRadius") { radius = Number(e.target.value); render(); }
    });
    function show(e) {
      var t = e.target.closest ? e.target.closest("[data-tip]") : null, tip = $("vizTip"); if (!tip) return;
      if (!t) { tip.hidden = true; return; }
      tip.textContent = t.getAttribute("data-tip"); tip.hidden = false;
      var r = t.getBoundingClientRect(), host2 = $("analyticsRoot").getBoundingClientRect();
      tip.style.left = Math.max(8, Math.min(root.innerWidth - 280, e.clientX ? e.clientX + 12 : r.left)) + "px";
      tip.style.top = ((e.clientY ? e.clientY : r.top) + 14) + "px";
    }
    host.addEventListener("mouseover", show); host.addEventListener("mousemove", show); host.addEventListener("focusin", show);
    host.addEventListener("mouseout", function () { var tip = $("vizTip"); if (tip) tip.hidden = true; });
    host.addEventListener("focusout", function () { var tip = $("vizTip"); if (tip) tip.hidden = true; });
  }
  function init() { wire(); }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();
  doc.addEventListener("us:view", function (e) { if (e.detail && e.detail.view === "analytics") render(); });

  US.ui = US.ui || {};
  US.ui.analytics = { render: render };
})(typeof window !== "undefined" ? window : globalThis);
