/* Where2Open — Ideas & Gaps: for people with no business yet (and anyone curious).
 * Shows which kinds of business look under-served, and where, with the caveat that "under-served"
 * means "few MAPPED competitors". Starting from an idea pre-fills the business wizard.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  function $(id) { return doc.getElementById(id); }

  function card(i, rank) {
    var t = i.type;
    return '<article class="idea-card"><div class="idea-head"><span class="idea-rank" aria-hidden="true">' + rank + '</span><div><h3>' + esc(t.label) + '</h3><div class="ex-muted">' + esc(t.parentCat.replace("_", " ")) + " · " + i.mapped.toLocaleString("en-US") + " mapped citywide</div></div></div>" +
      '<div class="idea-meter" role="img" aria-label="' + i.gapShare + ' percent of inhabited areas under-served"><span style="width:' + i.gapShare + '%"></span></div>' +
      '<p><strong>' + i.gapShare + "%</strong> of inhabited areas have customers nearby but <strong>no mapped " + esc(t.label.toLowerCase()) + " competitor within 1 km</strong>. " + i.uncoveredShare + "% have none at all.</p>" +
      (i.topKhans.length ? '<div class="idea-khans"><span class="ex-label">Most under-served</span>' + i.topKhans.map(function (k) { return '<span class="idea-chip">' + esc(k.name) + " " + k.share + "%</span>"; }).join("") + "</div>" : "") +
      '<div class="biz-actions"><button type="button" class="btn btn-primary btn-sm" data-idea-start="' + esc(t.id) + '">Start a business like this</button></div></article>';
  }

  function render() {
    var host = $("ideasRoot"); if (!host) return;
    var res = US.insight.ideas(1000);
    var head = '<div class="page-heading"><div><div class="eyebrow">For people with no business yet</div><h1 id="ideas-h" tabindex="-1">Ideas &amp; gaps</h1>' +
      "<p>Which kinds of business look under-served in Phnom Penh, and where. Built from open data, so use it to decide where to look, not what to do.</p></div>" +
      '<div class="page-actions"><button class="btn" data-ideas-ask>Ask the assistant</button></div></div>';
    if (!res) { host.innerHTML = head + '<div class="biz-empty"><h3>Open data is still loading</h3><p>Give it a moment and open this page again.</p></div>'; return; }
    host.innerHTML = head +
      '<div class="ex-banner warn">' + esc(res.caveat) + "</div>" +
      '<div class="idea-grid">' + res.items.slice(0, 9).map(function (i, n) { return card(i, n + 1); }).join("") + "</div>" +
      (res.items.length > 9 ? '<details class="viz-table"><summary>All ' + res.items.length + " scored types</summary><table><thead><tr><th scope=\"col\">Type</th><th scope=\"col\">Under-served</th><th scope=\"col\">No mapped competitor</th><th scope=\"col\">Mapped citywide</th></tr></thead><tbody>" +
        res.items.map(function (i) { return '<tr><th scope="row">' + esc(i.type.label) + "</th><td>" + i.gapShare + "%</td><td>" + i.uncoveredShare + "%</td><td>" + i.mapped + "</td></tr>"; }).join("") + "</tbody></table></details>" : "") +
      (res.skipped.length ? '<details class="viz-table"><summary>Left out: too thinly mapped to judge (' + res.skipped.length + ')</summary><p class="viz-sub">Fewer than 20 mapped places citywide, so a gap here would mostly reflect missing map data: ' +
        esc(res.skipped.map(function (s) { return s.type.label + " (" + s.mapped + ")"; }).join(", ")) + ".</p></details>" : "") +
      '<p class="viz-sub">Method: ' + res.sample + " areas sampled in proportion to residents. A gap means no mapped competitor within 1 km <em>and</em> at least the city-median number of places that bring this kind of customer.</p>";
  }

  doc.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-idea-start]") : null;
    if (t) { if (US.ui.businesses) US.ui.businesses.newBusiness({ typeId: t.dataset.ideaStart }); return; }
    if (e.target.closest && e.target.closest("[data-ideas-ask]")) {
      if (typeof root.setChatMode === "function") root.setChatMode("preowner");
      root.switchView("copilot");
    }
  });
  doc.addEventListener("us:view", function (e) { if (e.detail && e.detail.view === "ideas") render(); });
  doc.addEventListener("us:open-ready", function () { if (US.insight) US.insight.reset(); });

  US.ui = US.ui || {};
  US.ui.ideas = { render: render };
})(typeof window !== "undefined" ? window : globalThis);
