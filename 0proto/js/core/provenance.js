/* UrbanScope foundation — data provenance.
 *
 * Every value the UI shows belongs to exactly one CLASS and one MODE:
 *   class: open        sourced data (OSM, WorldPop, boundaries) — read-only for users
 *          user        entered by a person (rent, notes, visits, competitor observations)
 *          calculated  derived by the system (scores, comparisons, break-even) — stores its inputs
 *   mode:  live | cached | bundled   (how an open value was obtained)
 *          synthetic                 (demo placeholder, never shown as real)
 *          estimated                 (modelled, e.g. population grid)
 *          missing                   (no data — never treated as zero)
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var esc = function (s) { return US.util.esc(s); };

  var CLASSES = {
    open: { label: "Open data", short: "Open", icon: "◎", hint: "Sourced from an open dataset. Read-only." },
    user: { label: "Your data", short: "Yours", icon: "✎", hint: "Entered by you or your team." },
    calculated: { label: "Calculated", short: "Calc", icon: "∑", hint: "Computed by UrbanScope from the inputs shown." }
  };
  var MODES = {
    live: "Live", cached: "Cached", bundled: "Bundled snapshot",
    synthetic: "Synthetic demo", estimated: "Estimate", missing: "No data",
    entered: ""                       // user-class values are simply typed by a person
  };

  /** Wrap a value with its provenance. Missing values stay null (never 0). */
  function tag(value, meta) {
    meta = meta || {};
    var cls = CLASSES[meta.cls] ? meta.cls : "calculated";
    var missing = value === null || value === undefined || (typeof value === "number" && !isFinite(value));
    return {
      v: missing ? null : value,
      cls: cls,
      mode: missing ? "missing" : (meta.mode in MODES ? meta.mode : (cls === "open" ? "bundled" : cls === "user" ? "entered" : "estimated")),
      source: meta.source || null,
      asOf: meta.asOf || null,
      model: meta.model || null,
      inputs: meta.inputs || null
    };
  }

  function isMissing(t) { return !t || t.v === null || t.v === undefined; }

  /** Text-bearing badge (never colour alone). */
  function badge(t) {
    var c = CLASSES[t.cls] || CLASSES.calculated;
    var m = MODES[t.mode] || "";
    var title = c.label + " · " + m + (t.source ? " · " + t.source : "") + (t.asOf ? " · " + t.asOf : "");
    return '<span class="prov prov-' + esc(t.cls) + ' prov-mode-' + esc(t.mode) + '" title="' + esc(title) + '">' +
      '<span aria-hidden="true">' + c.icon + '</span> ' + esc(c.short) + (m ? " · " + esc(m) : "") + "</span>";
  }

  /** Display helper: formatted value or an honest "No data". */
  function show(t, fmt) {
    if (isMissing(t)) return "No data";
    return fmt ? fmt(t.v) : String(t.v);
  }

  US.prov = { CLASSES: CLASSES, MODES: MODES, tag: tag, isMissing: isMissing, badge: badge, show: show };
})(typeof window !== "undefined" ? window : globalThis);
