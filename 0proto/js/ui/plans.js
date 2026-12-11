/* Where2Open — modal helper, upgrade guard, Plans & billing page, DEMO checkout.
 * Every screen here says it is a demo: prices are placeholders, no payment is taken, limits apply in this browser only.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  function $(id) { return doc.getElementById(id); }
  function toast(m) { if (typeof root.showToast === "function") root.showToast(m); }
  function me() { return US.storage.driver.get("userEmail"); }
  function fmtDate(iso) { return iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""; }
  var DEMO = '<div class="pl-demo" role="note"><strong>Demo billing.</strong> Prices and limits are placeholders, no payment is taken, and limits apply only in this browser. A backend would enforce them.</div>';

  // ================================================================ generic modal
  var lastFocus = null;
  var modal = {
    open: function (o) {
      var host = $("usModal"), card = $("usModalCard"); if (!host) return;
      lastFocus = doc.activeElement;
      card.className = "modal-card" + (o.wide ? " us-wide" : "");
      card.innerHTML = '<div class="modal-header"><div class="eyebrow">' + esc(o.eyebrow || "") + '</div><h2 id="usModalTitle">' + esc(o.title) + "</h2></div>" +
        '<div class="modal-body" id="usModalBody">' + o.body + "</div>" + (o.footer ? '<div class="modal-footer">' + o.footer + "</div>" : "");
      host.classList.remove("hidden");
      root.setTimeout(function () { var f = card.querySelector("[data-autofocus], input, select, button"); if (f) f.focus(); }, 30);
    },
    close: function () { var host = $("usModal"); if (host) host.classList.add("hidden"); if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* gone */ } } }
  };
  root.closeUsModal = modal.close;

  // ================================================================ upgrade guard
  function guard(action, ctx, fn) {
    var c = US.plans.can(action, ctx);
    if (c.ok) return fn ? fn() : true;
    showUpgrade(c);
    return false;
  }
  function showUpgrade(c) {
    var up = c.upgradeTo ? US.plans.get(c.upgradeTo) : null;
    modal.open({ eyebrow: "Plan limit", title: "This needs a bigger plan",
      body: "<p>" + esc(c.reason) + "</p>" + (up ? '<p class="ex-muted">' + esc(up.name) + " is $" + up.price + " a month (demo price).</p>" : "") + DEMO,
      footer: '<button type="button" class="btn btn-sm" data-us-close>Not now</button><button type="button" class="btn btn-primary btn-sm" data-us-plans>See plans</button>' });
  }

  /** Toggle a site in the comparison, honouring the plan's cap and offering an upgrade when that is what blocks it. */
  function toggleCompare(id) {
    var r = US.sites.toggleCompare(id, US.plans.limit("compare"));
    if (!r.ok && r.limit && r.limit < US.sites.MAX_COMPARE) showUpgrade(US.plans.can("compare.add", { count: r.limit }));
    else if (!r.ok) toast(r.error);
    return r;
  }

  // ================================================================ Plans & billing page
  function meter(label, used, limit) {
    var pct = Math.min(100, Math.round(100 * used / limit)), over = used > limit;
    return '<li class="pl-meter"><span>' + esc(label) + '</span><span class="pl-bar' + (pct >= 100 ? " full" : "") + '" role="img" aria-label="' + used + " of " + limit + '"><i style="width:' + pct + '%"></i></span><b>' + used + " / " + limit + (over ? " (over)" : "") + "</b></li>";
  }
  function planCard(p, cur) {
    var isCur = cur.plan.id === p.id, idx = US.plans.ORDER.indexOf(p.id), curIdx = US.plans.ORDER.indexOf(cur.plan.id);
    var action = isCur ? '<button class="btn btn-sm" disabled>Your plan</button>'
      : idx > curIdx ? '<button class="btn btn-primary btn-sm" data-pl-buy="' + p.id + '">Upgrade to ' + esc(p.name) + "</button>"
        : '<button class="btn btn-sm" data-pl-down="' + p.id + '">Downgrade</button>';
    var lim = Object.keys(p.limits).map(function (k) { return "<li>" + p.limits[k] + " " + esc(US.plans.noun(k, p.limits[k])) + "</li>"; }).join("");
    var feat = Object.keys(p.features).map(function (k) { return '<li class="' + (p.features[k] ? "yes" : "no") + '"><span aria-hidden="true">' + (p.features[k] ? "✓" : "✗") + "</span> " + esc(US.plans.FEATURE_LABEL[k]) + '<span class="sr-only">' + (p.features[k] ? " included" : " not included") + "</span></li>"; }).join("");
    return '<article class="pl-card' + (isCur ? " cur" : "") + '"><h3>' + esc(p.name) + '</h3><div class="pl-price">' + (p.price ? "$" + p.price + "<small>/month (demo)</small>" : "Free") + '</div><p class="ex-muted">' + esc(p.blurb) + "</p><ul>" + lim + "</ul><ul class=\"pl-feat\">" + feat + "</ul>" + action + "</article>";
  }
  function renderPlans() {
    var host = $("plansRoot"); if (!host) return;
    var email = me();
    var head = '<div class="page-heading"><div><div class="eyebrow">Account</div><h1 id="plans-h" tabindex="-1">Plans &amp; billing</h1><p>See what your plan includes and how much you use. Upgrading here is a simulation.</p></div></div>';
    if (!email) { host.innerHTML = head + '<div class="biz-empty"><h3>Sign in to see your plan</h3></div>'; return; }
    var cur = US.plans.current(), use = US.plans.usage(), sub = cur.sub, role = US.roles.get(email);
    var status = cur.status === "free" ? "You are on the Free plan." :
      cur.status === "canceled" ? "Cancelled. You keep " + esc(cur.plan.name) + " until " + esc(fmtDate(sub.renewsAt)) + "." :
        cur.status === "expired" || cur.status === "lapsed" ? "Your " + esc(US.plans.get(sub.planId).name) + " plan ended on " + esc(fmtDate(sub.renewsAt)) + ". You are on Free." :
          sub.source === "admin" ? esc(cur.plan.name) + " granted by an admin." : esc(cur.plan.name) + " (demo), renews " + esc(fmtDate(sub.renewsAt)) + " · card ending " + esc(sub.last4) + ".";
    var inv = US.plans.invoices();
    var l = cur.plan.limits;
    host.innerHTML = head + DEMO +
      '<div class="pl-top"><section class="ws-card"><h3>Your plan: ' + esc(cur.plan.name) + '</h3><p>' + status + '</p><p class="ex-muted">Role: <strong>' + esc(US.roles.LABEL[role]) + "</strong>" + (role !== "user" ? " (prototype role stored in this browser, not secure)" : "") + "</p>" +
      '<div class="biz-actions">' + (cur.status === "active" && sub && sub.source === "mock" ? '<button class="btn btn-sm danger" data-pl-cancel>Cancel plan</button>' : "") + (cur.status === "canceled" ? '<button class="btn btn-sm btn-primary" data-pl-resume>Keep my plan</button>' : "") + "</div></section>" +
      '<section class="ws-card"><h3>What you are using</h3><ul class="pl-meters">' + meter("Businesses", use.businesses, l.businesses) + meter("Saved sites", use.sites, l.sites) + meter("Tracked competitors", use.competitors, l.competitors) + meter("Planner scenarios", use.scenarios, l.scenarios) + meter("Active listings", use.listings, l.listings) + "</ul>" +
      ((use.businesses > l.businesses || use.sites > l.sites) ? '<div class="ex-banner warn">You are over a limit from an earlier plan. Your data is kept and stays editable; you just cannot add more until you are under the limit.</div>' : "") + "</section></div>" +
      '<div class="pl-cards">' + US.plans.list().map(function (p) { return planCard(p, cur); }).join("") + "</div>" +
      '<section class="ws-card"><h3>Invoices (demo)</h3>' + (inv.length ? '<table class="viz-portfolio"><thead><tr><th scope="col">Date</th><th scope="col">Plan</th><th scope="col">Amount</th><th scope="col">Note</th></tr></thead><tbody>' + inv.map(function (i) { return "<tr><td>" + esc(fmtDate(i.at)) + "</td><td>" + esc(US.plans.get(i.planId).name) + "</td><td>$" + i.amount + ".00</td><td>" + esc(i.note) + "</td></tr>"; }).join("") + "</tbody></table>" : '<p class="ex-muted">No invoices. Nothing has been charged, because nothing ever is in this prototype.</p>') + "</section>";
  }

  // ================================================================ checkout (mock)
  function openCheckout(planId) {
    var p = US.plans.get(planId);
    modal.open({ eyebrow: "Demo checkout", title: "Upgrade to " + p.name,
      body: DEMO + '<p class="pl-sum"><strong>' + esc(p.name) + "</strong> · $" + p.price + ' / month <span class="ex-muted">(demo price)</span></p>' +
        '<form id="checkoutForm" novalidate class="mg-form" autocomplete="off">' +
        '<div class="field"><label for="ckName">Name on card</label><input id="ckName" class="field-input" data-autofocus value="Test User"><div class="wz-error" data-ckerr="name"></div></div>' +
        '<div class="field"><label for="ckNum">Card number</label><input id="ckNum" class="field-input" inputmode="numeric" placeholder="4242 4242 4242 4242"><div class="wz-error" data-ckerr="number"></div><span class="field-hint">Use the test card <button type="button" class="wz-link" data-ck-fill>4242 4242 4242 4242</button>. Never enter a real card.</span></div>' +
        '<div class="wz-two"><div class="field"><label for="ckExp">Expiry (MM/YY)</label><input id="ckExp" class="field-input" placeholder="12/39"><div class="wz-error" data-ckerr="expiry"></div></div>' +
        '<div class="field"><label for="ckCvc">CVC</label><input id="ckCvc" class="field-input" inputmode="numeric" placeholder="123"><div class="wz-error" data-ckerr="cvc"></div></div></div>' +
        '<div class="wz-error" id="ckGeneral" role="alert"></div></form>',
      footer: '<button type="button" class="btn btn-sm" data-us-close>Cancel</button><button type="button" class="btn btn-primary btn-sm" data-ck-pay="' + p.id + '">Subscribe (no charge)</button>' });
  }
  function pay(planId) {
    var r = US.plans.subscribe(planId, { name: $("ckName").value, number: $("ckNum").value, expiry: $("ckExp").value, cvc: $("ckCvc").value });
    doc.querySelectorAll("[data-ckerr]").forEach(function (e) { e.textContent = r.errors && r.errors[e.dataset.ckerr] ? r.errors[e.dataset.ckerr] : ""; });
    if (!r.ok) { $("ckGeneral").textContent = r.errors ? "" : r.error; return; }
    $("ckNum").value = ""; $("ckCvc").value = "";                      // never keep card fields around
    modal.close(); toast("You are on " + US.plans.get(planId).name + " (demo). No money was taken."); refresh();
  }
  function refresh() {
    renderPlans();
    if (typeof root.updateAccountActionLabel === "function") root.updateAccountActionLabel();
    if (US.ui.admin) US.ui.admin.syncNav();
    if (typeof root.renderAll === "function") root.renderAll();
  }

  // ================================================================ events
  doc.addEventListener("click", function (e) {
    var t;
    if (e.target.closest("[data-us-close]")) { modal.close(); return; }
    if (e.target.closest("[data-us-plans]")) { modal.close(); root.switchView("plans"); return; }
    if ((t = e.target.closest("[data-pl-buy]"))) { openCheckout(t.dataset.plBuy); return; }
    if ((t = e.target.closest("[data-pl-down]"))) {
      var cur = US.plans.current();
      if (cur.status === "active" && cur.sub && cur.sub.source === "mock") {
        var go = function () { var r = US.plans.cancel(); toast(r.ok ? "Cancelled. You keep your plan until " + fmtDate(r.accessUntil) + "." : r.error); refresh(); };
        if (typeof root.openPhase1Confirm === "function") root.openPhase1Confirm("Downgrade to Free?", "You keep your current plan until the period ends. Your data stays; you just cannot add beyond the Free limits.", go); else go();
      } else toast("You are not on a paid demo plan.");
      return;
    }
    if (e.target.closest("[data-pl-cancel]")) { var r2 = US.plans.cancel(); toast(r2.ok ? "Cancelled. Access until " + fmtDate(r2.accessUntil) + "." : r2.error); refresh(); return; }
    if (e.target.closest("[data-pl-resume]")) { var r3 = US.plans.resume(); toast(r3.ok ? "Plan kept." : r3.error); refresh(); return; }
    if (e.target.closest("[data-ck-fill]")) { $("ckNum").value = US.plans.TEST_CARD; $("ckExp").value = "12/39"; $("ckCvc").value = "123"; return; }
    if ((t = e.target.closest("[data-ck-pay]"))) { pay(t.dataset.ckPay); return; }
  });
  doc.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.closest && e.target.closest("#checkoutForm")) { e.preventDefault(); var b = doc.querySelector("[data-ck-pay]"); if (b) b.click(); } });
  doc.addEventListener("us:view", function (e) { if (e.detail && e.detail.view === "plans") renderPlans(); });

  US.ui = US.ui || {};
  US.ui.modal = modal;
  US.ui.plans = { toggleCompare: toggleCompare, guard: guard, showUpgrade: showUpgrade, render: renderPlans, openCheckout: openCheckout };
})(typeof window !== "undefined" ? window : globalThis);
