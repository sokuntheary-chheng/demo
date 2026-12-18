/* Where2Open foundation — namespace + tiny shared helpers.
 * Classic script (no modules) so the prototype still opens from file://.
 * Works in the browser (window) and in Node tests (globalThis). */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  US.version = "0.2.0-phaseA";

  var counter = 0;
  US.util = {
    uid: function (prefix) {
      counter = (counter + 1) % 100000;
      return (prefix || "id") + "-" + Date.now().toString(36) + counter.toString(36) +
        Math.floor(Math.random() * 1296).toString(36);
    },
    now: function () { return new Date().toISOString(); },
    clamp: function (n, lo, hi) { return Math.min(hi, Math.max(lo, n)); },
    // Missing is not zero: null / undefined / "" / booleans / non-numeric all become null.
    num: function (v) {
      if (v === null || v === undefined || typeof v === "boolean") return null;
      if (typeof v === "string" && v.trim() === "") return null;
      var n = Number(v);
      return isFinite(n) ? n : null;
    },
    esc: function (s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },
    slug: function (s) {
      return String(s || "").trim().toLowerCase().replace(/[^a-z0-9@._-]+/g, "_");
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
