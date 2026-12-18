/* Where2Open foundation — boot. Runs after the core modules, before the app.
 *  1. migrate pre-namespace storage keys into the current user's namespace (once)
 *  2. start loading the open datasets without blocking first paint
 */
(function (root) {
  "use strict";
  var US = root.US;
  var report = US.storage.migrateLegacy();
  US.boot = { migrated: report.moved, open: { loaded: [], failures: [] }, ready: false };

  US.open.load().then(function (r) {
    US.boot.open = r;
    US.boot.ready = true;
    try { document.dispatchEvent(new CustomEvent("us:open-ready", { detail: r })); } catch (e) { /* old browser */ }
  });

  /** One-shot messages that must survive the reload used on user switch. */
  US.flash = {
    set: function (key, text) { try { sessionStorage.setItem("us:flash:" + key, text); } catch (e) { /* ignore */ } },
    take: function (key) {
      try {
        var v = sessionStorage.getItem("us:flash:" + key);
        if (v !== null) sessionStorage.removeItem("us:flash:" + key);
        return v;
      } catch (e) { return null; }
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
