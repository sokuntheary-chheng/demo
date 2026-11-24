/* UrbanScope — business cards, sidebar switcher and the business workspace.
 *
 * The workspace is the home of ONE business: a tab bar whose tabs other phases register
 * (competitor tracker, visit log, planner, ...). Phase B ships Overview, Brief & requirements, Manage.
 *
 * App-level helpers (switchView, showToast, ...) are plain globals defined in app.js; they are only
 * called from event handlers, long after both scripts have loaded.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  var CAT_ICON = { food: "☕", retail: "🛍️", personal_care: "💈", professional: "💻", education: "🎓", health: "🩺", hospitality: "🏨", recreation: "🎯", mobility: "🚌" };
  var tabs = [];
  var activeTab = "overview";

  function app(name) { return typeof root[name] === "function" ? root[name] : null; }
  function toast(m) { var f = app("showToast"); if (f) f(m); }
  function icon(b) { var t = US.types.get(b.typeId); return (t && CAT_ICON[t.parentCat]) || "🏢"; }

  function typeBadge(t) {
    if (!t) return '<span class="wz-pill custom">Unknown type</span>';
    return '<span class="wz-pill ' + (t.tuned ? "tuned" : "custom") + '" title="' + esc(US.types.modelNote(t)) + '">' + (t.tuned ? "Built-in model" : "Custom · generic model") + "</span>";
  }

  // ---------------------------------------------------------------- cards
  function emptyState() {
    return '<div class="biz-empty"><div class="biz-empty-icon" aria-hidden="true">🏬</div>' +
      "<h3>Add your first business</h3>" +
      "<p>Tell UrbanScope what you are opening (or already run) and your budget. Everything else — maps, comparisons, reminders — is organised around it.</p>" +
      '<div class="biz-empty-actions"><button type="button" class="btn btn-primary" data-biz-action="new">+ Create business</button>' +
      '<button type="button" class="btn" data-biz-action="ideas">I don\'t have an idea yet</button></div></div>';
  }

  function card(b, activeId) {
    var t = US.types.get(b.typeId), isActive = b.id === activeId;
    var must = (b.criteria || []).filter(function (c) { return c.strength === "must"; }).length;
    return '<article class="biz-card' + (isActive ? " active" : "") + '" data-biz="' + esc(b.id) + '">' +
      '<div class="biz-card-top"><span class="biz-ico" aria-hidden="true">' + icon(b) + "</span><div>" +
      '<h3 class="biz-name">' + esc(b.name) + "</h3>" +
      '<div class="biz-sub">' + esc(t ? t.label : "Unknown type") + " · " + (b.mode === "existing" ? "Operating" : "Planned") + "</div></div>" +
      (isActive ? '<span class="biz-active">Active</span>' : "") + "</div>" +
      '<dl class="biz-facts"><dt>Budget</dt><dd>' + esc(US.business.describeBudget(b.budget)) + "</dd>" +
      "<dt>Requirements</dt><dd>" + ((b.criteria || []).length ? (b.criteria.length + " (" + must + " must)") : "None set") + "</dd>" +
      "<dt>Model</dt><dd>" + typeBadge(t) + "</dd></dl>" +
      '<div class="biz-actions"><button type="button" class="btn btn-primary btn-sm" data-biz-action="open" data-id="' + esc(b.id) + '">Open workspace</button>' +
      '<button type="button" class="btn btn-soft btn-sm" data-biz-action="find" data-id="' + esc(b.id) + '">Find locations</button>' +
      (isActive ? "" : '<button type="button" class="btn btn-sm" data-biz-action="activate" data-id="' + esc(b.id) + '">Make active</button>') +
      "</div></article>";
  }

  function renderCards() {
    var list = US.business.list(), activeId = US.business.getActiveId();
    var html = list.length ? list.map(function (b) { return card(b, activeId); }).join("") +
      '<button type="button" class="biz-add" data-biz-action="new"><span aria-hidden="true">+</span>Add another business</button>' : emptyState();
    ["dashboardBusinessCards", "businessesList"].forEach(function (id) {
      var c = doc.getElementById(id);
      if (c) { c.innerHTML = html; c.classList.toggle("biz-grid", true); }
    });
    renderSwitcher();
  }

  // ---------------------------------------------------------------- sidebar switcher
  function renderSwitcher() {
    var host = doc.getElementById("bizSwitcher");
    if (!host) return;
    var list = US.business.list(), activeId = US.business.getActiveId();
    if (!list.length) {
      host.innerHTML = '<button type="button" class="biz-switch-empty" data-biz-action="new">+ Create your first business</button>';
      return;
    }
    host.innerHTML = '<label class="biz-switch-label" for="bizSwitchSel">Active business</label>' +
      '<select id="bizSwitchSel" class="biz-switch-sel" aria-label="Active business">' +
      list.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === activeId ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("") +
      '<option value="__new">+ New business…</option></select>';
  }

  // ---------------------------------------------------------------- actions
  function activate(id, quiet) {
    var b = US.business.get(id); if (!b) return;
    US.business.setActive(id);
    var s = root.state || (typeof state !== "undefined" ? state : null);
    if (s) {
      s.activeBusinessId = id;
      var p = US.business.toLegacy(b);
      s.profile = { concept: p.concept, maxBudget: p.maxBudget, trafficWeight: p.trafficWeight, lowCompWeight: p.lowCompWeight, parkingNeed: p.parkingNeed };
      US.storage.set("urbanProfile", JSON.stringify(s.profile));
    }
    if (app("syncCriteriaControls")) root.syncCriteriaControls();
    if (app("renderAll")) root.renderAll();
    renderCards(); renderWorkspace();
    if (!quiet) toast("Active business: " + b.name);
  }

  function afterSave(biz, created) {
    activate(biz.id, true);
    if (app("logActivity")) root.logActivity("profile", (created ? "Created business " : "Updated business ") + biz.name);
    toast(created ? "Business created: " + biz.name : "Saved changes to " + biz.name);
    if (created) openWorkspace(biz.id);
  }

  function openWorkspace(id, tab) {
    if (id) activate(id, true);
    activeTab = tab || "overview";
    renderWorkspace();
    if (app("switchView")) root.switchView("business");
  }

  // Businesses belong to an account, so a signed-out visitor is asked to sign in first.
  function requireAccount() {
    if (US.session.current().signedIn) return true;
    toast("Sign in or create an account to set up a business.");
    var m = doc.getElementById("authModal"); if (m) m.classList.remove("hidden");
    return false;
  }
  function newBusiness(opts) {
    if (!requireAccount()) return;
    US.ui.plans.guard("business.create", null, function () { US.ui.wizard.open({ onDone: afterSave, prefill: opts && opts.typeId ? { typeId: opts.typeId } : null }); });
  }

  function remove(id) {
    var b = US.business.get(id); if (!b) return;
    var go = function () {
      US.business.remove(id);
      var next = US.business.getActiveId();
      if (next) activate(next, true); else { US.storage.remove("urbanProfile"); if (app("renderAll")) root.renderAll(); }
      renderCards();
      if (root.state && root.state.view === "business") root.switchView(US.business.list().length ? "businesses" : "overview");
      toast("Removed " + b.name);
    };
    if (app("openPhase1Confirm")) root.openPhase1Confirm("Remove “" + b.name + "”?", "This removes the business profile. Research projects and saved sites stay in your account.", go);
    else go();
  }

  function onAction(e) {
    var t = e.target.closest ? e.target.closest("[data-biz-action]") : null;
    if (!t) return;
    var a = t.dataset.bizAction, id = t.dataset.id;
    if (a === "new") newBusiness();
    else if (a === "open") openWorkspace(id);
    else if (a === "activate") activate(id);
    else if (a === "find") { activate(id, true); if (app("evaluateLocation")) root.evaluateLocation(id); }
    else if (a === "edit") { if (requireAccount()) US.ui.wizard.open({ businessId: id, onDone: afterSave }); }
    else if (a === "remove") remove(id);
    else if (a === "ideas") root.switchView("ideas");
    else if (a === "tab") { activeTab = t.dataset.tab; renderWorkspace(); }
  }

  // ---------------------------------------------------------------- workspace
  function registerTab(tab) { tabs = tabs.filter(function (x) { return x.id !== tab.id; }); tabs.push(tab); tabs.sort(function (a, b) { return (a.order || 50) - (b.order || 50); }); }

  function tabOverview(b) {
    var t = US.types.get(b.typeId), note = US.business.scoringNote(b);
    var area = b.areaSqm || {};
    return '<div class="ws-grid">' +
      '<section class="ws-card"><h3>Your brief <span class="prov prov-user">Yours</span></h3><dl class="biz-facts wide">' +
      "<dt>Type</dt><dd>" + esc(t ? t.label : "Unknown") + " " + typeBadge(t) + "</dd>" +
      "<dt>Stage</dt><dd>" + (b.mode === "existing" ? "Already operating" : "Planning a new business") + "</dd>" +
      "<dt>Budget</dt><dd>" + esc(US.business.describeBudget(b.budget)) + "</dd>" +
      "<dt>Floor area</dt><dd>" + (area.min !== null && area.min !== undefined || area.max !== null && area.max !== undefined ? esc((area.min !== null && area.min !== undefined ? area.min : "any") + " – " + (area.max !== null && area.max !== undefined ? area.max : "any") + " m²") : "Any size") + "</dd>" +
      "<dt>Foot traffic</dt><dd>" + b.traffic + "/5</dd><dt>Competition style</dt><dd>" + b.competition + "/5</dd><dt>Parking</dt><dd>" + esc(b.parking) + "</dd></dl>" +
      '<button type="button" class="btn btn-sm" data-biz-action="edit" data-id="' + esc(b.id) + '">Edit brief</button></section>' +
      '<section class="ws-card"><h3>Next steps</h3><ol class="ws-steps">' +
      '<li><button type="button" class="wz-link" data-biz-action="find" data-id="' + esc(b.id) + '">Explore the map for locations →</button></li>' +
      '<li><button type="button" class="wz-link" onclick="switchView(\'compare\')">Compare your shortlisted sites →</button></li>' +
      '<li><button type="button" class="wz-link" onclick="switchView(\'copilot\')">Ask the copilot about this business →</button></li></ol>' +
      (note ? '<div class="wz-note">' + esc(note) + "</div>" : "") +
      "<p class=\"ws-foot\">Use the tabs above to track competitors, log site visits, set reminders, work through the opening checklist and test the numbers in the planner.</p></section></div>";
  }

  function tabBrief(b) {
    function crit(c) {
      var t = (US.ui.critText || function () { return c.kind; })(c);
      return '<li class="wz-crit"><span class="wz-pill ' + c.strength + '">' + (c.strength === "must" ? "Must" : "Prefer") + "</span><span>" + esc(t) + "</span></li>";
    }
    return '<section class="ws-card"><h3>Requirements <span class="prov prov-user">Yours</span></h3>' +
      ((b.criteria || []).length ? '<ul class="wz-crits">' + b.criteria.map(crit).join("") + "</ul>" :
        '<p class="ws-foot">No requirements yet. Add "must" rules (e.g. only in certain khans) or "prefer" rules (e.g. close to a university).</p>') +
      '<button type="button" class="btn btn-sm" data-biz-action="edit" data-id="' + esc(b.id) + '">Edit requirements</button></section>';
  }

  function tabManage(b) {
    return '<section class="ws-card"><h3>Manage</h3>' +
      '<p class="ws-foot">Created ' + esc(new Date(b.createdAt).toLocaleDateString()) + " · last changed " + esc(new Date(b.updatedAt || b.createdAt).toLocaleDateString()) + ".</p>" +
      '<div class="biz-actions"><button type="button" class="btn btn-sm" data-biz-action="edit" data-id="' + esc(b.id) + '">Edit business</button>' +
      '<button type="button" class="btn btn-sm danger" data-biz-action="remove" data-id="' + esc(b.id) + '">Remove business</button></div></section>';
  }

  function renderWorkspace() {
    var host = doc.getElementById("view-business");
    if (!host) return;
    var b = US.business.get(US.business.getActiveId());
    if (!b) {
      host.innerHTML = '<div class="page-heading"><div><div class="eyebrow">Business workspace</div><h1 id="biz-ws-h" tabindex="-1">No business selected</h1></div></div>' + emptyState();
      return;
    }
    var all = [{ id: "overview", label: "Overview", order: 1, render: tabOverview },
      { id: "brief", label: "Requirements", order: 2, render: tabBrief }].concat(tabs, [{ id: "manage", label: "Manage", order: 99, render: tabManage }]);
    var cur = all.filter(function (t) { return t.id === activeTab; })[0] || all[0];
    var t = US.types.get(b.typeId);
    host.innerHTML = '<div class="page-heading"><div><div class="eyebrow">Business workspace</div>' +
      '<h1 id="biz-ws-h" tabindex="-1">' + icon(b) + " " + esc(b.name) + "</h1>" +
      "<p>" + esc(t ? t.label : "") + " · " + (b.mode === "existing" ? "Operating" : "Planned") + " · " + esc(US.business.describeBudget(b.budget)) + "</p></div>" +
      '<div class="page-actions"><button type="button" class="btn btn-primary" data-biz-action="find" data-id="' + esc(b.id) + '">Find locations →</button></div></div>' +
      '<div class="ws-tabs" role="tablist" aria-label="Business workspace">' + all.map(function (x) {
        var on = x.id === cur.id;
        return '<button type="button" role="tab" aria-selected="' + on + '" class="ws-tab' + (on ? " on" : "") + '" data-biz-action="tab" data-tab="' + esc(x.id) + '">' + esc(x.label) + "</button>";
      }).join("") + "</div>" + '<div role="tabpanel">' + cur.render(b) + "</div>";
  }

  function init() {
    doc.addEventListener("click", onAction);
    doc.addEventListener("change", function (e) {
      if (e.target && e.target.id === "bizSwitchSel") {
        if (e.target.value === "__new") { renderSwitcher(); newBusiness(); } else activate(e.target.value);
      }
    });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();

  US.ui = US.ui || {};
  US.ui.businesses = { render: renderCards, renderWorkspace: renderWorkspace, openWorkspace: openWorkspace, activate: activate, registerTab: registerTab, newBusiness: newBusiness, remove: remove };
})(typeof window !== "undefined" ? window : globalThis);
