// Test harness: loads the browser foundation scripts into Node with a mock localStorage.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");

function makeStorage() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key(i) { return Array.from(m.keys())[i] ?? null; },
    getItem(k) { return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { m.set(k, String(v)); },
    removeItem(k) { m.delete(k); },
    clear() { m.clear(); },
    _map: m,
  };
}

function resetEnvironment() {
  for (const k of ["US", "US_OPEN"]) delete globalThis[k];
  globalThis.window = globalThis;
  Object.defineProperty(globalThis, "localStorage", { value: makeStorage(), configurable: true, writable: true });
}

function loadScript(rel) {
  const file = path.join(ROOT, rel);
  vm.runInThisContext(fs.readFileSync(file, "utf8"), { filename: file });
}

const CORE = ["js/core/ns.js", "js/core/geo.js", "js/core/provenance.js", "js/core/storage.js",
  "js/core/schema.js", "js/core/types.js", "js/core/auth.js", "js/core/business.js", "js/data/open.js", "js/core/scoring.js", "js/core/sites.js", "js/core/insight.js", "js/core/advisor.js", "js/core/planner.js", "js/core/manage.js", "js/core/shared.js", "js/core/plans.js", "js/core/listings.js", "js/core/reports.js", "js/core/area.js"];

function loadFoundation({ data = [] } = {}) {
  resetEnvironment();
  CORE.forEach(loadScript);
  data.forEach((n) => loadScript(`data/open/${n}.js`));
  return globalThis.US;
}

module.exports = { loadFoundation, resetEnvironment, loadScript, makeStorage, ROOT };
