/* Where2Open — Admin console (admins and super admins only).
 * PROTOTYPE: roles live in this browser, so this console models the real one; it is not security.
 * Admins see accounts and platform data. They never see another account's businesses, sites or notes.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  var tab = "queue";
  function $(id) { return doc.getElementById(id); }
  function toast(m) { if (typeof root.showToast === "function") root.showToast(m); }
  function me() { return US.storage.driver.get("userEmail"); }
  function fmt(iso) { return iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""; }
  function money(n) { return "$" + Math.round(n).toLocaleString("en-US"); }

  function syncNav() {
    var item = doc.querySelector('.nav-item[data-nav="admin"]'), email = me();
    var isAdmin = !!email && US.roles.isAdmin(email);
    if (item) item.hidden = !isAdmin;
    var b = $("navAdminCount");
    if (b) { var n = isAdmin ? US.listings.pending().length + US.listings.reported().length : 0; b.textContent = n; b.hidden = n === 0; }
    var role = doc.querySelector(".user-chip .user-role");
    if (role && email) { var cur = US.plans.current().plan.name + " plan", r = US.roles.get(email); role.textContent = r === "user" ? cur : US.roles.LABEL[r] + " · " + cur; }
  }

  function hintsHtml(l) { var h = US.listings.hints(l); return h.length ? '<ul class="ad-hints">' + h.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : '<p class="ex-muted">No automatic hints.</p>'; }
  function lcard(l, mode) {
    var rep = l.reports.length ? '<p class="ex-muted">Reports (' + l.reports.length + "): " + esc(l.reports.map(function (r) { return r.reason.replace(/_/g, " "); }).join(", ")) + "</p>" : "";
    return '<article class="ls-card" data-ad="' + esc(l.id) + '"><div class="ls-head"><div><h3>' + esc(l.title) + '</h3><div class="ex-muted">' + esc(l.propertyType) + " · " + (l.khan ? esc(l.khan.name) : "outside khans") + " · by " + esc(l.ownerName) + " · " + esc(fmt(l.createdAt)) + '</div></div><div class="ls-price"><strong>' + money(l.price) + "</strong><small>" + (l.intent === "rent" ? "per month" : "for sale") + (l.areaSqm ? " · " + l.areaSqm + " m²" : "") + "</small></div></div>" +
      (l.description ? "<p>" + esc(l.description) + "</p>" : "") + (l.contact ? '<p class="ex-muted">Contact: ' + esc(l.contact) + "</p>" : "") + rep +
      '<div class="ad-hint-box"><strong>Checks (calculated, not decisions)</strong>' + hintsHtml(l) + "</div>" +
      '<div class="ad-actions"><input class="field-input" data-ad-reason maxlength="300" placeholder="Reason (required to reject)" aria-label="Reason">' +
      (mode === "queue" ? '<button type="button" class="btn btn-sm btn-primary" data-ad-approve>Approve</button><button type="button" class="btn btn-sm danger" data-ad-reject>Reject</button>' :
        '<button type="button" class="btn btn-sm" data-ad-dismiss>Dismiss reports</button><button type="button" class="btn btn-sm danger" data-ad-remove>Remove listing</button>') + "</div></article>";
  }

  function tabQueue() { var p = US.listings.pending(); return p.length ? '<div class="ls-list">' + p.map(function (l) { return lcard(l, "queue"); }).join("") + "</div>" : '<div class="biz-empty"><h3>Queue is empty</h3><p>New listings appear here for review.</p></div>'; }
  function tabReports() { var r = US.listings.reported(); return r.length ? '<div class="ls-list">' + r.map(function (l) { return lcard(l, "reports"); }).join("") + "</div>" : '<div class="biz-empty"><h3>No reported listings</h3></div>'; }

  function tabAccounts() {
    var sup = US.roles.isSuper(me());
    return '<div class="viz-scroll"><table class="viz-portfolio"><thead><tr><th scope="col">Account</th><th scope="col">Role</th><th scope="col">Plan</th><th scope="col">Joined</th>' + (sup ? '<th scope="col">Change role</th><th scope="col">Grant plan (demo)</th>' : "") + "</tr></thead><tbody>" +
      US.roles.accounts().map(function (a) {
        var plan = US.plans.current(a.email);
        return "<tr><th scope=\"row\">" + esc(a.name) + '<div class="ex-muted">' + esc(a.email) + "</div></th><td>" + esc(US.roles.LABEL[a.role]) + "</td><td>" + esc(plan.plan.name) + (plan.sub && plan.sub.source === "admin" ? " (granted)" : "") + "</td><td>" + esc(fmt(a.joinedAt)) + "</td>" +
          (sup ? '<td><select class="field-select" data-ad-role="' + esc(a.email) + '" aria-label="Role for ' + esc(a.email) + '">' + US.roles.ROLES.map(function (r) { return '<option value="' + r + '"' + (a.role === r ? " selected" : "") + ">" + esc(US.roles.LABEL[r]) + "</option>"; }).join("") + '</select></td><td><select class="field-select" data-ad-plan="' + esc(a.email) + '" aria-label="Plan for ' + esc(a.email) + '">' + US.plans.ORDER.map(function (p) { return '<option value="' + p + '"' + (plan.plan.id === p ? " selected" : "") + ">" + esc(US.plans.get(p).name) + "</option>"; }).join("") + "</select></td>" : "") + "</tr>";
      }).join("") + "</tbody></table></div>" + (sup ? "" : '<p class="ex-muted">Only a super admin can change roles or grant plans.</p>');
  }

  function tabRevenue() {
    var m = US.plans.mrr(), accounts = US.roles.accounts(), byPlan = { free: 0, pro: 0, team: 0 };
    accounts.forEach(function (a) { byPlan[US.plans.current(a.email).plan.id]++; });
    var all = US.shared.collection("listings").list(), by = { pending: 0, approved: 0, rejected: 0, removed: 0 };
    all.forEach(function (l) { by[l.status] = (by[l.status] || 0) + 1; });
    function tile(l, v, n) { return '<div class="viz-tile"><div class="viz-tile-l">' + l + '</div><div class="viz-tile-v">' + v + '</div><div class="viz-tile-n">' + n + "</div></div>"; }
    return '<div class="pl-demo" role="note"><strong>Demo numbers.</strong> Revenue below comes from simulated subscriptions made in this browser. No money moves.</div><div class="viz-tiles">' +
      tile("Demo MRR", money(m.total), m.byPlan.pro + " Pro · " + m.byPlan.team + " Team (paid in demo)") + tile("Accounts", String(accounts.length), byPlan.free + " Free · " + byPlan.pro + " Pro · " + byPlan.team + " Team") +
      tile("Listings", String(all.length), by.approved + " approved · " + by.pending + " pending · " + by.rejected + " rejected") + tile("Paid conversion", accounts.length ? Math.round(100 * (byPlan.pro + byPlan.team) / accounts.length) + "%" : "—", "of accounts on a paid plan") + "</div>" +
      '<h4 class="mg-h">Open datasets</h4><table class="viz-portfolio"><thead><tr><th scope="col">Dataset</th><th scope="col">Status</th><th scope="col">Retrieved</th><th scope="col">Licence</th></tr></thead><tbody>' +
      US.open.status().map(function (s) { return "<tr><th scope=\"row\">" + esc(s.label) + "</th><td>" + (s.loaded ? "Loaded" : "Not loaded") + "</td><td>" + esc(s.retrieved || "") + "</td><td>" + esc(s.licence || "") + "</td></tr>"; }).join("") + "</tbody></table>";
  }

  function tabAudit() {
    var rows = US.audit.list(60);
    return rows.length ? '<div class="viz-scroll"><table class="viz-portfolio"><thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Target</th><th scope="col">Detail</th></tr></thead><tbody>' +
      rows.map(function (a) { return "<tr><td>" + esc(fmt(a.createdAt)) + "</td><td>" + esc(a.actor) + "</td><td>" + esc(a.action) + "</td><td>" + esc(a.target) + "</td><td>" + esc(a.detail) + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="ex-muted">Nothing logged yet.</p>';
  }

  function render() {
    var host = $("adminRoot"); if (!host) return;
    var head = '<div class="page-heading"><div><div class="eyebrow">Administration</div><h1 id="admin-h" tabindex="-1">Admin console</h1><p>Moderate listings, manage accounts and roles, and watch the demo numbers.</p></div></div>';
    if (!me() || !US.roles.isAdmin(me())) { host.innerHTML = head + '<div class="biz-empty"><h3>Admins only</h3><p>Your role is “' + esc(US.roles.LABEL[US.roles.get(me())]) + '”. In this prototype the first account created in a browser is the super admin.</p></div>'; return; }
    var q = US.listings.pending().length, r = US.listings.reported().length, sup = US.roles.isSuper(me());
    var tabs = [["queue", "Review queue (" + q + ")"], ["reports", "Reports (" + r + ")"], ["accounts", "Accounts"], ["revenue", "Overview"]].concat(sup ? [["audit", "Audit log"]] : []);
    var body = { queue: tabQueue, reports: tabReports, accounts: tabAccounts, revenue: tabRevenue, audit: tabAudit }[tab] || tabQueue;
    host.innerHTML = head + '<div class="pl-demo" role="note"><strong>Prototype admin.</strong> Roles are stored in this browser and are not secure. A backend must enforce them.</div>' +
      '<div class="ws-tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (t[0] === tab) + '" class="ws-tab' + (t[0] === tab ? " on" : "") + '" data-ad-tab="' + t[0] + '">' + esc(t[1]) + "</button>"; }).join("") + "</div>" + body();
  }

  doc.addEventListener("click", function (e) {
    var host = $("adminRoot"); if (!host || !host.contains(e.target)) return;
    var t = e.target.closest("[data-ad-tab]"); if (t) { tab = t.dataset.adTab; render(); return; }
    var card = e.target.closest("[data-ad]"); if (!card) return;
    var id = card.dataset.ad, reason = card.querySelector("[data-ad-reason]") ? card.querySelector("[data-ad-reason]").value : "", r;
    if (e.target.closest("[data-ad-approve]")) r = US.listings.moderate(id, "approve", reason);
    else if (e.target.closest("[data-ad-reject]")) r = US.listings.moderate(id, "reject", reason);
    else if (e.target.closest("[data-ad-dismiss]")) r = US.listings.dismissReports(id);
    else if (e.target.closest("[data-ad-remove]")) r = US.listings.remove(id);
    else return;
    toast(r.ok ? "Done" : r.error); if (r.ok) { render(); syncNav(); } else { var inp = card.querySelector("[data-ad-reason]"); if (inp) inp.focus(); }
  });
  doc.addEventListener("change", function (e) {
    var host = $("adminRoot"); if (!host || !host.contains(e.target)) return;
    if (e.target.dataset.adRole) { var r = US.roles.set(me(), e.target.dataset.adRole, e.target.value); toast(r.ok ? "Role updated" : r.error); render(); syncNav(); }
    else if (e.target.dataset.adPlan) { var g = US.plans.grant(me(), e.target.dataset.adPlan, e.target.value); toast(g.ok ? "Plan granted (demo)" : g.error); render(); }
  });
  doc.addEventListener("us:view", function (e) { if (e.detail && e.detail.view === "admin") render(); syncNav(); });

  US.ui = US.ui || {};
  US.ui.admin = { render: render, syncNav: syncNav };
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", syncNav); else syncNav();
})(typeof window !== "undefined" ? window : globalThis);
