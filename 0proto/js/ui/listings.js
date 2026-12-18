/* Where2Open — Community listings page: browse, post, manage your own, report.
 * Listings are USER-posted, UNVERIFIED and moderated. The page says so, the cards say so.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  var tab = "browse", editing = null, filter = { intent: "all", q: "" }, notice = "";
  function $(id) { return doc.getElementById(id); }
  function toast(m) { if (typeof root.showToast === "function") root.showToast(m); }
  function me() { return US.storage.driver.get("userEmail"); }
  function biz() { return US.business.get(US.business.getActiveId()); }
  function money(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
  function userTag() { return US.prov.badge(US.prov.tag(1, { cls: "user" })); }
  var STATUS = { pending: ["warn", "Pending review"], approved: ["ok", "Approved"], rejected: ["bad", "Rejected"], removed: ["unk", "Removed"] };

  function card(l, mine) {
    var per = l.areaSqm ? " · " + money(l.price / l.areaSqm) + "/m²" : "";
    var st = STATUS[l.status] || ["unk", l.status];
    var rep = !mine && l.ownerId !== US.util.slug(me());
    return '<article class="ls-card" data-ls="' + esc(l.id) + '"><div class="ls-head"><div><h3>' + esc(l.title) + '</h3><div class="ex-muted">' + esc(l.propertyType) + " · " + (l.khan ? esc(l.khan.name) : "outside khans") + " · posted by " + esc(l.ownerName) + "</div></div>" +
      '<div class="ls-price"><strong>' + money(l.price) + "</strong><small>" + (l.intent === "rent" ? "per month" : "for sale") + (l.areaSqm ? " · " + l.areaSqm + " m²" : "") + per + "</small></div></div>" +
      (l.description ? "<p>" + esc(l.description) + "</p>" : "") + '<div class="ls-chips">' + userTag() + '<span class="sv-chip unk">Unverified</span>' + (mine ? '<span class="sv-chip ' + st[0] + '">' + st[1] + "</span>" : "") + "</div>" +
      (mine && l.moderation && l.moderation.reason ? '<p class="ex-muted">Moderator note: ' + esc(l.moderation.reason) + "</p>" : "") +
      (l.contact && (mine || l.status === "approved") ? '<p class="ex-muted">Contact: ' + esc(l.contact) + "</p>" : "") +
      '<div class="biz-actions">' + (l.status === "approved" ? '<button type="button" class="btn btn-sm" data-ls-map="' + esc(l.id) + '">See on map &amp; analyse</button><button type="button" class="btn btn-sm btn-primary" data-ls-save="' + esc(l.id) + '">Save as site</button>' : "") +
      (mine ? '<button type="button" class="btn btn-sm" data-ls-edit="' + esc(l.id) + '">Edit</button><button type="button" class="btn btn-sm danger" data-ls-rm="' + esc(l.id) + '">Remove</button>' : "") + "</div>" +
      (rep && l.status === "approved" ? '<details class="ls-report"><summary>Report this listing</summary><div class="ls-report-row"><select class="field-select" data-ls-reason aria-label="Reason">' + US.listings.REPORT_REASONS.map(function (r) { return '<option value="' + r + '">' + r.replace(/_/g, " ") + "</option>"; }).join("") + '</select><button type="button" class="btn btn-sm" data-ls-report="' + esc(l.id) + '">Send report</button></div></details>' : "") + "</article>";
  }

  function form(l) {
    var v = l || {};
    function f(id, label, input, hint) { return '<div class="field"><label for="' + id + '">' + label + (hint ? ' <span class="wz-opt">' + hint + "</span>" : "") + "</label>" + input + '<div class="wz-error" data-lserr="' + id.replace("ls", "").toLowerCase() + '"></div></div>'; }
    return '<form id="lsForm" novalidate class="ls-form"><h3>' + (l ? "Edit listing" : "Post a listing") + " " + userTag() + "</h3>" +
      '<div class="ex-banner warn">Where2Open does not verify listings. An admin reviews each one before it is shown. Material changes send an approved listing back for review. The contact you enter is shown to other signed-in users.</div>' +
      f("lsTitle", "Title", '<input id="lsTitle" class="field-input" maxlength="80" value="' + esc(v.title || "") + '" placeholder="e.g. Corner shophouse near Street 51">') +
      '<div class="wz-two">' + f("lsIntent", "For", '<select id="lsIntent" class="field-select"><option value="rent"' + (v.intent === "rent" || !v.intent ? " selected" : "") + '>Rent</option><option value="sale"' + (v.intent === "sale" ? " selected" : "") + ">Sale</option></select>") +
      f("lsType", "Type", '<select id="lsType" class="field-select">' + US.listings.TYPES.map(function (t) { return '<option value="' + t + '"' + (v.propertyType === t ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select>") + "</div>" +
      '<div class="wz-two">' + f("lsPrice", "Asking price ($)", '<input id="lsPrice" type="number" min="0" step="any" class="field-input" value="' + esc(v.price || "") + '" placeholder="per month if renting">') + f("lsArea", "Floor area (m²)", '<input id="lsArea" type="number" min="0" step="any" class="field-input" value="' + esc(v.areaSqm || "") + '">', "optional") + "</div>" +
      '<div class="field"><label for="lsSearch">Location</label><input id="lsSearch" type="search" class="field-input" placeholder="Search a street, landmark or khan, or paste lat, lng" autocomplete="off"><ul class="ex-results" id="lsResults" hidden></ul>' +
      '<div class="wz-two"><div><input id="lsLat" type="number" step="any" class="field-input" placeholder="latitude" value="' + esc(v.lat || "") + '" aria-label="Latitude"></div><div><input id="lsLng" type="number" step="any" class="field-input" placeholder="longitude" value="' + esc(v.lng || "") + '" aria-label="Longitude"></div></div>' +
      '<button type="button" class="wz-link" data-ls-here>Use the point I last analysed on the map</button><div class="wz-error" data-lserr="location"></div></div>' +
      f("lsDesc", "Description", '<textarea id="lsDesc" rows="3" maxlength="600" class="field-input">' + esc(v.description || "") + "</textarea>", "optional") +
      f("lsContact", "Contact", '<input id="lsContact" class="field-input" maxlength="100" value="' + esc(v.contact || "") + '" placeholder="phone, Telegram or email">', "optional, shown to other users") +
      '<div class="wz-error" id="lsGeneral" role="alert"></div><div class="biz-actions"><button type="submit" class="btn btn-primary">' + (l ? "Save changes" : "Submit for review") + '</button>' + (l ? '<button type="button" class="btn" data-ls-cancel>Cancel</button>' : "") + "</div></form>";
  }

  function render() {
    var host = $("listingsRoot"); if (!host) return;
    var head = '<div class="page-heading"><div><div class="eyebrow">Shared layer</div><h1 id="listings-h" tabindex="-1">Community listings</h1><p>Properties posted by people using Where2Open. Not verified by Where2Open: always check on site.</p></div>' +
      '<div class="page-actions"><button class="btn" data-ls-tab="browse">Browse</button><button class="btn" data-ls-tab="mine">My listings</button><button class="btn btn-primary" data-ls-tab="post">+ Post a listing</button></div></div>';
    if (!me()) { host.innerHTML = head + '<div class="biz-empty"><h3>Sign in to see listings</h3></div>'; return; }
    var body = "";
    if (tab === "post") body = form(editing ? US.listings.get(editing) : null);
    else if (tab === "mine") {
      var m = US.listings.mine();
      body = (notice ? '<div class="ex-banner ok">' + esc(notice) + "</div>" : "") + (m.length ? '<div class="ls-list">' + m.map(function (l) { return card(l, true); }).join("") + "</div>" : '<div class="biz-empty"><h3>You have not posted anything</h3><p>Post a property you rent out or sell. An admin reviews it before others see it.</p><button class="btn btn-primary" data-ls-tab="post">+ Post a listing</button></div>');
    } else {
      var all = US.listings.approved().filter(function (l) { return (filter.intent === "all" || l.intent === filter.intent) && (!filter.q || (l.title + " " + (l.khan ? l.khan.name : "") + " " + l.description).toLowerCase().indexOf(filter.q.toLowerCase()) >= 0); });
      body = '<div class="sv-bar"><label>For <select id="lsFilterIntent" class="field-select"><option value="all">Rent and sale</option><option value="rent"' + (filter.intent === "rent" ? " selected" : "") + '>Rent</option><option value="sale"' + (filter.intent === "sale" ? " selected" : "") + '>Sale</option></select></label>' +
        '<label>Search <input id="lsFilterQ" type="search" class="field-input" value="' + esc(filter.q) + '" placeholder="title, khan…"></label><span class="ex-muted">' + all.length + " approved listing" + (all.length === 1 ? "" : "s") + "</span></div>" +
        (all.length ? '<div class="ls-list">' + all.map(function (l) { return card(l, false); }).join("") + "</div>" : '<div class="biz-empty"><h3>No approved listings yet</h3><p>Be the first: post a property. An admin will review it.</p><button class="btn btn-primary" data-ls-tab="post">+ Post a listing</button></div>');
    }
    host.innerHTML = head + body;
  }

  function readForm() { return { title: $("lsTitle").value, intent: $("lsIntent").value, propertyType: $("lsType").value, price: $("lsPrice").value, areaSqm: $("lsArea").value, lat: $("lsLat").value, lng: $("lsLng").value, description: $("lsDesc").value, contact: $("lsContact").value }; }
  function showErrors(errs) { doc.querySelectorAll("[data-lserr]").forEach(function (e) { e.textContent = errs && errs[e.dataset.lserr] ? errs[e.dataset.lserr] : ""; }); }

  function saveAsSite(l) {
    var b = biz(); if (!b) { toast("Create a business first, then save listings as sites for it."); US.ui.businesses.newBusiness(); return; }
    US.ui.plans.guard("site.save", null, function () {
      var input = US.listings.asSiteInput(l, b), r = US.sites.create(input);
      if (!r.ok) { toast(r.error); return; }
      toast("Saved “" + l.title + "” as a site" + (input.sameKind ? "" : ". Its price was not copied because it does not match your budget type."));
      render(); if (typeof root.renderAll === "function") root.renderAll();
    });
  }

  doc.addEventListener("click", function (e) {
    var t, host = $("listingsRoot"); if (!host || !host.contains(e.target)) return;
    if ((t = e.target.closest("[data-ls-tab]"))) { tab = t.dataset.lsTab; editing = null; notice = ""; render(); return; }
    if ((t = e.target.closest("[data-ls-map]"))) { var l = US.listings.get(t.dataset.lsMap); if (l) US.ui.explore.focusPoint(l.lat, l.lng, l.title, l); return; }
    if ((t = e.target.closest("[data-ls-save]"))) { var l2 = US.listings.get(t.dataset.lsSave); if (l2) saveAsSite(l2); return; }
    if ((t = e.target.closest("[data-ls-edit]"))) { editing = t.dataset.lsEdit; tab = "post"; render(); return; }
    if ((t = e.target.closest("[data-ls-rm]"))) {
      var id = t.dataset.lsRm, go = function () { US.listings.remove(id); toast("Listing removed"); render(); if (US.ui.plans) US.ui.plans.render(); };
      if (typeof root.openPhase1Confirm === "function") root.openPhase1Confirm("Remove this listing?", "It disappears for everyone.", go); else go(); return;
    }
    if ((t = e.target.closest("[data-ls-report]"))) { var r = US.listings.report(t.dataset.lsReport, t.parentNode.querySelector("[data-ls-reason]").value); toast(r.ok ? "Thanks. An admin will look at it." : r.error); if (r.ok) render(); return; }
    if (e.target.closest("[data-ls-cancel]")) { editing = null; tab = "mine"; render(); return; }
    if (e.target.closest("[data-ls-here]")) { var p = US.ui.explore && US.ui.explore.currentPoint(); if (!p) { toast("Analyse a point on the map first."); return; } $("lsLat").value = p.lat.toFixed(6); $("lsLng").value = p.lng.toFixed(6); return; }
    if ((t = e.target.closest("#lsResults button[data-go]"))) { var ll = t.dataset.go.split(","); $("lsLat").value = Number(ll[0]).toFixed(6); $("lsLng").value = Number(ll[1]).toFixed(6); $("lsResults").hidden = true; $("lsSearch").value = t.dataset.label || ""; }
  });
  doc.addEventListener("input", function (e) {
    if (e.target.id === "lsFilterQ") { filter.q = e.target.value; var pos = e.target.selectionStart; render(); var q = $("lsFilterQ"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } return; }
    if (e.target.id !== "lsSearch") return;
    var list = $("lsResults"), v = e.target.value, m = v.trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
    if (m) { $("lsLat").value = m[1]; $("lsLng").value = m[2]; list.hidden = true; return; }
    var res = US.open.searchPlaces(v, 6);
    list.hidden = !res.length;
    list.innerHTML = res.map(function (r) { return '<li><button type="button" data-go="' + r.lat + "," + r.lng + '" data-label="' + esc(r.label) + '"><strong>' + esc(r.label) + "</strong><span>" + esc(r.sub) + "</span></button></li>"; }).join("");
  });
  doc.addEventListener("change", function (e) { if (e.target.id === "lsFilterIntent") { filter.intent = e.target.value; render(); } });
  doc.addEventListener("submit", function (e) {
    if (!e.target || e.target.id !== "lsForm") return;
    e.preventDefault();
    var input = readForm(), r;
    if (editing) r = US.listings.edit(editing, input);
    else { var c = US.plans.can("listing.post"); if (!c.ok) { US.ui.plans.showUpgrade(c); return; } r = US.listings.create(input); }
    if (!r.ok) { showErrors(r.errors); $("lsGeneral").textContent = r.error || ""; return; }
    notice = editing ? (r.resubmitted ? "Saved. Because you changed key details, it is back in review." : "Saved.") : "Submitted. An admin will review it before others can see it.";
    editing = null; tab = "mine"; render(); if (US.ui.admin) US.ui.admin.syncNav();
  });
  doc.addEventListener("us:view", function (e) { if (e.detail && e.detail.view === "listings") render(); });

  US.ui = US.ui || {};
  US.ui.listings = { render: render };
})(typeof window !== "undefined" ? window : globalThis);
