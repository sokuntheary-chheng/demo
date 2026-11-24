/* UrbanScope — Saved sites (shortlist + decision record) and side-by-side Compare (2–4 sites).
 *
 * Columns / rows are grouped by data class so a reader always knows what is sourced (open),
 * what they typed (yours) and what the system worked out (calculated).
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  var STATUS = [["new", "New"], ["visiting", "Visiting"], ["negotiating", "Negotiating"], ["chosen", "Chosen"], ["rejected", "Rejected"]];
  var filter = { status: "all", sort: "score" };

  function $(id) { return doc.getElementById(id); }
  function toast(m) { if (typeof root.showToast === "function") root.showToast(m); }
  function biz() { return US.business.get(US.business.getActiveId()); }
  function tagUser() { return US.prov.badge(US.prov.tag(1, { cls: "user" })); }
  function tagOpen() { return US.prov.badge(US.prov.tag(1, { cls: "open", mode: "bundled" })); }
  function tagCalc() { return US.prov.badge(US.prov.tag(1, { cls: "calculated", mode: "estimated" })); }
  function money(n) { return n === null || n === undefined ? "—" : "$" + Number(n).toLocaleString("en-US"); }
  function refreshChrome() {
    if (typeof root.renderAll === "function") root.renderAll();
    if (US.ui.explore) US.ui.explore.refresh();
  }

  // ================================================================ SAVED
  function verdictChip(v) {
    var map = { within: ["ok", "Within budget"], stretch: ["warn", "Stretch"], over: ["bad", "Over budget"], under: ["warn", "Below your minimum"], unknown: ["unk", "No price"], none: ["unk", "No budget set"] };
    var m = map[v.status] || ["unk", v.status];
    return '<span class="sv-chip ' + m[0] + '" title="' + esc(v.note) + '">' + m[1] + "</span>";
  }
  function areaChip(v) {
    if (v.status === "none") return "";
    var map = { within: ["ok", "Size fits"], under: ["bad", "Too small"], over: ["warn", "Larger than wanted"], unknown: ["unk", "No size"] };
    var m = map[v.status] || ["unk", v.status];
    return '<span class="sv-chip ' + m[0] + '" title="' + esc(v.note) + '">' + m[1] + "</span>";
  }
  function miniFactors(a) {
    return '<ul class="sv-mini" aria-label="Factor scores">' + a.factors.map(function (f) {
      return "<li><span>" + esc(f.label.split(" ")[0]) + '</span><span class="ex-bar sm"><span style="width:' + (f.status === "missing" ? 0 : f.value) + '%"></span></span><b>' + (f.status === "missing" ? "n/a" : f.value) + "</b></li>";
    }).join("") + "</ul>";
  }
  function points(site, side) {
    var arr = side === "con" ? site.cons : site.pros, label = side === "con" ? "Cons" : "Pros";
    return '<div class="sv-pts ' + side + '"><h4>' + label + " " + tagUser() + "</h4><ul>" + arr.map(function (p) {
      return "<li>" + esc(p.text) + '<button type="button" class="wz-x" data-rmpt="' + esc(p.id) + '" data-side="' + side + '" aria-label="Remove ' + esc(p.text) + '">×</button></li>';
    }).join("") + '</ul><div class="sv-add"><input type="text" maxlength="200" class="field-input" placeholder="Add a ' + (side === "con" ? "con" : "pro") + '" data-newpt="' + side + '" aria-label="Add a ' + side + '"><button type="button" class="btn btn-sm" data-addpt="' + side + '">Add</button></div></div>';
  }
  function decision(site) {
    var d = site.decision;
    return '<div class="sv-dec"><h4>Decision ' + tagUser() + "</h4>" +
      '<div class="sv-dec-btns" role="group" aria-label="Decision">' +
      [["chosen", "Choose this site"], ["rejected", "Reject"], ["undecided", "Undecided"]].map(function (o) {
        return '<button type="button" class="btn btn-sm' + (d.outcome === o[0] ? " btn-primary" : "") + '" data-decide="' + o[0] + '" aria-pressed="' + (d.outcome === o[0]) + '">' + o[1] + "</button>";
      }).join("") + "</div>" +
      '<input type="text" class="field-input" data-reason maxlength="500" placeholder="Why? (required to choose or reject)" value="' + esc(d.reason) + '" aria-label="Reason for decision">' +
      (d.decidedAt ? '<div class="ex-muted">Decided ' + esc(new Date(d.decidedAt).toLocaleDateString()) + "</div>" : "") + "</div>";
  }

  function riskLine(s, b) {
    if (!US.area) return "";
    var r = US.area.risks(s.analysis, { business: b, site: s });
    return '<div class="sv-risk"><span class="sv-chip ' + (r.high ? "bad" : r.watch ? "warn" : "unk") + '">' + r.high + " problem" + (r.high === 1 ? "" : "s") + " · " + r.watch + " to check</span> " +
      (r.items[0] ? '<span class="ex-muted">' + esc(r.items[0].title) + (r.items.length > 1 ? " and " + (r.items.length - 1) + " more" : "") + "</span> " : "") +
      '<button type="button" class="wz-link" data-onmap>See risks on the map</button> ' + (US.ui.area ? US.ui.area.watchButton(s) : "") + "</div>";
  }
  function savedCard(s, b, inCmp) {
    var a = s.analysis, f = US.sites.fit(s, b), stale = US.scoring.isStale(a);
    return '<article class="sv-card ' + esc(s.status) + '" data-site="' + esc(s.id) + '">' +
      '<div class="sv-head"><div class="sv-score ' + esc(a.confidence) + '" title="' + esc(a.confidenceReason) + '"><strong>' + (a.score === null ? "—" : a.score) + "</strong><small>" + esc(a.confidence) + "</small></div>" +
      '<div class="sv-title"><h3>' + esc(s.name) + "</h3><div class=\"ex-muted\">" + esc(s.khan ? s.khan.name : "Outside khans") + " · " + a.radius + " m · analysed " + esc(new Date(a.computedAt).toLocaleDateString()) + "</div>" +
      (stale ? '<span class="sv-chip warn">Older model/data</span> ' : "") + (a.eligibility && !a.eligibility.eligible ? '<span class="sv-chip bad">Fails a must-have</span>' : "") + "</div>" +
      '<div class="sv-top-actions"><label class="sv-cmp"><input type="checkbox" data-cmp' + (inCmp ? " checked" : "") + '> Compare</label>' +
      '<button type="button" class="btn btn-sm" data-onmap>Map</button><button type="button" class="btn btn-sm" data-reanalyse>Re-analyse</button><button type="button" class="btn btn-sm danger" data-remove>Remove</button></div></div>' +
      miniFactors(a) + riskLine(s, b) +
      '<div class="sv-grid"><div class="sv-yours"><h4>Your numbers ' + tagUser() + "</h4>" +
      '<div class="sv-fields"><label>Status<select class="field-select" data-field="status">' + STATUS.map(function (o) { return '<option value="' + o[0] + '"' + (s.status === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" +
      '<label>Price ($)<input type="number" min="0" step="any" class="field-input" data-field="rent" value="' + (s.rent === null || s.rent === undefined ? "" : s.rent) + '" placeholder="not entered"></label>' +
      '<label>Area (m²)<input type="number" min="0" step="any" class="field-input" data-field="areaSqm" value="' + (s.areaSqm === null || s.areaSqm === undefined ? "" : s.areaSqm) + '" placeholder="not entered"></label></div>' +
      '<div class="sv-chips">' + verdictChip(f.budget) + areaChip(f.area) + "</div>" +
      '<label class="sv-notes">Notes<textarea class="field-input" rows="2" maxlength="1000" data-field="notes" placeholder="Visit notes, landlord terms…">' + esc(s.notes) + "</textarea></label></div>" +
      '<div class="sv-judge">' + points(s, "pro") + points(s, "con") + "</div></div>" + decision(s) + "</article>";
  }

  function renderSaved() {
    var host = $("savedRoot"); if (!host) return;
    var b = biz();
    var head = '<div class="page-heading"><div><div class="eyebrow">Shortlist &amp; decisions</div><h1 id="saved-h" tabindex="-1">Saved sites</h1>' +
      "<p>Your candidate locations" + (b ? " for <strong>" + esc(b.name) + "</strong>" : "") + ". Record prices, pros, cons and the reason you chose or rejected each.</p></div>" +
      '<div class="page-actions"><button class="btn" data-open-report>Report</button><button class="btn" data-nav="explore">Find more on the map</button><button class="btn btn-primary" data-nav="compare">Compare sites</button></div></div>';
    if (!b) { host.innerHTML = head + '<div class="biz-empty"><h3>Create a business first</h3><p>Sites are saved against a business so scores and budgets make sense.</p><button class="btn btn-primary" data-biz-action="new">+ Create business</button></div>'; return; }
    var all = US.sites.list(b.id), cmp = US.sites.getCompare(b.id);
    if (!all.length) { host.innerHTML = head + '<div class="biz-empty"><div class="biz-empty-icon" aria-hidden="true">📍</div><h3>No saved sites yet</h3><p>Open the map, click a location you are considering and choose “Save site”.</p><button class="btn btn-primary" data-nav="explore">Open the map</button></div>'; return; }
    var list = all.filter(function (s) { return filter.status === "all" || s.status === filter.status; });
    list.sort(function (x, y) {
      if (filter.sort === "name") return x.name.localeCompare(y.name);
      if (filter.sort === "newest") return String(y.createdAt).localeCompare(String(x.createdAt));
      return (y.analysis.score === null ? -1 : y.analysis.score) - (x.analysis.score === null ? -1 : x.analysis.score);
    });
    var counts = {}; all.forEach(function (s) { counts[s.status] = (counts[s.status] || 0) + 1; });
    host.innerHTML = head +
      '<div class="sv-bar"><label>Show <select class="field-select" id="svStatus"><option value="all">All (' + all.length + ")</option>" + STATUS.map(function (o) { return '<option value="' + o[0] + '"' + (filter.status === o[0] ? " selected" : "") + ">" + o[1] + " (" + (counts[o[0]] || 0) + ")</option>"; }).join("") + "</select></label>" +
      '<label>Sort <select class="field-select" id="svSort"><option value="score"' + (filter.sort === "score" ? " selected" : "") + '>Best score</option><option value="newest"' + (filter.sort === "newest" ? " selected" : "") + '>Newest</option><option value="name"' + (filter.sort === "name" ? " selected" : "") + ">Name</option></select></label>" +
      '<span class="ex-muted">Scores are suitability for ' + esc((US.types.get(b.typeId) || {}).label || "") + ", relative to Phnom Penh. Not a probability of success.</span></div>" +
      (list.length ? '<div class="sv-list">' + list.map(function (s) { return savedCard(s, b, cmp.indexOf(s.id) >= 0); }).join("") + "</div>" : '<p class="ex-muted">No sites with this status.</p>');
  }

  function siteIdOf(el) { var c = el.closest("[data-site]"); return c ? c.dataset.site : null; }

  function wireSaved() {
    var host = $("savedRoot"); if (!host) return;
    host.addEventListener("click", function (e) {
      var t, id = siteIdOf(e.target);
      if ((t = e.target.closest("[data-onmap]")) && id) { US.ui.explore.focusSite(id); return; }
      if (e.target.closest("[data-reanalyse]") && id) { var r = US.sites.reanalyse(id); toast(r.ok ? "Re-analysed" : r.error); renderSaved(); refreshChrome(); return; }
      if (e.target.closest("[data-remove]") && id) {
        var s = US.sites.get(id);
        var go = function () { US.sites.remove(id); toast("Removed " + s.name); renderSaved(); refreshChrome(); };
        if (typeof root.openPhase1Confirm === "function") root.openPhase1Confirm("Remove “" + s.name + "”?", "Its notes, pros, cons and decision are removed with it.", go); else go();
        return;
      }
      if ((t = e.target.closest("[data-addpt]")) && id) {
        var inp = t.parentNode.querySelector("input"), r2 = US.sites.addPoint(id, t.dataset.addpt, inp.value);
        if (!r2.ok) { toast(r2.error); inp.focus(); return; }
        renderSaved(); return;
      }
      if ((t = e.target.closest("[data-rmpt]")) && id) { US.sites.removePoint(id, t.dataset.side, t.dataset.rmpt); renderSaved(); return; }
      if ((t = e.target.closest("[data-decide]")) && id) {
        var reason = e.target.closest(".sv-dec").querySelector("[data-reason]").value;
        var d = US.sites.setDecision(id, t.dataset.decide, reason);
        if (!d.ok) { toast(d.error); e.target.closest(".sv-dec").querySelector("[data-reason]").focus(); return; }
        toast(t.dataset.decide === "undecided" ? "Decision cleared" : "Decision recorded"); renderSaved(); refreshChrome();
      }
    });
    host.addEventListener("keydown", function (e) {
      var inp = e.target.closest("[data-newpt]");
      if (inp && e.key === "Enter") { e.preventDefault(); inp.parentNode.querySelector("[data-addpt]").click(); }
    });
    host.addEventListener("change", function (e) {
      var id = siteIdOf(e.target), t = e.target;
      if (t.id === "svStatus") { filter.status = t.value; renderSaved(); return; }
      if (t.id === "svSort") { filter.sort = t.value; renderSaved(); return; }
      if (!id) return;
      if (t.matches("[data-cmp]")) {
        var r = US.ui.plans.toggleCompare(id);
        if (!r.ok) { t.checked = false; return; }
        toast(r.added ? "Added to comparison" : "Removed from comparison"); refreshChrome(); return;
      }
      var field = t.dataset.field; if (!field) return;
      var patch = {}; patch[field] = t.value;
      var res = US.sites.update(id, patch);
      if (!res.ok) { toast(res.error); renderSaved(); return; }
      toast("Saved"); renderSaved(); refreshChrome();
    });
  }

  // ================================================================ COMPARE
  function bestIdx(values, dir) {
    var nums = values.map(function (v) { return typeof v === "number" ? v : null; });
    var present = nums.filter(function (v) { return v !== null; });
    if (present.length < 2) return [];
    var best = dir === "min" ? Math.min.apply(null, present) : Math.max.apply(null, present);
    if (present.every(function (v) { return v === best; })) return [];
    return nums.map(function (v, i) { return v === best ? i : -1; }).filter(function (i) { return i >= 0; });
  }
  function row(label, cells, opts) {
    opts = opts || {};
    var best = opts.best ? bestIdx(opts.raw || cells, opts.best) : [];
    return '<tr><th scope="row">' + esc(label) + (opts.hint ? '<small>' + esc(opts.hint) + "</small>" : "") + "</th>" + cells.map(function (c, i) {
      return '<td class="' + (best.indexOf(i) >= 0 ? "best" : "") + '">' + (opts.html ? c : esc(c === null || c === undefined ? "—" : c)) + "</td>";
    }).join("") + "</tr>";
  }
  function group(label, tag, cols) { return '<tr class="cmp-group"><th colspan="' + (cols + 1) + '">' + esc(label) + " " + tag + "</th></tr>"; }
  function factorVal(a, key) { var f = a.factors.filter(function (x) { return x.key === key; })[0]; return f && f.status !== "missing" ? f.value : null; }
  function bar(v) { return v === null ? '<span class="cmp-nodata">No data</span>' : '<span class="cmp-val">' + v + '</span><span class="ex-bar sm"><span style="width:' + v + '%"></span></span>'; }

  function renderCompare() {
    var host = $("compareRoot"); if (!host) return;
    var b = biz();
    var head = '<div class="page-heading"><div><div class="eyebrow">Side-by-side decision matrix</div><h1 id="compare-h" tabindex="-1">Compare sites</h1>' +
      "<p>Choose 2–" + US.sites.MAX_COMPARE + " saved sites. The best value in each row is highlighted; missing data is shown as “No data”, never zero.</p></div>" +
      '<div class="page-actions" id="cmpActions"></div></div>';
    if (!b) { host.innerHTML = head + '<div class="biz-empty"><h3>Create a business first</h3><button class="btn btn-primary" data-biz-action="new">+ Create business</button></div>'; return; }
    var all = US.sites.list(b.id);
    if (all.length < 2) {
      host.innerHTML = head + '<div class="biz-empty"><div class="biz-empty-icon" aria-hidden="true">⚖️</div><h3>Save at least two sites to compare</h3><p>You have ' + all.length + ' saved. Analyse and save locations on the map first.</p><button class="btn btn-primary" data-nav="explore">Open the map</button></div>';
      return;
    }
    var ids = US.sites.getCompare(b.id), sel = ids.map(function (id) { return US.sites.get(id); }).filter(Boolean);
    var picker = '<div class="cmp-picker" role="group" aria-label="Choose sites to compare">' + all.map(function (s) {
      var on = ids.indexOf(s.id) >= 0;
      return '<button type="button" class="choice' + (on ? " active" : "") + '" aria-pressed="' + on + '" data-pick="' + esc(s.id) + '">' + (on ? "✓ " : "") + esc(s.name) + " · " + (s.analysis.score === null ? "—" : s.analysis.score) + "</button>";
    }).join("") + "</div>";
    if (sel.length < US.sites.MIN_COMPARE) {
      host.innerHTML = head + picker + '<p class="ex-muted">Select at least ' + US.sites.MIN_COMPARE + " sites above.</p>"; $("cmpActions").innerHTML = ""; return;
    }
    var n = sel.length, A = sel.map(function (s) { return s.analysis; }), F = sel.map(function (s) { return US.sites.fit(s, b); });
    var radii = A.map(function (a) { return a.radius; }), mixed = radii.some(function (r) { return r !== radii[0]; });
    var table = '<div class="cmp-wrap"><table class="cmp-table"><caption class="sr-only">Comparison of ' + n + ' sites</caption><thead><tr><th scope="col">&nbsp;</th>' +
      sel.map(function (s) { return '<th scope="col"><div class="cmp-name">' + esc(s.name) + '</div><small>' + esc(s.khan ? s.khan.name : "") + '</small><button type="button" class="wz-x" data-unpick="' + esc(s.id) + '" aria-label="Remove ' + esc(s.name) + ' from comparison">×</button></th>'; }).join("") + "</tr></thead><tbody>" +
      group("Calculated", tagCalc(), n) +
      row("Suitability score", A.map(function (a) { return a.score === null ? null : a.score; }), { best: "max", hint: "of 100" }) +
      row("Confidence", A.map(function (a) { return a.confidence; })) +
      row("Must-haves", A.map(function (a) { return !a.checks.length ? "None set" : a.eligibility.eligible ? "All met" : "Fails " + a.eligibility.failedMust.length; })) +
      ["population", "target", "competition", "accessibility", "facilities"].map(function (k) {
        var vals = A.map(function (a) { return factorVal(a, k); });
        return row(US.scoring.LABELS[k], vals.map(bar), { html: true, best: "max", raw: vals });
      }).join("") +
      group("Open data", tagOpen(), n) +
      row("Residents in catchment", A.map(function (a) { return a.context.population === null || a.context.population === undefined ? null : Math.round(a.context.population); }), { best: "max", hint: "WorldPop 2020 estimate" }) +
      row("Competitors nearby", A.map(function (a) { return a.context.competitorCount; }), { best: "min", hint: "mapped in OSM" }) +
      row("Customer magnets nearby", A.map(function (a) { return a.context.driverCount; }), { best: "max", hint: "mapped in OSM" }) +
      row("Nearest major road (m)", A.map(function (a) { var x = a.factors[3].raw; return x && x.roadM !== null && x.roadM !== undefined ? Math.round(x.roadM) : null; }), { best: "min" }) +
      row("Bus stops nearby", A.map(function (a) { var x = a.factors[3].raw; return x ? x.bus : null; }), { best: "max" }) +
      row("Analysed at", A.map(function (a) { return a.radius + " m"; })) +
      group("Yours", tagUser(), n) +
      row("Price you entered", sel.map(function (s) { return money(s.rent); }), { best: "min", raw: sel.map(function (s) { return s.rent; }), hint: "lower is highlighted" }) +
      row("Budget fit", F.map(function (f) { return verdictChip(f.budget); }), { html: true }) +
      row("Size fit", F.map(function (f) { return areaChip(f.area) || "—"; }), { html: true }) +
      row("Floor area", sel.map(function (s) { return s.areaSqm === null || s.areaSqm === undefined ? null : s.areaSqm + " m²"; })) +
      row("Status", sel.map(function (s) { return s.status; })) +
      row("Pros", sel.map(function (s) { return s.pros.length ? "<ul>" + s.pros.map(function (p) { return "<li>" + esc(p.text) + "</li>"; }).join("") + "</ul>" : "—"; }), { html: true }) +
      row("Cons", sel.map(function (s) { return s.cons.length ? "<ul>" + s.cons.map(function (p) { return "<li>" + esc(p.text) + "</li>"; }).join("") + "</ul>" : "—"; }), { html: true }) +
      row("Decision", sel.map(function (s) { return s.decision.outcome === "undecided" ? "Undecided" : "<strong>" + esc(s.decision.outcome) + "</strong>: " + esc(s.decision.reason); }), { html: true }) +
      "</tbody></table></div>";

    var top = sel.slice().sort(function (x, y) { return (y.analysis.score || -1) - (x.analysis.score || -1); })[0];
    host.innerHTML = head + picker +
      (mixed ? '<div class="ex-banner warn">These sites were analysed at different radii (' + esc(radii.filter(function (r, i) { return radii.indexOf(r) === i; }).join(", ")) + ' m), so counts are not like-for-like. <button class="wz-link" data-rerun-all="' + radii[0] + '">Re-run all at ' + radii[0] + " m</button></div>" : "") +
      '<div class="ex-banner ok">Highest suitability score: <strong>' + esc(top.name) + "</strong> (" + (top.analysis.score === null ? "—" : top.analysis.score) + "). A higher score is not a decision. Check the price, pros and cons below.</div>" +
      table;
    $("cmpActions").innerHTML = '<button class="btn" id="cmpCopy">Copy decision brief</button><button class="btn btn-primary" id="cmpPrint">Print</button>';
  }

  function wireCompare() {
    var host = $("compareRoot"); if (!host) return;
    host.addEventListener("click", function (e) {
      var t;
      if ((t = e.target.closest("[data-pick]"))) { US.ui.plans.toggleCompare(t.dataset.pick); renderCompare(); refreshChrome(); return; }
      if ((t = e.target.closest("[data-unpick]"))) { US.sites.toggleCompare(t.dataset.unpick); renderCompare(); refreshChrome(); return; }
      if ((t = e.target.closest("[data-rerun-all]"))) {
        var b = biz(); US.sites.getCompare(b.id).forEach(function (id) { US.sites.reanalyse(id, Number(t.dataset.rerunAll)); });
        toast("Re-analysed at the same radius"); renderCompare(); return;
      }
      if (e.target.closest("#cmpPrint")) { root.print(); return; }
      if (e.target.closest("#cmpCopy")) {
        var biz0 = biz(), sites = US.sites.getCompare(biz0.id).map(US.sites.get);
        var text = US.sites.brief(sites, biz0);
        if (root.navigator.clipboard) root.navigator.clipboard.writeText(text).then(function () { toast("Decision brief copied"); }, function () { toast("Copy was blocked by the browser"); });
        else toast("Clipboard is not available in this browser");
      }
    });
  }

  // ================================================================ dashboard summary
  function renderDash() {
    var host = $("dashSites"); if (!host) return;
    var b = biz();
    if (!b) { host.innerHTML = '<p class="ex-muted">Create a business to start saving and scoring locations.</p>'; return; }
    var all = US.sites.list(b.id);
    if (!all.length) {
      host.innerHTML = '<p class="ex-muted">No sites saved for <strong>' + esc(b.name) + '</strong> yet.</p><button class="btn btn-primary btn-sm" data-nav="explore">Score a location on the map →</button>';
      return;
    }
    var top = all.slice().sort(function (x, y) { return (y.analysis.score === null ? -1 : y.analysis.score) - (x.analysis.score === null ? -1 : x.analysis.score); }).slice(0, 3);
    var chosen = all.filter(function (s) { return s.status === "chosen"; }).length, rejected = all.filter(function (s) { return s.status === "rejected"; }).length;
    host.innerHTML = '<p class="ex-muted">' + all.length + " saved · " + chosen + " chosen · " + rejected + " rejected · " + US.sites.getCompare(b.id).length + ' in comparison</p>' +
      '<ul class="ex-saved">' + top.map(function (s) {
        return '<li><button type="button" data-dash-site="' + esc(s.id) + '"><span class="ex-sc">' + (s.analysis.score === null ? "—" : s.analysis.score) + "</span><span>" + esc(s.name) + "<small>" + esc(s.khan ? s.khan.name : "") + " · " + esc(s.status) + "</small></span></button></li>";
      }).join("") + '</ul><div class="biz-actions"><button class="btn btn-sm" data-nav="saved">All saved sites</button><button class="btn btn-sm" data-nav="compare">Compare</button><button class="btn btn-primary btn-sm" data-nav="explore">Find more</button></div>';
  }
  doc.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-dash-site]") : null;
    if (t && US.ui.explore) US.ui.explore.focusSite(t.dataset.dashSite);
  });

  // ================================================================ lifecycle
  function render() { renderSaved(); renderCompare(); renderDash(); }
  function init() { wireSaved(); wireCompare(); }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();
  doc.addEventListener("us:view", function (e) {
    var v = e.detail && e.detail.view;
    if (v === "saved") renderSaved(); else if (v === "compare") renderCompare();
  });

  US.ui = US.ui || {};
  US.ui.sites = { render: render, renderSaved: renderSaved, renderCompare: renderCompare, renderDash: renderDash };
})(typeof window !== "undefined" ? window : globalThis);
