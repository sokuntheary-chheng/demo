/* UrbanScope — shareable reports.
 *
 * Built from the SAME stored analyses the app shows (no second scoring path). A report states what it
 * is made of: the model, the dataset versions, what the person typed, and the caveats. The HTML output is
 * a self-contained file, so a founder can send it to a landlord, partner or adviser without a backend.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var esc = function (s) { return US.util.esc(s); };

  function dateStr(iso) { return iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""; }
  function money(n) { return n === null || n === undefined ? "—" : "$" + Math.round(n).toLocaleString("en-US"); }

  /** Plain data for a report. Pure function of what is stored. */
  function build(businessId, opts) {
    opts = opts || {};
    var b = US.business.get(businessId); if (!b) return null;
    var type = US.types.get(b.typeId);
    var sites = US.sites.list(b.id).sort(function (x, y) { return (y.analysis.score === null ? -1 : y.analysis.score) - (x.analysis.score === null ? -1 : x.analysis.score); });
    if (opts.siteIds) sites = sites.filter(function (s) { return opts.siteIds.indexOf(s.id) >= 0; });
    var datasets = {};
    sites.forEach(function (s) { Object.keys(s.analysis.datasets || {}).forEach(function (k) { datasets[k] = s.analysis.datasets[k]; }); });
    return {
      generatedAt: US.util.now(), business: b, typeLabel: type ? type.label : "", tuned: !!(type && type.tuned), budget: US.business.describeBudget(b.budget),
      owner: opts.ownerName || "", sites: sites.map(function (s) {
        return { site: s, fit: US.sites.fit(s, b), stale: US.scoring.isStale(s.analysis), visits: US.manage ? US.manage.visits.summary(s.id) : null };
      }),
      model: US.scoring.MODEL, datasets: datasets, scenarios: US.manage ? US.manage.scenarios.list(b.id).map(function (sc) { return { name: sc.name, r: US.planner.calc(sc.assumptions) }; }) : []
    };
  }

  var CSS = "body{font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#172554;max-width:880px;margin:24px auto;padding:0 16px}h1{margin:0 0 4px;font-size:24px}h2{font-size:17px;margin:26px 0 8px;border-bottom:2px solid #2563EB;padding-bottom:4px}h3{margin:0 0 4px;font-size:15px}" +
    ".muted{color:#64748B;font-size:12.5px}table{border-collapse:collapse;width:100%;font-size:13px;margin:8px 0}th,td{border-bottom:1px solid #E2E8F0;padding:6px 8px;text-align:left;vertical-align:top}th{background:#F1F5F9;font-size:11.5px;text-transform:uppercase;letter-spacing:.04em}" +
    ".site{border:1px solid #E2E8F0;border-left:4px solid #0D9488;border-radius:8px;padding:12px 14px;margin:12px 0;break-inside:avoid}.score{float:right;background:#172554;color:#fff;border-radius:8px;padding:4px 12px;font-weight:800;font-size:18px}" +
    ".note{background:#F1F5F9;border-left:3px solid #0D9488;padding:8px 12px;border-radius:6px;font-size:12.5px;margin:10px 0}.tag{display:inline-block;font-size:10.5px;font-weight:800;padding:1px 8px;border-radius:99px;background:#E7EEFC;color:#2563EB;text-transform:uppercase;margin-right:4px}" +
    "ul{margin:4px 0;padding-left:18px}.bar{display:inline-block;height:7px;border-radius:4px;background:#2563EB;vertical-align:middle}@media print{body{margin:0}.site{page-break-inside:avoid}}";

  function riskHtml(s, x) {
    if (!US.area) return "";
    var r = US.area.risks(s.analysis, { business: US.business.get(s.businessId), site: s }).items.filter(function (i) { return i.level !== "info"; });
    return r.length ? "<p><strong>Risks to check:</strong></p><ul>" + r.map(function (i) { return "<li>" + esc(i.title) + ": " + esc(i.detail) + "</li>"; }).join("") + "</ul>" : "";
  }
  function siteHtml(x) {
    var s = x.site, a = s.analysis;
    var rows = a.factors.map(function (f) {
      return "<tr><th scope='row'>" + esc(f.label) + "</th><td>" + (f.status === "missing" ? "<em>No data</em>" : f.value + "/100 <span class='bar' style='width:" + f.value * 0.6 + "px'></span>") + "</td><td>" + esc(f.evidence) + "</td></tr>";
    }).join("");
    return "<div class='site'><span class='score'>" + (a.score === null ? "—" : a.score) + "</span><h3>" + esc(s.name) + "</h3><div class='muted'>" + esc(s.khan ? s.khan.name + " khan · " : "") + esc(a.lat.toFixed(5) + ", " + a.lng.toFixed(5)) + " · " + a.radius + " m catchment · " + esc(a.confidence) + " confidence · status: " + esc(s.status) + "</div>" +
      "<table><thead><tr><th>Factor</th><th>Score</th><th>Evidence (open data)</th></tr></thead><tbody>" + rows + "</tbody></table>" +
      "<p><span class='tag'>Yours</span> Price " + esc(money(s.rent)) + " — " + esc(x.fit.budget.note) + (s.areaSqm ? " · " + s.areaSqm + " m²" : "") + "</p>" +
      (s.pros.length ? "<p><strong>Pros:</strong></p><ul>" + s.pros.map(function (p) { return "<li>" + esc(p.text) + "</li>"; }).join("") + "</ul>" : "") +
      (s.cons.length ? "<p><strong>Cons:</strong></p><ul>" + s.cons.map(function (p) { return "<li>" + esc(p.text) + "</li>"; }).join("") + "</ul>" : "") +
      (x.visits && x.visits.visits ? "<p class='muted'>" + x.visits.visits + " visit(s); last " + esc(dateStr(x.visits.lastVisit)) + (x.visits.avgPer10 !== null ? "; about " + x.visits.avgPer10 + " passers per 10 min" : "") + ".</p>" : "") +
      riskHtml(s, x) +
      (s.decision.outcome !== "undecided" ? "<p><strong>Decision: " + esc(s.decision.outcome) + "</strong> — " + esc(s.decision.reason) + "</p>" : "") +
      (x.stale ? "<p class='muted'>This analysis used an older model or data version.</p>" : "") + "</div>";
  }

  function html(r) {
    var b = r.business;
    var dsList = Object.keys(r.datasets).map(function (k) { return esc(k) + " (" + esc(r.datasets[k].licence || "") + ", " + esc(r.datasets[k].retrieved || "") + ")"; }).join("; ");
    return "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>" + esc(b.name) + " — location report</title><style>" + CSS + "</style></head><body>" +
      "<h1>" + esc(b.name) + "</h1><div class='muted'>Location report · " + esc(r.typeLabel) + (r.tuned ? "" : " (custom type, generic model)") + " · budget " + esc(r.budget) + " · generated " + esc(dateStr(r.generatedAt)) + (r.owner ? " by " + esc(r.owner) : "") + "</div>" +
      "<div class='note'><strong>How to read this.</strong> Scores (0–100) measure how well a location suits this business relative to inhabited Phnom Penh, using open data. They are not a forecast or a probability of success. Prices, sizes, pros, cons and decisions are what the author entered and were not verified by UrbanScope.</div>" +
      "<h2>Shortlist</h2><table><thead><tr><th>#</th><th>Site</th><th>Khan</th><th>Score</th><th>Confidence</th><th>Price (entered)</th><th>Budget fit</th><th>Status</th></tr></thead><tbody>" +
      r.sites.map(function (x, i) { var s = x.site; return "<tr><td>" + (i + 1) + "</td><th scope='row'>" + esc(s.name) + "</th><td>" + esc(s.khan ? s.khan.name : "") + "</td><td>" + (s.analysis.score === null ? "—" : s.analysis.score) + "</td><td>" + esc(s.analysis.confidence) + "</td><td>" + esc(money(s.rent)) + "</td><td>" + esc(x.fit.budget.note) + "</td><td>" + esc(s.status) + "</td></tr>"; }).join("") + "</tbody></table>" +
      "<h2>Site by site</h2>" + r.sites.map(siteHtml).join("") +
      (r.scenarios.length ? "<h2>Financial scenarios (planner)</h2><table><thead><tr><th>Scenario</th><th>Break-even customers/day</th><th>Profit/month at target</th><th>Payback</th><th>Cash needed</th></tr></thead><tbody>" + r.scenarios.map(function (s) {
        return "<tr><th scope='row'>" + esc(s.name) + "</th>" + (s.r.ok ? "<td>" + (s.r.breakEvenCustomersDay === null ? "—" : s.r.breakEvenCustomersDay.toFixed(1)) + "</td><td>" + esc(money(s.r.steadyProfit)) + "</td><td>" + (s.r.paybackMonths === null ? "not within 10 years" : s.r.paybackMonths + " months") + "</td><td>" + esc(money(s.r.cashNeeded)) + "</td>" : "<td colspan='4'>Incomplete</td>") + "</tr>"; }).join("") + "</tbody></table><p class='muted'>Calculated from the author's own assumptions. A planning aid, not a forecast.</p>" : "") +
      "<h2>Sources and method</h2><p class='muted'>Not covered: age, income and household data, flood and drainage, crime and safety, zoning and licences, real-world foot traffic and parking, building condition. Check these locally. Model " + esc(r.model) + ": S = 0.25·Population + 0.25·Target customers + 0.20·Competition + 0.15·Accessibility + 0.15·Facilities. A factor with no usable data is left out and the rest re-weighted. Open data: " + dsList + ". OpenStreetMap © contributors (ODbL); WorldPop 2020 (CC BY 4.0). OpenStreetMap coverage is uneven.</p>" +
      "<p class='muted'>Prototype report. UrbanScope is a demo; verify everything on site before committing money.</p></body></html>";
  }

  /** One row per site, for a spreadsheet. Values the person typed and values the system calculated are in separate columns. */
  function csv(r) {
    function q(v) { v = v === null || v === undefined ? "" : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }   // neutralise spreadsheet formulas
    var head = ["site", "khan", "lat", "lng", "radius_m", "score_calculated", "confidence_calculated", "population_factor", "target_factor", "competition_factor", "accessibility_factor", "facilities_factor", "price_entered", "area_sqm_entered", "budget_fit_calculated", "status_entered", "decision_entered", "decision_reason_entered", "model", "analysed_at"];
    var lines = [head.map(q).join(",")];
    r.sites.forEach(function (x) {
      var s = x.site, a = s.analysis, f = {}; a.factors.forEach(function (k) { f[k.key] = k.status === "missing" ? "" : k.value; });
      lines.push([s.name, s.khan ? s.khan.name : "", a.lat, a.lng, a.radius, a.score, a.confidence, f.population, f.target, f.competition, f.accessibility, f.facilities, s.rent, s.areaSqm, x.fit.budget.status, s.status, s.decision.outcome, s.decision.reason, a.modelVersion, a.computedAt].map(q).join(","));
    });
    return lines.join("\r\n");
  }

  US.reports = { build: build, html: html, csv: csv };
})(typeof window !== "undefined" ? window : globalThis);
