/* Where2Open — area profile, risks and area watch: HTML helpers used by Explore and Saved sites,
 * plus the dashboard "Area watch" card.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  function $(id) { return doc.getElementById(id); }
  function toast(m) { if (typeof root.showToast === "function") root.showToast(m); }
  function biz() { return US.business.get(US.business.getActiveId()); }
  function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
  function openTag() { return US.prov.badge(US.prov.tag(1, { cls: "open", mode: "bundled" })); }

  // ---------------------------------------------------------------- who is around + getting there
  function profileHtml(a) {
    var p = US.area.profile(a.lat, a.lng, a.radius);
    if (!p) return "";
    var m = p.mobility;
    return '<div class="ar-block"><h3>Who is around ' + openTag() + '</h3><p class="ex-muted">Within ' + a.radius + " m. Counts are places, not people.</p>" +
      '<ul class="ar-list"><li><strong>≈' + fmt(p.residents) + " residents</strong> <span class=\"ar-sub\">" + fmt(p.density) + " per km²" + (p.densityPercentile !== null ? " · denser than " + p.densityPercentile + "% of built-up areas" : "") + "</span></li>" +
      p.groups.map(function (g) { return "<li><strong>" + g.count + "</strong> " + esc(g.label.toLowerCase()) + ' <span class="ar-sub">' + (g.percentile !== null ? "more than " + g.percentile + "% of built-up areas" : "") + "</span></li>"; }).join("") + "</ul>" +
      '<h4 class="ar-h">Getting there</h4><ul class="ar-list"><li>Nearest mapped major road: <strong>' + (m.roadM === null ? "none within 600 m" : m.roadM + " m (" + esc(m.roadClass) + (m.roadName ? ", " + esc(m.roadName) : "") + ")") + "</strong></li>" +
      "<li><strong>" + m.busStops + "</strong> bus stops · <strong>" + m.parking + "</strong> mapped parking places · <strong>" + m.fuel + "</strong> fuel stations</li></ul>" +
      '<p class="ex-muted ar-note">No age, income or household data: the open sources used here do not include it, so Where2Open does not guess.</p></div>';
  }

  // ---------------------------------------------------------------- risks and unknowns
  function riskHtml(a, opts) {
    var r = US.area.risks(a, opts); if (!r.items.length && !r.notCovered.length) return "";
    var LV = { high: "Problem", watch: "Check", info: "Note" };
    return '<div class="ar-block"><h3>Risks &amp; unknowns</h3>' +
      (r.items.length ? '<ul class="ar-risks">' + r.items.map(function (x) {
        return '<li class="ar-risk ' + x.level + '"><span class="ar-lv">' + LV[x.level] + "</span><div><strong>" + esc(x.title) + "</strong><div>" + esc(x.detail) + '</div><span class="ar-src">' + (x.cls === "user" ? "Depends on your numbers" : "Calculated from open data") + "</span></div></li>";
      }).join("") + "</ul>" : '<p class="ex-muted">Nothing flagged from the data we have. That is not the same as safe.</p>') +
      '<details class="ar-uncovered"><summary>What Where2Open does not cover (' + r.notCovered.length + ")</summary><ul>" + r.notCovered.map(function (n) { return "<li><strong>" + esc(n[0]) + ":</strong> " + esc(n[1]) + "</li>"; }).join("") + "</ul></details></div>";
  }

  // ---------------------------------------------------------------- watch controls
  function watchButton(site) {
    var w = US.watch.forSite(site.id);
    return w ? '<button type="button" class="btn btn-sm btn-soft" data-watch-open>✓ Watching this area</button>' : '<button type="button" class="btn btn-sm" data-watch="' + esc(site.id) + '">Watch this area for changes</button>';
  }

  function renderDash() {
    var host = $("dashWatch"); if (!host) return;
    var b = biz();
    if (!b) { host.innerHTML = '<p class="ex-muted">Create a business, save a site, then watch its area for changes.</p>'; return; }
    var list = US.watch.list(b.id);
    if (!list.length) { host.innerHTML = '<p class="ex-muted">Not watching any area yet. On a saved site choose “Watch this area for changes”. Where2Open remembers today\'s picture (competitors, residents, score) and shows what changed when the open data is refreshed.</p>'; return; }
    host.innerHTML = '<ul class="mg-list">' + list.map(function (w) {
      var c = US.watch.check(w); if (!c) return "";
      var txt = c.changed ? c.changes.map(function (x) { return x.label + " " + (x.delta > 0 ? "+" : "") + x.delta; }).concat(c.added.length ? ["new: " + c.added.slice(0, 2).join(", ")] : [], c.removed.length ? ["gone: " + c.removed.slice(0, 2).join(", ")] : []).join(" · ") : "No change since " + new Date(c.since).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + " (open data retrieved " + esc(Object.keys(c.now.datasets).map(function (k) { return c.now.datasets[k]; })[0] || "") + ")";
      return '<li class="mg-item' + (c.changed ? " overdue" : "") + '"><div class="mg-main"><strong>' + esc(w.name) + '</strong><div class="ex-muted">' + esc(txt) + '</div></div>' +
        (c.changed ? '<button type="button" class="btn btn-sm" data-watch-seen="' + esc(w.id) + '">Mark seen</button>' : "") + '<button type="button" class="wz-x" data-watch-rm="' + esc(w.id) + '" aria-label="Stop watching ' + esc(w.name) + '">×</button></li>';
    }).join("") + '</ul><p class="ex-muted">Changes can only appear when Where2Open\'s open data is refreshed (the pipeline scripts re-download it). ' + openTag() + "</p>";
  }

  doc.addEventListener("click", function (e) {
    var t;
    if ((t = e.target.closest("[data-watch]"))) {
      var s = US.sites.get(t.dataset.watch); if (!s) return;
      var r = US.watch.create({ businessId: s.businessId, siteId: s.id, name: s.name, lat: s.lat, lng: s.lng, radius: s.analysis.radius });
      toast(r.ok ? "Watching the area around " + s.name : r.error);
      if (r.ok) { renderDash(); if (US.ui.explore) US.ui.explore.refresh(); if (US.ui.sites) US.ui.sites.renderSaved(); if (US.ui.explore) US.ui.explore.rerender(); }
      return;
    }
    if (e.target.closest("[data-watch-open]")) { root.switchView("overview"); return; }
    if ((t = e.target.closest("[data-watch-seen]"))) { US.watch.rebaseline(t.dataset.watchSeen); toast("Marked as seen"); renderDash(); return; }
    if ((t = e.target.closest("[data-watch-rm]"))) { US.watch.remove(t.dataset.watchRm); renderDash(); if (US.ui.sites) US.ui.sites.renderSaved(); }
  });

  US.ui = US.ui || {};
  US.ui.area = { profileHtml: profileHtml, riskHtml: riskHtml, watchButton: watchButton, renderDash: renderDash };
})(typeof window !== "undefined" ? window : globalThis);
