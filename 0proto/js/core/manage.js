/* Where2Open — running the search like a project (class: "user").
 *
 *   reminders   follow-ups with a due date ("visit again next Friday", "recheck competitor prices next month")
 *   visits      what you saw on a site visit: when, passers-by counted, rating, notes
 *   competitors people you chose to watch (from open data or typed in) + dated observations (prices, busyness)
 *   checklist   opening checklist, seeded from a generic template the person chooses to add
 *   scenarios   saved what-if assumptions for the planner (inputs only; results are recomputed)
 *
 * Dates are local calendar days, "YYYY-MM-DD". Everything stored here is what the person typed; the
 * system adds timestamps and ownership, never numbers.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var num = function (v) { return US.util.num(v); };

  // ================================================================ dates
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); if (!m) return null; var d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null; }
  var dates = {
    today: function () { return iso(new Date()); },
    isValid: function (s) { return parse(s) !== null; },
    addDays: function (s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); },
    /** Same day next month(s); clamps to the end of a shorter month (31 Jan + 1 month = 28/29 Feb). */
    addMonths: function (s, n) {
      var d = parse(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
      var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d);
    },
    /** The next given weekday strictly after `s` (0 = Sunday … 5 = Friday). "Next Friday" on a Friday is a week away. */
    nextWeekday: function (s, dow) { var d = parse(s); var add = (dow - d.getDay() + 7) % 7; d.setDate(d.getDate() + (add === 0 ? 7 : add)); return iso(d); },
    diffDays: function (a, b) { return Math.round((parse(b) - parse(a)) / 86400000); },
    label: function (s) { var d = parse(s); return d ? d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : ""; }
  };

  // ================================================================ reminders
  var REMINDER_KINDS = ["visit", "competitor", "contact", "financial", "checklist", "other"];
  var REPEATS = ["none", "weekly", "monthly"];
  function remRepo() { return US.storage.repo("reminder"); }

  var PRESETS = [
    { id: "revisit", kind: "visit", text: "Visit this location again", when: function (t) { return dates.nextWeekday(t, 5); }, whenLabel: "next Friday" },
    { id: "recheck", kind: "competitor", text: "Recheck competitor prices", when: function (t) { return dates.addMonths(t, 1); }, whenLabel: "in a month" },
    { id: "contact", kind: "contact", text: "Contact the property owner", when: function (t) { return dates.addDays(t, 3); }, whenLabel: "in 3 days" },
    { id: "finance", kind: "financial", text: "Review the financial assumptions", when: function (t) { return dates.addDays(t, 14); }, whenLabel: "in 2 weeks" }
  ];

  var reminders = {
    PRESETS: PRESETS, KINDS: REMINDER_KINDS,
    create: function (input) {
      input = input || {};
      var text = String(input.text || "").trim();
      if (text.length < 3) return { ok: false, error: "Write what you need to do (a few words)." };
      if (text.length > 160) return { ok: false, error: "Keep the reminder under 160 characters." };
      if (!dates.isValid(input.dueAt)) return { ok: false, error: "Choose a valid date." };
      var repeat = REPEATS.indexOf(input.repeat) >= 0 ? input.repeat : "none";
      var kind = REMINDER_KINDS.indexOf(input.kind) >= 0 ? input.kind : "other";
      if (input.businessId && !US.business.get(input.businessId)) return { ok: false, error: "That business no longer exists." };
      if (input.siteId && !US.sites.get(input.siteId)) return { ok: false, error: "That site no longer exists." };
      var r = US.schema.make("reminder", { text: text, dueAt: input.dueAt, businessId: input.businessId || null, siteId: input.siteId || null, kind: kind, repeat: repeat, done: false, doneAt: null });
      remRepo().put(r); return { ok: true, reminder: r };
    },
    get: function (id) { return remRepo().get(id); },
    list: function (businessId) { return remRepo().list(function (r) { return !businessId || r.businessId === businessId; }).sort(function (a, b) { return a.dueAt < b.dueAt ? -1 : a.dueAt > b.dueAt ? 1 : 0; }); },
    /** Mark done. A repeating reminder spawns the next one so nothing silently lapses. */
    complete: function (id) {
      var r = remRepo().get(id); if (!r) return { ok: false, error: "Reminder not found." };
      if (r.done) return { ok: true, reminder: r };
      r.done = true; r.doneAt = US.util.now(); remRepo().put(r);
      var next = null;
      if (r.repeat !== "none") {
        var base = dates.today() > r.dueAt ? dates.today() : r.dueAt;           // never schedule into the past
        next = reminders.create({ text: r.text, dueAt: r.repeat === "weekly" ? dates.addDays(base, 7) : dates.addMonths(base, 1), businessId: r.businessId, siteId: r.siteId, kind: r.kind, repeat: r.repeat }).reminder;
      }
      return { ok: true, reminder: r, next: next };
    },
    reopen: function (id) { var r = remRepo().get(id); if (!r) return { ok: false }; r.done = false; r.doneAt = null; remRepo().put(r); return { ok: true, reminder: r }; },
    reschedule: function (id, dueAt) {
      var r = remRepo().get(id); if (!r) return { ok: false, error: "Reminder not found." };
      if (!dates.isValid(dueAt)) return { ok: false, error: "Choose a valid date." };
      r.dueAt = dueAt; remRepo().put(r); return { ok: true, reminder: r };
    },
    remove: function (id) { return remRepo().remove(id); },
    /** Group open reminders for display. `today` is injectable for tests. */
    buckets: function (list, today) {
      today = today || dates.today();
      var out = { overdue: [], today: [], week: [], later: [], done: [] }, weekEnd = dates.addDays(today, 7);
      list.forEach(function (r) {
        if (r.done) out.done.push(r);
        else if (r.dueAt < today) out.overdue.push(r);
        else if (r.dueAt === today) out.today.push(r);
        else if (r.dueAt <= weekEnd) out.week.push(r);
        else out.later.push(r);
      });
      out.done.sort(function (a, b) { return a.doneAt < b.doneAt ? 1 : -1; });
      return out;
    },
    /** How many need attention now (overdue + due today). Drives the nav badge. */
    dueCount: function (today) { var b = reminders.buckets(reminders.list(), today); return b.overdue.length + b.today.length; }
  };

  // ================================================================ site visits
  var TIMES = ["morning", "lunch", "afternoon", "evening", "weekend"];
  function visitRepo() { return US.storage.repo("visit"); }
  var visits = {
    TIMES: TIMES,
    create: function (input) {
      input = input || {};
      var site = US.sites.get(input.siteId);
      if (!site) return { ok: false, error: "Choose a saved site." };
      if (!dates.isValid(input.visitedAt)) return { ok: false, error: "Choose the date of the visit." };
      if (input.visitedAt > dates.today()) return { ok: false, error: "A visit cannot be in the future. Use a reminder for planned visits." };
      var passers = input.passersBy === "" || input.passersBy === undefined || input.passersBy === null ? null : num(input.passersBy);
      if (passers !== null && (passers < 0 || passers !== Math.floor(passers))) return { ok: false, error: "Passers-by must be a whole number, 0 or more." };
      var rating = input.rating === "" || input.rating === undefined || input.rating === null ? null : num(input.rating);
      if (rating !== null && (rating < 1 || rating > 5 || rating !== Math.floor(rating))) return { ok: false, error: "Rating is 1 to 5." };
      var mins = input.countMinutes === "" || input.countMinutes === undefined || input.countMinutes === null ? null : num(input.countMinutes);
      if (passers !== null && (mins === null || mins <= 0)) return { ok: false, error: "Say how many minutes you counted passers-by for." };
      var time = TIMES.indexOf(input.timeOfDay) >= 0 ? input.timeOfDay : null;
      var notes = String(input.notes || "").trim().slice(0, 1000);
      if (passers === null && rating === null && !notes) return { ok: false, error: "Record at least a count, a rating or a note." };
      var v = US.schema.make("visit", { siteId: site.id, businessId: site.businessId, visitedAt: input.visitedAt, timeOfDay: time, passersBy: passers, countMinutes: passers === null ? null : mins, rating: rating, notes: notes });
      visitRepo().put(v);
      return { ok: true, visit: v };
    },
    list: function (siteId) { return visitRepo().list(function (v) { return !siteId || v.siteId === siteId; }).sort(function (a, b) { return a.visitedAt < b.visitedAt ? 1 : a.visitedAt > b.visitedAt ? -1 : 0; }); },
    listForBusiness: function (businessId) { return visitRepo().list(function (v) { return v.businessId === businessId; }).sort(function (a, b) { return a.visitedAt < b.visitedAt ? 1 : -1; }); },
    remove: function (id) { return visitRepo().remove(id); },
    /** Per-site summary. Counts are normalised to "per 10 minutes" so visits of different length compare. */
    summary: function (siteId) {
      var list = visits.list(siteId), rated = list.filter(function (v) { return v.rating !== null; });
      var counted = list.filter(function (v) { return v.passersBy !== null && v.countMinutes; });
      var per10 = counted.map(function (v) { return v.passersBy / v.countMinutes * 10; });
      var byTime = {};
      counted.forEach(function (v) { if (!v.timeOfDay) return; (byTime[v.timeOfDay] = byTime[v.timeOfDay] || []).push(v.passersBy / v.countMinutes * 10); });
      var avg = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; };
      var byTimeAvg = {}; Object.keys(byTime).forEach(function (k) { byTimeAvg[k] = Math.round(avg(byTime[k]) * 10) / 10; });
      return { visits: list.length, lastVisit: list.length ? list[0].visitedAt : null, avgRating: rated.length ? Math.round(avg(rated.map(function (v) { return v.rating; })) * 10) / 10 : null,
        avgPer10: per10.length ? Math.round(avg(per10) * 10) / 10 : null, byTime: byTimeAvg, counts: per10.length };
    }
  };

  // ================================================================ competitor tracker
  function compRepo() { return US.storage.repo("competitor"); }
  function obsRepo() { return US.storage.repo("competitorObs"); }
  var BUSY = ["quiet", "moderate", "busy"];
  var competitors = {
    BUSY: BUSY,
    track: function (input) {
      input = input || {};
      var biz = US.business.get(input.businessId); if (!biz) return { ok: false, error: "Choose a business first." };
      var name = String(input.name || "").trim();
      if (name.length < 2) return { ok: false, error: "Give the competitor a name." };
      if (name.length > 80) return { ok: false, error: "Name is too long (80 max)." };
      var lat = input.lat === undefined || input.lat === null || input.lat === "" ? null : num(input.lat), lng = input.lng === undefined || input.lng === null || input.lng === "" ? null : num(input.lng);
      if ((lat === null) !== (lng === null)) return { ok: false, error: "Give both latitude and longitude, or neither." };
      var existing = compRepo().list(function (c) { return c.businessId === biz.id; });
      if (existing.some(function (c) { return (input.placeRef && c.placeRef === input.placeRef) || c.name.toLowerCase() === name.toLowerCase(); })) return { ok: false, error: "You are already tracking “" + name + "”." };
      var c = US.schema.make("competitor", { businessId: biz.id, name: name, lat: lat, lng: lng, placeRef: input.placeRef || null, sub: input.sub || null, source: input.placeRef ? "open" : "manual" });
      compRepo().put(c); return { ok: true, competitor: c };
    },
    get: function (id) { return compRepo().get(id); },
    list: function (businessId) { return compRepo().list(function (c) { return c.businessId === businessId; }).sort(function (a, b) { return a.name.localeCompare(b.name); }); },
    untrack: function (id) { obsRepo().list(function (o) { return o.competitorId === id; }).forEach(function (o) { obsRepo().remove(o.id); }); return compRepo().remove(id); },
    observe: function (competitorId, input) {
      input = input || {};
      var c = compRepo().get(competitorId); if (!c) return { ok: false, error: "Competitor not found." };
      if (!dates.isValid(input.observedAt)) return { ok: false, error: "Choose the date you saw this." };
      if (input.observedAt > dates.today()) return { ok: false, error: "An observation cannot be in the future." };
      var price = input.price === "" || input.price === undefined || input.price === null ? null : num(input.price);
      if (price !== null && price < 0) return { ok: false, error: "Price cannot be negative." };
      var item = String(input.item || "").trim().slice(0, 60);
      if (price !== null && !item) return { ok: false, error: "Say what the price is for (e.g. latte, haircut, 1 hour)." };
      var busy = BUSY.indexOf(input.busy) >= 0 ? input.busy : null;
      var notes = String(input.notes || "").trim().slice(0, 500);
      if (price === null && !busy && !notes) return { ok: false, error: "Record a price, how busy it was, or a note." };
      var o = US.schema.make("competitorObs", { competitorId: c.id, businessId: c.businessId, observedAt: input.observedAt, item: price === null ? null : item, price: price, busy: busy, notes: notes });
      obsRepo().put(o); return { ok: true, observation: o };
    },
    observations: function (competitorId) { return obsRepo().list(function (o) { return o.competitorId === competitorId; }).sort(function (a, b) { return a.observedAt < b.observedAt ? 1 : a.observedAt > b.observedAt ? -1 : 0; }); },
    removeObservation: function (id) { return obsRepo().remove(id); },
    /** Latest observation, and the price change for the SAME item between its two most recent readings. */
    status: function (c, today) {
      today = today || dates.today();
      var obs = competitors.observations(c.id), last = obs[0] || null, trend = null;
      if (last && last.price !== null) {
        var same = obs.filter(function (o) { return o.price !== null && o.item && last.item && o.item.toLowerCase() === last.item.toLowerCase(); });
        if (same.length >= 2 && same[1].price > 0) trend = { item: last.item, from: same[1].price, to: same[0].price, pct: Math.round((same[0].price - same[1].price) / same[1].price * 1000) / 10, days: dates.diffDays(same[1].observedAt, same[0].observedAt) };
      }
      var age = last ? dates.diffDays(last.observedAt, today) : null;
      return { observations: obs.length, last: last, trend: trend, daysSince: age, recheckDue: age === null || age >= 30 };
    },
    /** Named competitor places from open data near a point, not yet tracked. */
    candidates: function (businessId, lat, lng, radius, limit) {
      var biz = US.business.get(businessId), type = biz && US.types.get(biz.typeId);
      if (!type) return [];
      var tracked = compRepo().list(function (c) { return c.businessId === businessId; });
      var refs = {}; tracked.forEach(function (c) { if (c.placeRef) refs[c.placeRef] = 1; });
      var list = US.open.placesWithin(lat, lng, radius || 800, type.competitorSubs || []) || [];
      var tax = US.open.taxonomy();
      return list.filter(function (p) { return p.name && !refs[refOf(p)]; }).slice(0, limit || 8).map(function (p) {
        var s = tax && tax.subs.filter(function (x) { return x.id === p.sub; })[0];
        return { name: p.name, lat: p.lat, lng: p.lng, d: Math.round(p.d), sub: p.sub, subLabel: s ? s.label : p.sub, placeRef: refOf(p) };
      });
    }
  };
  function refOf(p) { return p.osm ? "osm:" + p.osm : "pt:" + p.lat.toFixed(5) + "," + p.lng.toFixed(5); }

  // ================================================================ opening checklist
  function chkRepo() { return US.storage.repo("checklistItem"); }
  // Deliberately generic: no legal or fee claims. Each item tells the person to confirm, not what the rule is.
  var TEMPLATE = [
    ["Plan & money", ["Write down your target customers and what you sell", "Set a total budget, including a cash buffer for slow months", "Run the break-even planner with your real quotes"]],
    ["Premises", ["Visit the shortlisted site at different times of day", "Read the lease: term, rent increases, deposit, who fixes what, break clause", "Ask the landlord about permitted use for your kind of business", "Check power, water, internet and drainage suit your equipment", "Agree in writing who pays for the fit-out"]],
    ["Legal & paperwork", ["Find out what business registration your type requires and who handles it", "Find out which tax registrations apply to you", "Check whether your type of business needs any licence or permit", "Check signage, food-safety or health rules that apply to you"]],
    ["Fit-out & equipment", ["Get at least two written quotes for the fit-out", "List the equipment and furniture you need, with prices", "Set a fit-out timeline that ends before your first rent-paying month"]],
    ["People & suppliers", ["Decide who you need to hire and the monthly cost", "Line up suppliers and compare their prices", "Set up a way to take payments"]],
    ["Launch", ["Set an opening date and work backwards from it", "Plan how people will find out you opened", "Plan the first month review: sales, costs, what to change"]]
  ];
  var checklist = {
    TEMPLATE: TEMPLATE,
    list: function (businessId) { return chkRepo().list(function (i) { return i.businessId === businessId; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); },
    seed: function (businessId) {
      if (!US.business.get(businessId)) return { ok: false, error: "Choose a business first." };
      if (checklist.list(businessId).length) return { ok: false, error: "This business already has a checklist." };
      var n = 0;
      TEMPLATE.forEach(function (g) { g[1].forEach(function (t) { chkRepo().put(US.schema.make("checklistItem", { businessId: businessId, group: g[0], text: t, done: false, doneAt: null, dueAt: null, order: n++, custom: false })); }); });
      return { ok: true, count: n };
    },
    add: function (businessId, group, text, dueAt) {
      if (!US.business.get(businessId)) return { ok: false, error: "Choose a business first." };
      var t = String(text || "").trim();
      if (t.length < 3) return { ok: false, error: "Write the task (a few words)." };
      if (t.length > 160) return { ok: false, error: "Keep it under 160 characters." };
      if (dueAt && !dates.isValid(dueAt)) return { ok: false, error: "Choose a valid date." };
      var items = checklist.list(businessId);
      if (items.some(function (i) { return i.text.toLowerCase() === t.toLowerCase(); })) return { ok: false, error: "That task is already on the list." };
      var it = US.schema.make("checklistItem", { businessId: businessId, group: String(group || "My tasks").slice(0, 40), text: t, done: false, doneAt: null, dueAt: dueAt || null, order: items.length + 1000, custom: true });
      chkRepo().put(it); return { ok: true, item: it };
    },
    toggle: function (id) { var i = chkRepo().get(id); if (!i) return { ok: false }; i.done = !i.done; i.doneAt = i.done ? US.util.now() : null; chkRepo().put(i); return { ok: true, item: i }; },
    remove: function (id) { return chkRepo().remove(id); },
    progress: function (businessId) { var l = checklist.list(businessId), d = l.filter(function (i) { return i.done; }).length; return { done: d, total: l.length, pct: l.length ? Math.round(100 * d / l.length) : 0 }; }
  };

  // ================================================================ planner scenarios
  function scRepo() { return US.storage.repo("scenario"); }
  var scenarios = {
    list: function (businessId) { return scRepo().list(function (s) { return s.businessId === businessId; }).sort(function (a, b) { return String(a.createdAt) < String(b.createdAt) ? -1 : 1; }); },
    get: function (id) { return scRepo().get(id); },
    save: function (businessId, name, assumptions, id) {
      if (!US.business.get(businessId)) return { ok: false, error: "Choose a business first." };
      var nm = String(name || "").trim();
      if (nm.length < 2 || nm.length > 40) return { ok: false, error: "Name the scenario (2–40 characters)." };
      var n = US.planner.normalize(assumptions);
      if (!n.ok) return { ok: false, error: "Fix the numbers first.", errors: n.errors };
      var others = scenarios.list(businessId).filter(function (s) { return s.id !== id; });
      if (others.some(function (s) { return s.name.toLowerCase() === nm.toLowerCase(); })) return { ok: false, error: "You already have a scenario called “" + nm + "”." };
      var s = id ? scRepo().get(id) : null;
      if (!s) s = US.schema.make("scenario", { businessId: businessId });
      s.name = nm; s.assumptions = n.a; s.plannerVersion = US.planner.VERSION;
      scRepo().put(s); return { ok: true, scenario: s };
    },
    remove: function (id) { return scRepo().remove(id); }
  };

  US.manage = { dates: dates, reminders: reminders, visits: visits, competitors: competitors, checklist: checklist, scenarios: scenarios };
})(typeof window !== "undefined" ? window : globalThis);
