/* Where2Open — Settings panels backed by the Phase A foundation.
 *  - "Your data": export / import everything this account has saved (user data class)
 *  - "Open datasets": what is bundled, where it came from, how fresh, its limits (open data class)
 */
(function (root) {
  "use strict";
  var US = root.US, esc = US.util.esc, doc = root.document;
  if (!doc) return;

  function fmt(n) { return Number(n).toLocaleString("en-US"); }

  function summarize(s) {
    var m = s.manifest || {};
    if (s.id === "khans") return "14 khan boundaries";
    if (s.id === "places") return fmt(m.total) + " places · " + fmt(m.named) + " named";
    if (s.id === "popgrid") return "≈" + fmt(m.total_people_in_grid) + " residents modelled · " + m.reference_year;
    if (s.id === "roads") return fmt(m.ways) + " road segments (trunk → tertiary)";
    if (s.id === "taxonomy") return US.open.taxonomy() ? US.open.taxonomy().subs.length + " place types" : "";
    return "";
  }

  function thinCoverage() {
    var d = US.open.has("places") && root.US_OPEN.places.manifest;
    var tax = US.open.taxonomy();
    if (!d || !tax) return "";
    var thin = tax.subs.filter(function (s) { return (d.counts[s.id] || 0) < 20; })
      .map(function (s) { return s.label + " (" + (d.counts[s.id] || 0) + ")"; });
    if (!thin.length) return "";
    return '<div class="ds-thin"><strong>Thinly mapped in OSM:</strong> ' + esc(thin.join(", ")) +
      ". Low counts here usually mean incomplete mapping, not that these places do not exist.</div>";
  }

  function renderOpenDatasets() {
    var el = doc.getElementById("openDatasetList");
    if (!el) return;
    var rows = US.open.status().map(function (s) {
      var t = US.prov.tag(s.loaded ? 1 : null, { cls: "open", mode: "bundled", source: s.licence, asOf: s.retrieved });
      var m = s.manifest || {};
      return '<div class="ds-row">' +
        '<div class="ds-head"><strong>' + esc(s.label) + "</strong> " +
        (s.loaded ? US.prov.badge(t) : '<span class="prov prov-mode-missing">Not loaded</span>') + "</div>" +
        (s.loaded ? '<div class="ds-meta">' + esc(summarize(s)) +
          (s.retrieved ? " · retrieved/reference " + esc(String(s.retrieved)) : "") +
          (s.licence ? " · " + esc(s.licence) : "") + "</div>" : '<div class="ds-meta">This dataset failed to load; features that need it will show “No data”.</div>') +
        (m.limitations ? '<details class="ds-lim"><summary>Limitations</summary><p>' + esc(m.limitations) + "</p></details>" : "") +
        "</div>";
    });
    el.innerHTML = rows.join("") + thinCoverage();
  }

  function renderStorageNote() {
    var el = doc.getElementById("yourDataNote");
    if (!el) return;
    var persistent = US.storage.isPersistent();
    el.innerHTML = persistent
      ? "Saved in this browser under your account only. Export a copy to move to another device or keep a backup."
      : '<strong>Your browser is blocking storage.</strong> Work is kept only until you close this tab. Export a copy to keep it.';
  }

  function download(name, text) {
    var blob = new Blob([text], { type: "application/json" });
    var a = doc.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function say(msg) {
    var st = doc.getElementById("yourDataStatus");
    if (st) st.textContent = msg;
    if (typeof root.showToast === "function") root.showToast(msg);
  }

  function wire() {
    var ex = doc.getElementById("exportDataBtn"), im = doc.getElementById("importDataInput");
    if (ex) ex.addEventListener("click", function () {
      var dump = US.storage.exportAll();
      var n = Object.keys(dump.data).length;
      download("where2open-" + US.storage.userId().replace(/[^a-z0-9]+/g, "-") + "-" + US.util.now().slice(0, 10) + ".json", JSON.stringify(dump, null, 2));
      say("Exported " + n + " saved item" + (n === 1 ? "" : "s") + ".");
    });
    if (im) im.addEventListener("change", function () {
      var f = im.files && im.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var payload;
        try { payload = JSON.parse(String(reader.result)); } catch (e) { say("That file is not valid JSON."); return; }
        var replace = !!(doc.getElementById("importReplace") || {}).checked;
        var r = US.storage.importAll(payload, { replace: replace });
        if (!r.ok) { say(r.error); return; }
        say("Imported " + r.written + " item" + (r.written === 1 ? "" : "s") + ". Reloading…");
        setTimeout(function () { root.location.reload(); }, 600);   // rebuild in-memory state from storage
      };
      reader.readAsText(f);
      im.value = "";
    });
  }

  function init() { renderOpenDatasets(); renderStorageNote(); wire(); }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();
  doc.addEventListener("us:open-ready", renderOpenDatasets);

  US.ui = US.ui || {};
  US.ui.renderOpenDatasets = renderOpenDatasets;
})(typeof window !== "undefined" ? window : globalThis);
