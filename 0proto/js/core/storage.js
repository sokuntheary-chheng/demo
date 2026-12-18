/* Where2Open foundation — storage adapter.
 *
 * Replaces raw localStorage use. Goals:
 *  - per-user namespacing: two accounts in one browser never see each other's data
 *  - same get/set/remove surface the app already uses, so call sites do not change
 *  - legacy keys are migrated once, never silently lost
 *  - swappable: US.storage.driver can later be an API client
 *  - export / import so users are not trapped in one browser
 *
 * Honest limit: this is browser storage. It separates data; it does not secure it.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var PREFIX = "us:";
  var SCHEMA_VERSION = 1;
  // These identify WHO is signed in, so they live outside any user namespace.
  var SESSION_KEYS = { userEmail: 1, userName: 1 };
  var LEGACY_KEYS = [
    "urbanProfile", "userBusinesses", "urbanProjects", "urbanSavedIds", "urbanCompareIds",
    "urbanSavedNotes", "urbanFilters", "urbanChat", "urbanActivity", "urbanOsmPois",
    "userPlan", "urbanView"
  ];

  // ---- driver: localStorage with in-memory fallback (private mode, blocked storage) ----
  var memory = {};
  var persistent = true;
  function ls() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }
  var driver = {
    get: function (k) {
      var s = ls();
      if (s) { try { var v = s.getItem(k); return v === undefined ? null : v; } catch (e) { /* fall through */ } }
      persistent = false;
      return Object.prototype.hasOwnProperty.call(memory, k) ? memory[k] : null;
    },
    set: function (k, v) {
      var s = ls();
      if (s) { try { s.setItem(k, v); return true; } catch (e) { /* quota / blocked */ } }
      persistent = false; memory[k] = String(v); return false;
    },
    remove: function (k) {
      var s = ls();
      if (s) { try { s.removeItem(k); } catch (e) { /* ignore */ } }
      delete memory[k];
    },
    keys: function () {
      var out = [], s = ls();
      if (s) {
        try { for (var i = 0; i < s.length; i++) out.push(s.key(i)); } catch (e) { /* ignore */ }
      }
      Object.keys(memory).forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); });
      return out;
    }
  };

  // ---- identity ----
  function userId() {
    var email = driver.get("userEmail");
    return email ? US.util.slug(email) : "guest";
  }
  function nsKey(key) { return SESSION_KEYS[key] ? key : PREFIX + userId() + ":" + key; }

  function get(key, fallback) {
    var v = driver.get(nsKey(key));
    return v !== null ? v : fallback;
  }
  function set(key, value) {
    var ok = driver.set(nsKey(key), String(value));
    if (key === "userEmail") accounts.touch(String(value));
    return ok;
  }
  function remove(key) { driver.remove(nsKey(key)); }

  function getJSON(key, fallback) {
    var raw = get(key, null);
    if (raw === null) return fallback;
    try { return JSON.parse(raw); } catch (e) { return fallback; }
  }
  function setJSON(key, obj) { return set(key, JSON.stringify(obj)); }

  // ---- account registry (global): who has used this browser ----
  var accounts = {
    _all: function () {
      try { return JSON.parse(driver.get(PREFIX + "accounts") || "{}") || {}; } catch (e) { return {}; }
    },
    touch: function (email) {
      var id = US.util.slug(email);
      if (!id) return;
      var all = accounts._all();
      all[id] = all[id] || { id: id, email: email, createdAt: US.util.now() };
      all[id].email = email;
      all[id].lastSeenAt = US.util.now();
      driver.set(PREFIX + "accounts", JSON.stringify(all));
    },
    list: function () {
      var all = accounts._all();
      return Object.keys(all).map(function (k) { return all[k]; });
    },
    exists: function (email) { return !!accounts._all()[US.util.slug(email)]; }
  };

  // ---- one-time migration of pre-namespace keys into the current user's namespace ----
  function migrateLegacy() {
    if (driver.get(PREFIX + "migrated") === "1") return { moved: 0 };
    var moved = 0;
    LEGACY_KEYS.forEach(function (k) {
      var v = driver.get(k);
      if (v === null) return;
      if (driver.get(nsKey(k)) === null) { driver.set(nsKey(k), v); moved++; }
      driver.remove(k);
    });
    driver.set(PREFIX + "migrated", "1");
    driver.set(PREFIX + "schema", String(SCHEMA_VERSION));
    return { moved: moved };
  }

  // ---- export / import of the current user's data ----
  function exportAll() {
    var prefix = PREFIX + userId() + ":";
    var data = {};
    driver.keys().forEach(function (k) {
      if (k.indexOf(prefix) === 0) data[k.slice(prefix.length)] = driver.get(k);
    });
    return { app: "where2open", schema: SCHEMA_VERSION, exportedAt: US.util.now(), user: userId(), data: data };
  }
  function importAll(payload, opts) {
    opts = opts || {};
    if (!payload || (payload.app !== "where2open" && payload.app !== "urbanscope") || typeof payload.data !== "object" || !payload.data) {
      return { ok: false, error: "This file is not a Where2Open export." };
    }
    if (payload.schema > SCHEMA_VERSION) {
      return { ok: false, error: "This export is from a newer version of Where2Open." };
    }
    var written = 0;
    Object.keys(payload.data).forEach(function (k) {
      if (SESSION_KEYS[k] || typeof payload.data[k] !== "string") return;
      if (!opts.replace && driver.get(nsKey(k)) !== null) return;
      driver.set(nsKey(k), payload.data[k]); written++;
    });
    return { ok: true, written: written };
  }

  // ---- repository: ownership-stamped collections (the future-API seam) ----
  function repo(name) {
    var key = "col:" + name;
    function all() { var v = getJSON(key, []); return Array.isArray(v) ? v : []; }
    function save(list) { return setJSON(key, list); }
    return {
      list: function (pred) {
        var me = userId();
        return all().filter(function (e) {
          return (!e.ownerId || e.ownerId === me) && !e.deletedAt && (!pred || pred(e));
        });
      },
      get: function (id) {
        var hit = this.list(function (e) { return e.id === id; });
        return hit.length ? hit[0] : null;
      },
      put: function (entity) {
        var list = all(), now = US.util.now(), i = -1;
        entity.id = entity.id || US.util.uid(name);
        entity.ownerId = entity.ownerId || userId();
        entity.updatedAt = now;
        entity.createdAt = entity.createdAt || now;
        for (var n = 0; n < list.length; n++) if (list[n].id === entity.id) { i = n; break; }
        if (i >= 0) {
          if (list[i].ownerId && list[i].ownerId !== userId()) throw new Error("Not the owner of " + entity.id);
          entity.rev = (list[i].rev || 0) + 1; list[i] = entity;
        } else { entity.rev = 1; list.push(entity); }
        save(list);
        return entity;
      },
      remove: function (id) {
        var list = all(), me = userId(), changed = false;
        list.forEach(function (e) {
          if (e.id === id && (!e.ownerId || e.ownerId === me)) { e.deletedAt = US.util.now(); changed = true; }
        });
        if (changed) save(list);
        return changed;
      },
      count: function () { return this.list().length; }
    };
  }

  US.storage = {
    SCHEMA_VERSION: SCHEMA_VERSION, SESSION_KEYS: SESSION_KEYS, LEGACY_KEYS: LEGACY_KEYS,
    driver: driver, userId: userId, get: get, set: set, remove: remove,
    getJSON: getJSON, setJSON: setJSON, accounts: accounts,
    migrateLegacy: migrateLegacy, exportAll: exportAll, importAll: importAll, repo: repo,
    isPersistent: function () { return persistent; }
  };
  US.session = {
    current: function () {
      var email = driver.get("userEmail");
      return { signedIn: !!email, id: userId(), email: email || null, name: driver.get("userName") || null };
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
