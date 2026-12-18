/* Where2Open — the shared layer: things that belong to the PLATFORM rather than to one account.
 *
 *   US.shared  collections visible to every account in this browser (listings, subscriptions, audit)
 *   US.roles   super_admin / admin / user
 *   US.audit   who did what (append-only)
 *
 * PROTOTYPE LIMIT, stated in the UI: these live in this browser's storage, so "roles" are a model of how
 * the real system will behave, not security. A backend must enforce them on the server.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var PREFIX = "us:shared:";

  function driver() { return US.storage.driver; }
  function read(name) { try { var v = JSON.parse(driver().get(PREFIX + name) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function write(name, list) { driver().set(PREFIX + name, JSON.stringify(list)); }

  /** A collection every account can read; writers are responsible for checking ownership/role (see listings.js). */
  function collection(name) {
    return {
      list: function (pred) { return read(name).filter(function (e) { return !e.deletedAt && (!pred || pred(e)); }); },
      get: function (id) { var l = read(name).filter(function (e) { return e.id === id && !e.deletedAt; }); return l[0] || null; },
      put: function (e) {
        var list = read(name), now = US.util.now(), i = -1;
        e.id = e.id || US.util.uid(name); e.createdAt = e.createdAt || now; e.updatedAt = now;
        for (var n = 0; n < list.length; n++) if (list[n].id === e.id) { i = n; break; }
        if (i >= 0) { e.rev = (list[i].rev || 0) + 1; list[i] = e; } else { e.rev = 1; list.push(e); }
        write(name, list); return e;
      },
      remove: function (id) { var list = read(name), hit = false; list.forEach(function (e) { if (e.id === id && !e.deletedAt) { e.deletedAt = US.util.now(); hit = true; } }); if (hit) write(name, list); return hit; }
    };
  }

  // ---------------------------------------------------------------- roles
  var ROLES = ["user", "admin", "super_admin"];
  var ROLE_LABEL = { user: "Member", admin: "Admin", super_admin: "Super admin" };
  var REG = "roles";
  function roleMap() { try { return JSON.parse(driver().get(PREFIX + REG) || "{}") || {}; } catch (e) { return {}; } }
  function slug(email) { return US.util.slug(email); }

  /** The earliest account created in this browser; it is the super admin until someone else is promoted. */
  function founder() {
    var all = [];
    try { var creds = JSON.parse(driver().get("us:credentials") || "{}"); Object.keys(creds).forEach(function (k) { all.push({ id: k, at: creds[k].createdAt || "" }); }); } catch (e) { /* none */ }
    all.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
    return all.length ? all[0].id : null;
  }
  var roles = {
    ROLES: ROLES, LABEL: ROLE_LABEL,
    get: function (email) {
      var id = slug(email); if (!id) return "user";
      var m = roleMap();
      if (m[id]) return m[id];
      return founder() === id ? "super_admin" : "user";
    },
    isAdmin: function (email) { var r = roles.get(email); return r === "admin" || r === "super_admin"; },
    isSuper: function (email) { return roles.get(email) === "super_admin"; },
    /** Only a super admin may change roles; the last super admin cannot be demoted. */
    set: function (actorEmail, targetEmail, role) {
      if (!roles.isSuper(actorEmail)) return { ok: false, error: "Only a super admin can change roles." };
      if (ROLES.indexOf(role) < 0) return { ok: false, error: "Unknown role." };
      var t = slug(targetEmail); if (!t) return { ok: false, error: "Unknown account." };
      if (roles.get(targetEmail) === "super_admin" && role !== "super_admin") {
        var supers = roles.accounts().filter(function (a) { return a.role === "super_admin"; });
        if (supers.length <= 1) return { ok: false, error: "There must always be one super admin." };
      }
      var m = roleMap(); m[t] = role; driver().set(PREFIX + REG, JSON.stringify(m));
      audit.log(actorEmail, "role.set", targetEmail, role);
      return { ok: true };
    },
    /** Everyone who has an account in this browser, with role (no private data). */
    accounts: function () {
      var out = [];
      try {
        var creds = JSON.parse(driver().get("us:credentials") || "{}");
        Object.keys(creds).forEach(function (k) { out.push({ id: k, email: creds[k].email, name: creds[k].name, joinedAt: creds[k].createdAt, role: roles.get(creds[k].email) }); });
      } catch (e) { /* none */ }
      return out.sort(function (a, b) { return a.joinedAt < b.joinedAt ? -1 : 1; });
    }
  };

  // ---------------------------------------------------------------- audit trail (append-only)
  var auditCol = collection("audit");
  var audit = {
    log: function (actor, action, target, detail) { return auditCol.put({ actor: actor || "system", action: action, target: target || "", detail: detail || "" }); },
    list: function (limit) { return auditCol.list().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }).slice(0, limit || 100); }
  };

  US.shared = { collection: collection };
  US.roles = roles;
  US.audit = audit;
})(typeof window !== "undefined" ? window : globalThis);
