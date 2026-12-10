/* Where2Open — community listings (user-posted, UNVERIFIED, moderated).
 *
 * People post properties; an admin approves or rejects with a reason; anyone signed in can browse
 * approved ones, report a bad one, or turn one into a saved site for their own business. Where2Open
 * does not verify a listing's price, size or availability. The data class is "user" (shared).
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var num = function (v) { return US.util.num(v); };
  var INTENTS = ["rent", "sale"];
  var TYPES = ["shophouse", "shop", "office", "kiosk", "warehouse", "land", "other"];
  var REPORT_REASONS = ["spam", "wrong_location", "price_misleading", "not_available", "other"];
  var DAY = 86400000, MAX_PER_DAY = 5, FLAG_AT = 3;
  var MATERIAL = ["title", "intent", "propertyType", "price", "areaSqm", "lat", "lng", "contact", "description"];

  function col() { return US.shared.collection("listings"); }
  function me() { return US.storage.driver.get("userEmail"); }
  function slug(e) { return US.util.slug(e); }
  function nameOf(email) { var a = US.roles.accounts().filter(function (x) { return slug(x.email) === slug(email); })[0]; return a ? a.name : String(email).split("@")[0]; }

  function validate(input, ownerId, ignoreId) {
    input = input || {}; var errors = {}, c = {};
    c.title = String(input.title || "").trim();
    if (c.title.length < 3 || c.title.length > 80) errors.title = "Give the listing a title (3–80 characters).";
    c.intent = INTENTS.indexOf(input.intent) >= 0 ? input.intent : null; if (!c.intent) errors.intent = "Is it for rent or for sale?";
    c.propertyType = TYPES.indexOf(input.propertyType) >= 0 ? input.propertyType : "other";
    c.price = num(input.price); if (c.price === null || c.price <= 0) errors.price = "Enter the asking price (more than zero).";
    c.areaSqm = input.areaSqm === "" || input.areaSqm === undefined || input.areaSqm === null ? null : num(input.areaSqm);
    if (c.areaSqm !== null && c.areaSqm <= 0) errors.areaSqm = "Floor area must be more than zero.";
    c.lat = num(input.lat); c.lng = num(input.lng);
    var b = US.open.bounds();
    if (c.lat === null || c.lng === null) errors.location = "Click the map or paste the coordinates.";
    else if (b && (c.lat < b.south || c.lat > b.north || c.lng < b.west || c.lng > b.east)) errors.location = "That point is outside the mapped Phnom Penh area.";
    c.description = String(input.description || "").trim().slice(0, 600);
    c.contact = String(input.contact || "").trim().slice(0, 100);
    if (!errors.title && col().list(function (l) { return l.ownerId === ownerId && l.id !== ignoreId && l.title.toLowerCase() === c.title.toLowerCase(); }).length) errors.title = "You already posted a listing with this title.";
    return { ok: Object.keys(errors).length === 0, errors: errors, clean: c };
  }

  var listings = {
    INTENTS: INTENTS, TYPES: TYPES, REPORT_REASONS: REPORT_REASONS,

    create: function (input) {
      var email = me(); if (!email) return { ok: false, error: "Sign in to post a listing." };
      var owner = slug(email), v = validate(input, owner);
      if (!v.ok) return { ok: false, errors: v.errors };
      var recent = col().list(function (l) { return l.ownerId === owner && Date.now() - new Date(l.createdAt).getTime() < DAY; }).length;
      if (recent >= MAX_PER_DAY) return { ok: false, error: "You can post " + MAX_PER_DAY + " listings a day. Try again tomorrow." };
      var k = US.open.khanAt(v.clean.lat, v.clean.lng);
      var l = Object.assign({ kind: "listing", cls: "user", ownerId: owner, ownerName: nameOf(email), khan: k ? { id: k.id, name: k.name } : null, status: "pending", moderation: null, reports: [] }, v.clean);
      col().put(l); US.audit.log(email, "listing.create", l.id, l.title);
      return { ok: true, listing: l };
    },
    get: function (id) { var l = col().get(id); return l && l.status === "removed" ? null : l; },
    /** What this account is allowed to see: approved listings, plus its own in any state. */
    visible: function () { var o = slug(me()); return col().list(function (l) { return l.status === "approved" || l.ownerId === o; }); },
    approved: function () { return col().list(function (l) { return l.status === "approved"; }); },
    mine: function () { var o = slug(me()); return col().list(function (l) { return l.ownerId === o; }).sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }); },
    pending: function () { return col().list(function (l) { return l.status === "pending"; }).sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; }); },
    reported: function () { return col().list(function (l) { return l.reports.length > 0 && l.status !== "removed"; }).sort(function (a, b) { return b.reports.length - a.reports.length; }); },
    near: function (lat, lng, r) { return listings.approved().map(function (l) { return Object.assign({ d: Math.round(US.geo.haversine(lat, lng, l.lat, l.lng)) }, l); }).filter(function (l) { return l.d <= r; }).sort(function (a, b) { return a.d - b.d; }); },

    /** Owner edit. A material change to an approved listing sends it back for review. */
    edit: function (id, patch) {
      var l = col().get(id), owner = slug(me());
      if (!l || l.ownerId !== owner) return { ok: false, error: "You can only edit your own listings." };
      var v = validate(Object.assign({}, l, patch), owner, id);
      if (!v.ok) return { ok: false, errors: v.errors };
      var changed = MATERIAL.some(function (k) { return String(l[k]) !== String(v.clean[k]); });
      Object.assign(l, v.clean);
      var k = US.open.khanAt(l.lat, l.lng); l.khan = k ? { id: k.id, name: k.name } : null;
      if (changed && l.status === "approved") { l.status = "pending"; l.moderation = null; }
      if (changed && l.status === "rejected") { l.status = "pending"; l.moderation = null; }
      col().put(l); return { ok: true, listing: l, resubmitted: changed };
    },
    remove: function (id) {
      var l = col().get(id), email = me(), admin = US.roles.isAdmin(email);
      if (!l) return { ok: false, error: "Listing not found." };
      if (l.ownerId !== slug(email) && !admin) return { ok: false, error: "You can only remove your own listings." };
      l.status = "removed"; col().put(l);
      US.audit.log(email, admin && l.ownerId !== slug(email) ? "listing.remove.admin" : "listing.remove", id, l.title);
      return { ok: true };
    },

    // ---------------------------------------------------------------- moderation
    moderate: function (id, decision, reason) {
      var email = me(); if (!US.roles.isAdmin(email)) return { ok: false, error: "Only admins can moderate listings." };
      var l = col().get(id); if (!l) return { ok: false, error: "Listing not found." };
      if (["approve", "reject"].indexOf(decision) < 0) return { ok: false, error: "Unknown decision." };
      var why = String(reason || "").trim();
      if (decision === "reject" && why.length < 5) return { ok: false, error: "Say why you are rejecting it, so the owner can fix it." };
      l.status = decision === "approve" ? "approved" : "rejected";
      l.moderation = { by: email, at: US.util.now(), reason: why.slice(0, 300) };
      if (decision === "approve") l.reports = [];
      col().put(l); US.audit.log(email, "listing." + decision, id, why || l.title);
      return { ok: true, listing: l };
    },
    report: function (id, reason, text) {
      var email = me(), l = col().get(id); if (!email) return { ok: false, error: "Sign in to report a listing." };
      if (!l || l.status !== "approved") return { ok: false, error: "That listing is not available to report." };
      if (l.ownerId === slug(email)) return { ok: false, error: "You cannot report your own listing." };
      if (REPORT_REASONS.indexOf(reason) < 0) return { ok: false, error: "Choose a reason." };
      if (l.reports.some(function (r) { return r.by === slug(email); })) return { ok: false, error: "You already reported this listing." };
      l.reports.push({ by: slug(email), reason: reason, text: String(text || "").slice(0, 200), at: US.util.now() });
      var flagged = l.reports.length >= FLAG_AT;
      if (flagged) { l.status = "pending"; l.moderation = { by: "system", at: US.util.now(), reason: "Sent back for review after " + l.reports.length + " reports." }; }
      col().put(l); US.audit.log(email, "listing.report", id, reason);
      return { ok: true, flagged: flagged };
    },
    dismissReports: function (id) {
      var email = me(); if (!US.roles.isAdmin(email)) return { ok: false, error: "Only admins can do this." };
      var l = col().get(id); if (!l) return { ok: false }; l.reports = []; col().put(l); US.audit.log(email, "listing.reports.dismiss", id, l.title); return { ok: true };
    },

    /** Calculated hints for the moderator. Never an automatic decision. */
    hints: function (l) {
      var out = [];
      var dupes = col().list(function (o) { return o.id !== l.id && o.status !== "removed" && o.intent === l.intent && US.geo.haversine(l.lat, l.lng, o.lat, o.lng) < 30; });
      if (dupes.length) out.push("Within 30 m of another " + l.intent + " listing (“" + dupes[0].title + "”).");
      var peers = listings.approved().filter(function (o) { return o.id !== l.id && o.intent === l.intent && o.areaSqm && US.geo.haversine(l.lat, l.lng, o.lat, o.lng) < 1500; });
      if (l.areaSqm && peers.length >= 3) {
        var per = peers.map(function (o) { return o.price / o.areaSqm; }).sort(function (a, b) { return a - b; }), med = per[Math.floor((per.length - 1) / 2)], mine = l.price / l.areaSqm;
        if (mine > med * 2) out.push("Price per m² is more than twice the median of " + peers.length + " nearby approved listings.");
        else if (mine < med * 0.4) out.push("Price per m² is under 40% of the median of " + peers.length + " nearby approved listings.");
      }
      if (/(\+?\d[\d\s-]{7,}|@[a-z0-9.-]+\.[a-z]{2,})/i.test(l.description)) out.push("The description contains what looks like contact details.");
      if (!l.areaSqm) out.push("No floor area given.");
      return out;
    },

    /** What to hand to US.sites.create so a listing becomes a saved site for a business. */
    asSiteInput: function (listing, business) {
      var b = business && US.schema.normalizeBudget(business.budget);
      var sameKind = b && ((b.intent === "rent" && listing.intent === "rent") || (b.intent === "buy" && listing.intent === "sale"));
      return { businessId: business ? business.id : null, name: listing.title, lat: listing.lat, lng: listing.lng,
        rent: sameKind || !b ? listing.price : null, areaSqm: listing.areaSqm, notes: "From community listing (unverified). " + (listing.contact ? "Contact: " + listing.contact : ""), sameKind: !!sameKind };
    }
  };

  US.listings = listings;
})(typeof window !== "undefined" ? window : globalThis);
