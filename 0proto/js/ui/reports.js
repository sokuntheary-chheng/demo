/* Where2Open — report modal: preview, print, download HTML (shareable) and CSV.
 * Pro feature in the demo. The report is built from stored analyses by US.reports (no second scoring path).
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  var scope = "all", cache = null;
  function toast(m) { if (typeof root.showToast === "function") root.showToast(m); }
  function slugName(s) { return String(s || "report").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "report"; }

  function build() {
    var b = US.business.get(US.business.getActiveId()); if (!b) return null;
    var ids = scope === "compare" ? US.sites.getCompare(b.id) : null;
    var user = US.storage.driver.get("userName") || "";
    return US.reports.build(b.id, { siteIds: ids, ownerName: user });
  }
  function download(name, text, type) {
    var a = doc.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name;
    doc.body.appendChild(a); a.click(); a.remove(); root.setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function open() {
    var b = US.business.get(US.business.getActiveId());
    if (!b) { toast("Create a business first."); return; }
    US.ui.plans.guard("feature.reports", null, function () {
      var sites = US.sites.list(b.id);
      if (!sites.length) { toast("Save at least one site to build a report."); return; }
      draw();
    });
  }
  function draw() {
    var r = build(); cache = r;
    var b = US.business.get(US.business.getActiveId()), cmp = US.sites.getCompare(b.id).length;
    US.ui.modal.open({ eyebrow: "Shareable report", title: "Location report: " + b.name, wide: true,
      body: '<div class="rp-bar"><label>Include <select id="rpScope" class="field-select"><option value="all">All saved sites (' + US.sites.list(b.id).length + ")</option><option value=\"compare\"" + (scope === "compare" ? " selected" : "") + ">Only sites in my comparison (" + cmp + ")</option></select></label>" +
        '<span class="ex-muted">Built from your saved analyses. Prices, pros, cons and decisions are what you entered.</span></div>' +
        (r && r.sites.length ? '<iframe class="rp-frame" id="rpFrame" title="Report preview" sandbox></iframe>' : '<p class="ex-muted">Nothing to include. Add sites to your comparison first.</p>'),
      footer: '<button type="button" class="btn btn-sm" data-us-close>Close</button><button type="button" class="btn btn-sm" data-rp-csv>Download CSV</button><button type="button" class="btn btn-sm" data-rp-html>Download HTML</button><button type="button" class="btn btn-primary btn-sm" data-rp-print>Print / save as PDF</button>' });
    var f = doc.getElementById("rpFrame"); if (f && r) f.srcdoc = US.reports.html(r);
    var sel = doc.getElementById("rpScope"); if (sel) sel.value = scope;
  }

  doc.addEventListener("click", function (e) {
    if (e.target.closest("[data-open-report]")) { open(); return; }
    if (e.target.closest("[data-rp-html]")) { if (!cache || !cache.sites.length) return; download(slugName(cache.business.name) + "-report.html", US.reports.html(cache), "text/html"); toast("Report downloaded. Open it in any browser or send it as a file."); return; }
    if (e.target.closest("[data-rp-csv]")) { US.ui.plans.guard("feature.csv", null, function () { if (!cache || !cache.sites.length) return; download(slugName(cache.business.name) + "-sites.csv", "﻿" + US.reports.csv(cache), "text/csv"); toast("CSV downloaded"); }); return; }
    if (e.target.closest("[data-rp-print]")) {
      if (!cache || !cache.sites.length) return;
      var fr = doc.createElement("iframe"); fr.setAttribute("aria-hidden", "true"); fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
      fr.onload = function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (err) { toast("Printing is blocked here. Use Download HTML instead."); } root.setTimeout(function () { fr.remove(); }, 2000); };
      doc.body.appendChild(fr); fr.srcdoc = US.reports.html(cache);
    }
  });
  doc.addEventListener("change", function (e) { if (e.target.id === "rpScope") { scope = e.target.value; draw(); } });

  US.ui = US.ui || {};
  US.ui.reports = { open: open };
})(typeof window !== "undefined" ? window : globalThis);
