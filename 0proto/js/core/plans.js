/* Where2Open — plans, entitlements and DEMO billing.
 *
 * Everything here is a model of the real thing:
 *  - Prices and limits are invented demo values, not a commercial decision.
 *  - Limits are checked in this browser only (a backend must enforce them).
 *  - Checkout is a MOCK. No payment is taken. Only the well-known test card is accepted, and card
 *    details are never stored (only "last 4" of the test card).
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};

  var ORDER = ["free", "pro", "team"];
  var PLANS = {
    free: { id: "free", name: "Free", price: 0, blurb: "Try it on one idea.",
      limits: { businesses: 1, sites: 5, compare: 2, competitors: 3, scenarios: 1, listings: 1 }, features: { gapMap: false, reports: false, csv: false } },
    pro: { id: "pro", name: "Pro", price: 19, blurb: "For a founder choosing a location.",
      limits: { businesses: 5, sites: 50, compare: 4, competitors: 25, scenarios: 10, listings: 10 }, features: { gapMap: true, reports: true, csv: true } },
    team: { id: "team", name: "Team", price: 49, blurb: "For agencies and advisers with several clients.",
      limits: { businesses: 20, sites: 200, compare: 4, competitors: 100, scenarios: 50, listings: 50 }, features: { gapMap: true, reports: true, csv: true } }
  };
  var LIMIT_LABEL = { businesses: "businesses", sites: "saved sites", compare: "sites in a comparison", competitors: "tracked competitors", scenarios: "planner scenarios", listings: "active listings" };
  var LIMIT_ONE = { businesses: "business", sites: "saved site", compare: "site in a comparison", competitors: "tracked competitor", scenarios: "planner scenario", listings: "active listing" };
  function noun(key, n) { return n === 1 ? LIMIT_ONE[key] : LIMIT_LABEL[key]; }
  var FEATURE_LABEL = { gapMap: "the opportunity map", reports: "printable reports", csv: "CSV export" };
  var TEST_CARDS = ["4242424242424242"];
  var DAY = 86400000;

  function subCol() { return US.shared.collection("subscriptions"); }
  function me() { return US.storage.driver.get("userEmail"); }
  function slug(e) { return US.util.slug(e); }
  function nowMs(ctx) { return ctx && ctx.now ? new Date(ctx.now).getTime() : Date.now(); }

  var plans = {
    ORDER: ORDER, PLANS: PLANS, LIMIT_LABEL: LIMIT_LABEL, noun: noun, FEATURE_LABEL: FEATURE_LABEL, TEST_CARD: "4242 4242 4242 4242",
    get: function (id) { return PLANS[id] || PLANS.free; },
    list: function () { return ORDER.map(function (id) { return PLANS[id]; }); },

    subscription: function (email) { return subCol().get("sub-" + slug(email || me())); },

    /** The plan this account has RIGHT NOW. A cancelled plan stays active until its paid period ends. */
    current: function (email, ctx) {
      var sub = plans.subscription(email), t = nowMs(ctx);
      if (!sub) return { plan: PLANS.free, sub: null, status: "free" };
      var end = sub.renewsAt ? new Date(sub.renewsAt).getTime() : 0;
      if (sub.status === "canceled" && end < t) return { plan: PLANS.free, sub: sub, status: "expired" };
      if (sub.status === "active" && sub.source === "mock" && end < t) return { plan: PLANS.free, sub: sub, status: "lapsed" };   // a real system would have renewed or failed the charge
      return { plan: PLANS[sub.planId] || PLANS.free, sub: sub, status: sub.status };
    },
    limit: function (key, email, ctx) { return plans.current(email, ctx).plan.limits[key]; },
    feature: function (key, email, ctx) { return !!plans.current(email, ctx).plan.features[key]; },

    /** How much of each limit this account uses. */
    usage: function () {
      var sites = US.sites.list(), comps = 0, scn = 0;
      US.business.list().forEach(function (b) { comps += US.manage.competitors.list(b.id).length; scn += US.manage.scenarios.list(b.id).length; });
      var mine = US.shared.collection("listings").list(function (l) { return l.ownerId === slug(me()) && (l.status === "pending" || l.status === "approved"); }).length;
      return { businesses: US.business.list().length, sites: sites.length, competitors: comps, scenarios: scn, listings: mine };
    },

    /** Can this account do `action` now? { ok, reason, upgradeTo, used, limit }. Admin roles get no free pass. */
    can: function (action, ctx) {
      ctx = ctx || {};
      var cur = plans.current(null, ctx), p = cur.plan, key, used;
      var map = { "business.create": "businesses", "site.save": "sites", "competitor.track": "competitors", "scenario.save": "scenarios", "listing.post": "listings", "compare.add": "compare" };
      if (map[action]) {
        key = map[action];
        used = action === "compare.add" ? (ctx.count || 0) : plans.usage()[key];
        var lim = p.limits[key];
        if (used < lim) return { ok: true, used: used, limit: lim, plan: p };
        var up = ORDER.filter(function (id) { return PLANS[id].limits[key] > lim; })[0] || null;
        return { ok: false, used: used, limit: lim, plan: p, upgradeTo: up,
          reason: p.name + " includes " + lim + " " + noun(key, lim) + (action === "compare.add" ? "" : ", and you already have " + used) + "." + (up ? " " + PLANS[up].name + " allows " + PLANS[up].limits[key] + "." : "") };
      }
      if (action.indexOf("feature.") === 0) {
        key = action.slice(8);
        if (p.features[key]) return { ok: true, plan: p };
        var up2 = ORDER.filter(function (id) { return PLANS[id].features[key]; })[0] || null;
        return { ok: false, plan: p, upgradeTo: up2, reason: FEATURE_LABEL[key] ? "Your " + p.name + " plan does not include " + FEATURE_LABEL[key] + "." + (up2 ? " It comes with " + PLANS[up2].name + "." : "") : "Not available on your plan." };
      }
      return { ok: false, plan: p, reason: "Unknown action." };
    },

    // ---------------------------------------------------------------- mock checkout
    validateCard: function (card) {
      card = card || {}; var errors = {};
      var num = String(card.number || "").replace(/[\s-]/g, "");
      if (String(card.name || "").trim().length < 2) errors.name = "Enter the name on the card.";
      if (!/^\d{12,19}$/.test(num)) errors.number = "Enter the card number.";
      else if (TEST_CARDS.indexOf(num) < 0) errors.number = "This is a demo and no payment is taken. Use the test card 4242 4242 4242 4242. Never enter a real card.";
      var m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(String(card.expiry || "").trim());
      if (!m || +m[1] < 1 || +m[1] > 12) errors.expiry = "Use MM/YY.";
      else { var exp = new Date(2000 + +m[2], +m[1], 1).getTime(); if (exp <= nowMs(card)) errors.expiry = "That card has expired."; }
      if (!/^\d{3,4}$/.test(String(card.cvc || "").trim())) errors.cvc = "3 or 4 digits.";
      return { ok: Object.keys(errors).length === 0, errors: errors, number: num };
    },

    subscribe: function (planId, card, ctx) {
      var p = PLANS[planId]; if (!p || p.price === 0) return { ok: false, error: "Choose a paid plan." };
      var v = plans.validateCard(Object.assign({}, card, ctx && ctx.now ? { now: ctx.now } : {}));
      if (!v.ok) return { ok: false, errors: v.errors, error: "Check the highlighted fields." };
      var email = me(), t = nowMs(ctx), id = "sub-" + slug(email), old = plans.subscription(email);
      var inv = { id: US.util.uid("inv"), at: new Date(t).toISOString(), planId: p.id, amount: p.price, note: "DEMO charge. No money was taken." };
      var sub = old || { id: id, email: email };
      sub.planId = p.id; sub.status = "active"; sub.source = "mock"; sub.last4 = v.number.slice(-4); sub.since = sub.since || inv.at;
      sub.renewsAt = new Date(t + 30 * DAY).toISOString(); sub.cancelAt = null; sub.invoices = (sub.invoices || []).concat([inv]);
      subCol().put(sub);
      US.audit.log(email, "plan.subscribe", email, p.id + " (demo)");
      return { ok: true, subscription: sub, invoice: inv };
    },
    cancel: function () {
      var sub = plans.subscription(); if (!sub || sub.status !== "active") return { ok: false, error: "There is no active paid plan to cancel." };
      sub.status = "canceled"; sub.cancelAt = US.util.now(); subCol().put(sub);
      US.audit.log(me(), "plan.cancel", me(), sub.planId);
      return { ok: true, accessUntil: sub.renewsAt };
    },
    resume: function () {
      var sub = plans.subscription(); if (!sub || sub.status !== "canceled") return { ok: false, error: "Nothing to resume." };
      if (plans.current().status === "expired") return { ok: false, error: "That plan has ended. Subscribe again." };
      sub.status = "active"; sub.cancelAt = null; subCol().put(sub); US.audit.log(me(), "plan.resume", me(), sub.planId); return { ok: true };
    },
    invoices: function (email) { var s = plans.subscription(email); return s ? (s.invoices || []).slice().reverse() : []; },

    /** Admin tool: grant a plan without payment (recorded in the audit log). Super admin only. */
    grant: function (actorEmail, targetEmail, planId) {
      if (!US.roles.isSuper(actorEmail)) return { ok: false, error: "Only a super admin can grant a plan." };
      if (!PLANS[planId]) return { ok: false, error: "Unknown plan." };
      var id = "sub-" + slug(targetEmail), sub = subCol().get(id) || { id: id, email: targetEmail, invoices: [] };
      if (planId === "free") { subCol().remove(id); }
      else { sub.planId = planId; sub.status = "active"; sub.source = "admin"; sub.renewsAt = new Date(Date.now() + 365 * DAY).toISOString(); subCol().put(sub); }
      US.audit.log(actorEmail, "plan.grant", targetEmail, planId);
      return { ok: true };
    },

    /** Demo monthly recurring revenue from demo subscriptions (not real money). */
    mrr: function () {
      var rows = { pro: 0, team: 0 }, total = 0;
      subCol().list().forEach(function (s) {
        var cur = plans.current(s.email);
        if (s.source === "mock" && cur.status === "active") { rows[s.planId] = (rows[s.planId] || 0) + 1; total += PLANS[s.planId].price; }
      });
      return { total: total, byPlan: rows };
    }
  };

  US.plans = plans;
})(typeof window !== "undefined" ? window : globalThis);
