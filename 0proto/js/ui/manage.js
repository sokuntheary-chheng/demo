/* UrbanScope — business workspace tabs for running the search: Competitors, Visits, Reminders,
 * Checklist, Planner. Registered into US.ui.businesses; the data layer is US.manage / US.planner.
 * Everything typed here is Yours; everything computed (trends, break-even, payback) is Calculated and
 * recomputed from the inputs, never stored.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;
  var M = function () { return US.manage; };

  var KIND_LABEL = { visit: "Visit", competitor: "Competitor", contact: "Contact", financial: "Financial", checklist: "Checklist", other: "Other" };
  var sel = { candSite: null, visitSite: null, openComp: null };
  var plan = {};            // businessId -> { values, scenarioId }
  var preset = {};          // prefilled reminder form values

  function $(id) { return doc.getElementById(id); }
  function toast(m) { if (typeof root.showToast === "function") root.showToast(m); }
  function user() { return US.prov.badge(US.prov.tag(1, { cls: "user" })); }
  function calc() { return US.prov.badge(US.prov.tag(1, { cls: "calculated", mode: "estimated" })); }
  function open_() { return US.prov.badge(US.prov.tag(1, { cls: "open", mode: "bundled" })); }
  function money(n) { return n === null || n === undefined || !isFinite(n) ? "—" : (n < 0 ? "−$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US"); }
  // Unit prices keep their cents ($3.50), unlike planner totals which round to whole dollars.
  function pr(n) { return n === null || n === undefined || !isFinite(n) ? "" : "$" + (Math.round(n * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: Math.round(n * 100) % 100 === 0 ? 0 : 2 }); }
  function refresh() { US.ui.businesses.renderWorkspace(); renderDue(); if (typeof root.renderAll === "function") root.renderAll(); }
  function siteName(id) { var s = id ? US.sites.get(id) : null; return s ? s.name : null; }
  function field(id, label, input, hint) { return '<div class="field"><label for="' + id + '">' + label + (hint ? ' <span class="wz-opt">' + hint + "</span>" : "") + "</label>" + input + "</div>"; }
  function err(id) { return '<div class="wz-error" id="' + id + '" role="alert"></div>'; }
  function setErr(id, msg) { var e = $(id); if (e) e.textContent = msg || ""; }

  // ================================================================ REMINDERS
  function remRow(r) {
    var T = M().dates.today(), over = !r.done && r.dueAt < T, sn = siteName(r.siteId);
    return '<li class="mg-item' + (r.done ? " done" : "") + (over ? " overdue" : "") + '"><label class="mg-check"><input type="checkbox" data-m-toggle="' + esc(r.id) + '"' + (r.done ? " checked" : "") + ' aria-label="' + (r.done ? "Reopen" : "Mark done") + ": " + esc(r.text) + '"></label>' +
      '<div class="mg-main"><strong>' + esc(r.text) + '</strong><div class="ex-muted">' + esc(M().dates.label(r.dueAt)) + (over ? " · " + M().dates.diffDays(r.dueAt, T) + " day(s) overdue" : "") +
      ' · <span class="mg-kind">' + esc(KIND_LABEL[r.kind] || "Other") + "</span>" + (sn ? " · " + esc(sn) : "") + (r.repeat !== "none" ? " · repeats " + esc(r.repeat) : "") + "</div></div>" +
      (r.done ? "" : '<input type="date" class="field-input mg-date" data-m-resched="' + esc(r.id) + '" value="' + esc(r.dueAt) + '" aria-label="Change date">') +
      '<button type="button" class="wz-x" data-m-rm="reminder" data-id="' + esc(r.id) + '" aria-label="Delete reminder">×</button></li>';
  }
  function tabReminders(b) {
    var T = M().dates.today(), list = M().reminders.list(b.id), bk = M().reminders.buckets(list, T), sites = US.sites.list(b.id);
    var sec = function (title, arr, cls) { return arr.length ? '<h4 class="mg-h ' + (cls || "") + '">' + title + " (" + arr.length + ')</h4><ul class="mg-list">' + arr.map(remRow).join("") + "</ul>" : ""; };
    return '<div class="mg-grid"><section class="ws-card"><h3>New reminder ' + user() + "</h3>" +
      '<div class="mg-presets" role="group" aria-label="Quick reminders">' + M().reminders.PRESETS.map(function (p) { return '<button type="button" class="btn btn-sm" data-m-preset="' + p.id + '">' + esc(p.text) + " <small>" + p.whenLabel + "</small></button>"; }).join("") + "</div>" +
      '<form data-mform="reminder" novalidate class="mg-form">' +
      field("rmText", "What to do", '<input id="rmText" class="field-input" maxlength="160" value="' + esc(preset.text || "") + '" placeholder="e.g. Ask the landlord about the deposit">') +
      '<div class="wz-two">' + field("rmDate", "Due", '<input id="rmDate" type="date" class="field-input" value="' + esc(preset.dueAt || T) + '" min="' + T + '">') +
      field("rmKind", "Kind", '<select id="rmKind" class="field-select">' + M().reminders.KINDS.map(function (k) { return '<option value="' + k + '"' + ((preset.kind || "other") === k ? " selected" : "") + ">" + KIND_LABEL[k] + "</option>"; }).join("") + "</select>") + "</div>" +
      '<div class="wz-two">' + field("rmSite", "About a site", '<select id="rmSite" class="field-select"><option value="">None</option>' + sites.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + "</option>"; }).join("") + "</select>", "optional") +
      field("rmRepeat", "Repeat", '<select id="rmRepeat" class="field-select"><option value="none">Does not repeat</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select>') + "</div>" +
      '<button type="submit" class="btn btn-primary">Add reminder</button>' + err("rmErr") + "</form></section>" +
      '<section class="ws-card"><h3>Your follow-ups</h3>' + (list.length ? sec("Overdue", bk.overdue, "bad") + sec("Today", bk.today) + sec("Next 7 days", bk.week) + sec("Later", bk.later) + sec("Done", bk.done.slice(0, 5), "muted") :
        '<p class="ex-muted">Nothing scheduled. Use a quick reminder on the left, for example “Visit this location again” next Friday.</p>') + "</section></div>";
  }

  // ================================================================ VISITS
  function tabVisits(b) {
    var sites = US.sites.list(b.id), T = M().dates.today();
    if (!sites.length) return '<section class="ws-card"><h3>Site visits</h3><p class="ex-muted">Save a site from the map first, then log what you see when you visit.</p><button class="btn btn-primary btn-sm" data-nav="explore">Open the map</button></section>';
    var cur = sel.visitSite && US.sites.get(sel.visitSite) ? sel.visitSite : sites[0].id; sel.visitSite = cur;
    var sum = M().visits.summary(cur), list = M().visits.list(cur);
    var byT = Object.keys(sum.byTime).map(function (k) { return k + " " + sum.byTime[k]; }).join(" · ");
    return '<div class="mg-grid"><section class="ws-card"><h3>Log a visit ' + user() + "</h3>" +
      '<form data-mform="visit" novalidate class="mg-form">' +
      field("vSite", "Site", '<select id="vSite" class="field-select" data-m-vsite>' + sites.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === cur ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") + "</select>") +
      '<div class="wz-two">' + field("vDate", "Date", '<input id="vDate" type="date" class="field-input" value="' + T + '" max="' + T + '">') +
      field("vTime", "Time of day", '<select id="vTime" class="field-select"><option value="">Not noted</option>' + M().visits.TIMES.map(function (t) { return '<option value="' + t + '">' + t[0].toUpperCase() + t.slice(1) + "</option>"; }).join("") + "</select>") + "</div>" +
      '<div class="wz-two">' + field("vCount", "People who passed", '<input id="vCount" type="number" min="0" step="1" class="field-input" placeholder="your count">', "optional") +
      field("vMins", "…in how many minutes", '<input id="vMins" type="number" min="1" step="1" class="field-input" placeholder="e.g. 10">') + "</div>" +
      field("vRate", "Your impression", '<select id="vRate" class="field-select"><option value="">No rating</option>' + [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '">' + n + " of 5</option>"; }).join("") + "</select>") +
      field("vNotes", "Notes", '<textarea id="vNotes" rows="3" maxlength="1000" class="field-input" placeholder="Queue next door, noise, parking, landlord said…"></textarea>') +
      '<button type="submit" class="btn btn-primary">Save visit</button>' + err("vErr") + "</form></section>" +
      '<section class="ws-card"><h3>' + esc(siteName(cur)) + "</h3>" +
      '<div class="mg-stats"><div><b>' + sum.visits + '</b><span>visits</span></div><div><b>' + (sum.avgRating === null ? "—" : sum.avgRating) + '</b><span>avg impression</span></div><div><b>' + (sum.avgPer10 === null ? "—" : sum.avgPer10) + '</b><span>passers per 10 min</span></div></div>' +
      (byT ? '<p class="ex-muted">By time of day (per 10 min): ' + esc(byT) + " " + calc() + "</p>" : "") +
      '<button type="button" class="btn btn-sm" data-m-preset="revisit" data-m-site="' + esc(cur) + '">Remind me to visit again next Friday</button>' +
      (list.length ? '<ul class="mg-list">' + list.map(function (v) {
        return '<li class="mg-item"><div class="mg-main"><strong>' + esc(M().dates.label(v.visitedAt)) + "</strong>" + (v.timeOfDay ? " · " + esc(v.timeOfDay) : "") + '<div class="ex-muted">' +
          [v.passersBy !== null ? v.passersBy + " passers in " + v.countMinutes + " min" : "", v.rating !== null ? v.rating + "/5" : ""].filter(Boolean).join(" · ") + "</div>" + (v.notes ? "<div>" + esc(v.notes) + "</div>" : "") + '</div><button type="button" class="wz-x" data-m-rm="visit" data-id="' + esc(v.id) + '" aria-label="Delete visit">×</button></li>';
      }).join("") + "</ul>" : '<p class="ex-muted">No visits logged for this site yet. Count people passing for 10 minutes at different times of day. It is the best evidence you can collect yourself.</p>') + "</section></div>";
  }

  // ================================================================ COMPETITORS
  var candCache = [];
  function compCard(c) {
    var st = M().competitors.status(c), obs = M().competitors.observations(c.id), T = M().dates.today();
    var trend = st.trend ? '<span class="mg-chip ' + (st.trend.pct > 0 ? "up" : st.trend.pct < 0 ? "down" : "") + '">' + esc(st.trend.item) + " " + pr(st.trend.from) + " → " + pr(st.trend.to) + " (" + (st.trend.pct > 0 ? "+" : "") + st.trend.pct + "% in " + st.trend.days + " days)</span> " + calc() : "";
    return '<article class="mg-comp"><div class="mg-comp-head"><div><h4>' + esc(c.name) + '</h4><div class="ex-muted">' + (c.source === "open" ? open_() : user()) + " " + (c.source === "open" ? "from OpenStreetMap" : "added by you") + "</div></div>" +
      '<div class="mg-comp-actions">' + (st.recheckDue ? '<span class="mg-chip warn">' + (st.last ? "Recheck due (" + st.daysSince + " days)" : "Never checked") + '</span><button type="button" class="btn btn-sm" data-m-preset="recheck" data-m-comp="' + esc(c.id) + '">Remind me in a month</button>' : "") +
      '<button type="button" class="wz-x" data-m-rm="competitor" data-id="' + esc(c.id) + '" aria-label="Stop tracking ' + esc(c.name) + '">×</button></div></div>' +
      (st.last ? '<p class="ex-muted">Last seen ' + esc(M().dates.label(st.last.observedAt)) + (st.last.price !== null ? " · " + esc(st.last.item) + " " + pr(st.last.price) : "") + (st.last.busy ? " · " + esc(st.last.busy) : "") + "</p>" : "") + trend +
      '<details' + (sel.openComp === c.id ? " open" : "") + ' data-m-det="' + esc(c.id) + '"><summary>Add an observation' + (obs.length ? " · " + obs.length + " so far" : "") + "</summary>" +
      '<form data-mform="obs" data-id="' + esc(c.id) + '" novalidate class="mg-form"><div class="wz-two">' + field("oDate" + c.id, "Date seen", '<input id="oDate' + c.id + '" type="date" class="field-input" data-f="date" value="' + T + '" max="' + T + '">') +
      field("oBusy" + c.id, "How busy", '<select id="oBusy' + c.id + '" class="field-select" data-f="busy"><option value="">Not noted</option>' + M().competitors.BUSY.map(function (x) { return '<option value="' + x + '">' + x[0].toUpperCase() + x.slice(1) + "</option>"; }).join("") + "</select>") + "</div>" +
      '<div class="wz-two">' + field("oItem" + c.id, "Price for", '<input id="oItem' + c.id + '" class="field-input" data-f="item" maxlength="60" placeholder="e.g. latte">', "optional") + field("oPrice" + c.id, "Price ($)", '<input id="oPrice' + c.id + '" type="number" min="0" step="any" class="field-input" data-f="price">', "optional") + "</div>" +
      field("oNotes" + c.id, "Notes", '<input id="oNotes' + c.id + '" class="field-input" data-f="notes" maxlength="500" placeholder="New menu, promotion, queue length…">') +
      '<button type="submit" class="btn btn-sm btn-primary">Save observation</button><div class="wz-error" data-err></div></form>' +
      (obs.length ? '<table class="mg-obs"><thead><tr><th scope="col">Date</th><th scope="col">Item</th><th scope="col">Price</th><th scope="col">Busy</th><th scope="col">Notes</th><th></th></tr></thead><tbody>' + obs.slice(0, 8).map(function (o) {
        return "<tr><td>" + esc(o.observedAt) + "</td><td>" + esc(o.item || "") + "</td><td>" + (o.price === null ? "" : pr(o.price)) + "</td><td>" + esc(o.busy || "") + "</td><td>" + esc(o.notes) + '</td><td><button type="button" class="wz-x" data-m-rm="obs" data-id="' + esc(o.id) + '" aria-label="Delete observation">×</button></td></tr>';
      }).join("") + "</tbody></table>" : "") + "</details></article>";
  }
  function tabCompetitors(b) {
    var sites = US.sites.list(b.id), tracked = M().competitors.list(b.id);
    var cs = sel.candSite && US.sites.get(sel.candSite) ? sel.candSite : (sites[0] ? sites[0].id : null); sel.candSite = cs;
    candCache = [];
    var cand = "";
    if (cs) {
      var s = US.sites.get(cs); candCache = M().competitors.candidates(b.id, s.lat, s.lng, Math.min(1000, s.analysis.radius), 8);
      cand = candCache.length ? '<ul class="mg-list">' + candCache.map(function (c, i) {
        return '<li class="mg-item"><div class="mg-main"><strong>' + esc(c.name) + '</strong><div class="ex-muted">' + esc(c.subLabel) + " · " + c.d + ' m</div></div><button type="button" class="btn btn-sm" data-m-track="' + i + '">Track</button></li>';
      }).join("") + "</ul>" : '<p class="ex-muted">No more named competitors within 1 km. Add one by hand below.</p>';
    }
    return '<div class="mg-grid"><section class="ws-card"><h3>Who to watch ' + open_() + "</h3>" +
      (sites.length ? field("cSite", "Competitors near", '<select id="cSite" class="field-select" data-m-csite>' + sites.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === cs ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select>") + cand : '<p class="ex-muted">Save a site to see named competitors around it, or add one by hand.</p>') +
      '<h4 class="mg-h">Add by hand ' + user() + '</h4><form data-mform="comp" novalidate class="mg-form">' + field("cName", "Name", '<input id="cName" class="field-input" maxlength="80" placeholder="Competitor you know of">') + '<button type="submit" class="btn btn-sm">Add</button>' + err("cErr") + "</form>" +
      '<p class="ex-muted">Names come from OpenStreetMap, which can be incomplete. Prices and notes below are what you saw yourself.</p></section>' +
      '<section class="ws-card"><h3>Tracked competitors (' + tracked.length + ")</h3>" + (tracked.length ? tracked.map(compCard).join("") : '<p class="ex-muted">Nobody tracked yet. Track a few nearby competitors and note their prices and how busy they are. Checking monthly shows the trend.</p>') + "</section></div>";
  }

  // ================================================================ CHECKLIST
  function tabChecklist(b) {
    var items = M().checklist.list(b.id), T = M().dates.today();
    if (!items.length) return '<section class="ws-card"><h3>Opening checklist</h3><p>A generic starter list for opening a small business: plan, premises, paperwork, fit-out, people, launch. It tells you what to <strong>find out</strong>; it does not state legal requirements or fees. Rules depend on your type of business, so confirm with the relevant authority.</p><button type="button" class="btn btn-primary" data-m-seed>Add the starter checklist</button></section>';
    var pr = M().checklist.progress(b.id), groups = [], by = {};
    items.forEach(function (i) { if (!by[i.group]) { by[i.group] = []; groups.push(i.group); } by[i.group].push(i); });
    return '<section class="ws-card"><h3>Opening checklist</h3><div class="mg-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pr.pct + '"><span style="width:' + pr.pct + '%"></span></div><p class="ex-muted">' + pr.done + " of " + pr.total + " done (" + pr.pct + "%). Generic starter list: confirm legal and licensing rules for your own type of business.</p>" +
      groups.map(function (g) {
        var gi = by[g], gd = gi.filter(function (i) { return i.done; }).length;
        return '<h4 class="mg-h">' + esc(g) + " <small>" + gd + "/" + gi.length + '</small></h4><ul class="mg-list">' + gi.map(function (i) {
          var over = !i.done && i.dueAt && i.dueAt < T;
          return '<li class="mg-item' + (i.done ? " done" : "") + (over ? " overdue" : "") + '"><label class="mg-check"><input type="checkbox" data-m-chk="' + esc(i.id) + '"' + (i.done ? " checked" : "") + ' aria-label="' + esc(i.text) + '"></label><div class="mg-main"><span>' + esc(i.text) + "</span>" + (i.dueAt ? '<div class="ex-muted">' + (over ? "Overdue · " : "Due ") + esc(M().dates.label(i.dueAt)) + "</div>" : "") + '</div><button type="button" class="wz-x" data-m-rm="chk" data-id="' + esc(i.id) + '" aria-label="Remove task">×</button></li>';
        }).join("") + "</ul>";
      }).join("") +
      '<form data-mform="chk" novalidate class="mg-form mg-add"><h4 class="mg-h">Add your own task ' + user() + '</h4><div class="wz-two">' + field("kText", "Task", '<input id="kText" class="field-input" maxlength="160" placeholder="e.g. Book the signwriter">') +
      field("kGroup", "Group", '<select id="kGroup" class="field-select">' + groups.map(function (g) { return "<option>" + esc(g) + "</option>"; }).join("") + "<option>My tasks</option></select>") + "</div>" +
      field("kDue", "Due", '<input id="kDue" type="date" class="field-input" min="' + T + '">', "optional") + '<button type="submit" class="btn btn-sm btn-primary">Add task</button>' + err("kErr") + "</form></section>";
  }

  // ================================================================ PLANNER
  function planState(b) { return plan[b.id] || (plan[b.id] = { values: {}, scenarioId: null, siteId: null }); }
  function readPlan() { var v = {}; US.planner.FIELDS.forEach(function (f) { var e = $("pl_" + f[0]); if (e) v[f[0]] = e.value; }); return v; }
  function plInput(f, v) {
    var k = f[0], unit = f[2];
    return field("pl_" + k, esc(f[1]) + (f[3] ? "" : ' <span class="wz-opt">optional</span>'), '<div class="wz-money">' + (unit === "$" ? "<span>$</span>" : "") + '<input id="pl_' + k + '" data-pl type="number" min="0" step="any" class="field-input" value="' + esc(v === undefined || v === null ? "" : v) + '" placeholder="' + (f[4] !== null ? "default " + f[4] : "") + '">' + (unit && unit !== "$" ? "<span>" + esc(unit) + "</span>" : "") + "</div>") + '<div class="wz-error" data-plerr="' + k + '"></div>';
  }
  function cashChart(rows, payback) {
    var W = 470, H = 190, padL = 46, padB = 28, padT = 14, iw = W - padL - 12, ih = H - padB - padT;
    var vals = rows.map(function (r) { return r.cumulative; }), min = Math.min.apply(null, vals.concat(0)), max = Math.max.apply(null, vals.concat(0));
    if (max === min) max = min + 1;
    function X(m) { return padL + iw * (m - 1) / (rows.length - 1); }
    function Y(v) { return padT + ih * (1 - (v - min) / (max - min)); }
    var d = rows.map(function (r, i) { return (i ? "L" : "M") + X(r.month).toFixed(1) + " " + Y(r.cumulative).toFixed(1); }).join("");
    var svg = '<svg class="viz-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Cumulative cash over the first 24 months">';
    [min, 0, max].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (v) { svg += '<line x1="' + padL + '" x2="' + (W - 12) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="viz-grid"' + (v === 0 ? ' stroke="#64748B" stroke-dasharray="4 3"' : "") + '/><text x="' + (padL - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="viz-axis">' + money(v) + "</text>"; });
    svg += '<path d="' + d + '" fill="none" stroke="#2563EB" stroke-width="2"/>';
    [1, 6, 12, 18, 24].forEach(function (m) { svg += '<text x="' + X(m) + '" y="' + (H - 8) + '" text-anchor="middle" class="viz-axis">m' + m + "</text>"; });
    if (payback && payback <= rows.length) svg += '<circle cx="' + X(payback) + '" cy="' + Y(0) + '" r="5" fill="#0D9488" stroke="#fff" stroke-width="2"/><text x="' + (X(payback) + 8) + '" y="' + (Y(0) - 8) + '" class="viz-lbl">pays back month ' + payback + "</text>";
    return svg + "</svg>";
  }
  function planResult(b, values) {
    var r = US.planner.calc(values), st = planState(b), site = st.siteId ? US.sites.get(st.siteId) : null;
    if (!r.ok) return '<p class="ex-muted">Fill in the highlighted numbers to see the result. Nothing is pre-filled: UrbanScope has no verified rent, wage or price data.</p>';
    var residents = site ? US.open.populationWithin(site.lat, site.lng, site.analysis.radius) : null, share = US.planner.catchmentShare(r, residents);
    function tile(l, v, n) { return '<div class="viz-tile"><div class="viz-tile-l">' + l + '</div><div class="viz-tile-v' + (String(v).length > 9 ? " sm" : "") + '">' + v + '</div><div class="viz-tile-n">' + n + "</div></div>"; }
    var sens = [["rent", "Rent"], ["avgTicket", "Spend per customer"], ["customersPerDay", "Customers per day"]].map(function (x) {
      var rows = US.planner.sensitivity(values, x[0], [-0.2, -0.1, 0, 0.1, 0.2]);
      return "<tr><th scope=\"row\">" + x[1] + "</th>" + rows.map(function (q) { return "<td>" + (q.breakEvenDay === null ? "—" : q.breakEvenDay.toFixed(1)) + "<small>" + money(q.steadyProfit) + "</small></td>"; }).join("") + "</tr>";
    }).join("");
    return '<div class="viz-tiles mg-tiles">' + tile("Break-even", r.breakEvenCustomersDay === null ? "—" : r.breakEvenCustomersDay.toFixed(1) + " /day", r.breakEvenCustomersMonth === null ? "no break-even" : Math.round(r.breakEvenCustomersMonth).toLocaleString("en-US") + " customers a month") +
      tile("Steady-state profit", money(r.steadyProfit), "per month at " + r.a.customersPerDay + " customers a day") +
      tile("Pays back in", r.paybackMonths === null ? "not in 10 yrs" : r.paybackMonths + " months", "upfront " + money(r.upfront)) +
      tile("Cash you need", money(r.cashNeeded), "upfront plus the early losses") + "</div>" +
      (r.marginOfSafety !== null ? '<p class="ex-muted">Your target is ' + Math.round(r.marginOfSafety * 100) + "% " + (r.marginOfSafety >= 0 ? "above" : "below") + " break-even volume. Fixed costs " + money(r.fixedMonthly) + " a month; each customer leaves " + money(r.contributionPerCustomer) + ".</p>" : "") +
      (share !== null ? '<p class="mg-ctx">' + open_() + " Break-even needs about <strong>" + (share * 100 < 1 ? "<1" : (share * 100).toFixed(1)) + "%</strong> of the ≈" + Math.round(residents).toLocaleString("en-US") + " residents within " + site.analysis.radius + " m of <em>" + esc(site.name) + "</em> to buy once a month. Residents are not the only customers: workers and passers-by count too.</p>" : "") +
      r.notes.map(function (n) { return '<div class="ex-banner warn">' + esc(n) + "</div>"; }).join("") +
      '<h4 class="mg-h">Cumulative cash, first 24 months ' + calc() + "</h4>" + cashChart(r.rows, r.paybackMonths) +
      '<h4 class="mg-h">What if…? Break-even customers/day and monthly profit ' + calc() + '</h4><div class="viz-scroll"><table class="mg-obs mg-sens"><thead><tr><th scope="col">Change</th><th scope="col">−20%</th><th scope="col">−10%</th><th scope="col">Now</th><th scope="col">+10%</th><th scope="col">+20%</th></tr></thead><tbody>' + sens + "</tbody></table></div>";
  }
  function tabPlanner(b) {
    var st = planState(b), sites = US.sites.list(b.id), scs = M().scenarios.list(b.id);
    var groups = [["Premises & lease", ["rent", "depositMonths", "leaseMonths"]], ["One-off costs", ["fitOut", "equipment", "otherUpfront"]], ["Monthly costs", ["staffMonthly", "utilitiesMonthly", "otherMonthly"]], ["Sales", ["avgTicket", "marginPct", "customersPerDay", "daysPerMonth"]], ["Ramp-up", ["rampMonths", "rampStartPct"]]];
    var byKey = {}; US.planner.FIELDS.forEach(function (f) { byKey[f[0]] = f; });
    var compareRows = scs.map(function (s) { return { s: s, r: US.planner.calc(s.assumptions) }; });
    return '<div class="mg-grid pl"><section class="ws-card"><h3>Assumptions ' + user() + '</h3><p class="ex-muted">Enter your own quotes and estimates. Nothing is pre-filled with a market figure.</p>' +
      (sites.length ? field("plSite", "Use a saved site's price", '<select id="plSite" class="field-select" data-m-plsite><option value="">Choose…</option>' + sites.map(function (s) { return '<option value="' + esc(s.id) + '"' + (st.siteId === s.id ? " selected" : "") + ">" + esc(s.name) + (s.rent !== null && s.rent !== undefined ? " · " + money(s.rent) : "") + "</option>"; }).join("") + "</select>", "fills rent, adds catchment context") : "") +
      '<form id="plForm" novalidate>' + groups.map(function (g) { return "<h4 class=\"mg-h\">" + g[0] + '</h4><div class="wz-two">' + g[1].map(function (k) { return plInput(byKey[k], st.values[k]); }).join("") + "</div>"; }).join("") + "</form>" +
      '<h4 class="mg-h">Scenarios</h4><div class="mg-presets"><input id="plName" class="field-input" maxlength="40" placeholder="Name, e.g. Rent +20%" value="' + esc((scs.filter(function (s) { return s.id === st.scenarioId; })[0] || {}).name || "") + '" aria-label="Scenario name"><button type="button" class="btn btn-sm btn-primary" data-m-plsave>Save scenario</button></div>' + err("plErr") +
      (scs.length ? '<ul class="mg-list">' + scs.map(function (s) { return '<li class="mg-item"><div class="mg-main"><strong>' + esc(s.name) + '</strong></div><button type="button" class="btn btn-sm" data-m-plload="' + esc(s.id) + '">Load</button><button type="button" class="wz-x" data-m-rm="scenario" data-id="' + esc(s.id) + '" aria-label="Delete scenario">×</button></li>'; }).join("") + "</ul>" : "") + "</section>" +
      '<section class="ws-card"><h3>Result ' + calc() + '</h3><div id="plResult">' + planResult(b, st.values) + "</div>" +
      (compareRows.length >= 2 ? '<h4 class="mg-h">Scenarios side by side ' + calc() + '</h4><div class="viz-scroll"><table class="mg-obs"><thead><tr><th scope="col">Scenario</th><th scope="col">Break-even /day</th><th scope="col">Profit /month</th><th scope="col">Pays back</th><th scope="col">Cash needed</th></tr></thead><tbody>' + compareRows.map(function (x) {
        return '<tr><th scope="row">' + esc(x.s.name) + "</th>" + (x.r.ok ? "<td>" + (x.r.breakEvenCustomersDay === null ? "—" : x.r.breakEvenCustomersDay.toFixed(1)) + "</td><td>" + money(x.r.steadyProfit) + "</td><td>" + (x.r.paybackMonths === null ? "never (10 yrs)" : x.r.paybackMonths + " mo") + "</td><td>" + money(x.r.cashNeeded) + "</td>" : '<td colspan="4">Incomplete</td>') + "</tr>";
      }).join("") + "</tbody></table></div>" : "") +
      '<p class="ex-muted">A planning aid, not a forecast. Calculated from the numbers on the left (' + esc(US.planner.VERSION) + ").</p></section></div>";
  }

  // ================================================================ dashboard: due soon + nav badge
  function renderDue() {
    var n = M().reminders.dueCount(), badge = $("navDueCount");
    if (badge) { badge.textContent = n; badge.hidden = n === 0; }
    var host = $("dashDue"); if (!host) return;
    var T = M().dates.today(), open = M().reminders.list().filter(function (r) { return !r.done; }).slice(0, 4);
    if (!open.length) { host.innerHTML = '<p class="ex-muted">Nothing scheduled. Add follow-ups from a business workspace, for example “Visit this location again” next Friday.</p>'; return; }
    host.innerHTML = '<ul class="mg-list">' + open.map(function (r) {
      var over = r.dueAt < T, b = r.businessId ? US.business.get(r.businessId) : null;
      return '<li class="mg-item' + (over ? " overdue" : "") + '"><label class="mg-check"><input type="checkbox" data-m-toggle="' + esc(r.id) + '" aria-label="Mark done: ' + esc(r.text) + '"></label><div class="mg-main"><strong>' + esc(r.text) + '</strong><div class="ex-muted">' + esc(M().dates.label(r.dueAt)) + (over ? " · overdue" : r.dueAt === T ? " · today" : "") + (b ? " · " + esc(b.name) : "") + "</div></div></li>";
    }).join("") + "</ul>";
  }

  // ================================================================ events
  function onSubmit(e) {
    var f = e.target.closest ? e.target.closest("form[data-mform]") : null; if (!f) return;
    e.preventDefault();
    var b = US.business.get(US.business.getActiveId()); if (!b) return;
    var kind = f.dataset.mform, r;
    if (kind === "reminder") {
      r = M().reminders.create({ text: $("rmText").value, dueAt: $("rmDate").value, kind: $("rmKind").value, siteId: $("rmSite").value || null, repeat: $("rmRepeat").value, businessId: b.id });
      if (!r.ok) { setErr("rmErr", r.error); return; } preset = {}; toast("Reminder added");
    } else if (kind === "visit") {
      r = M().visits.create({ siteId: $("vSite").value, visitedAt: $("vDate").value, timeOfDay: $("vTime").value, passersBy: $("vCount").value, countMinutes: $("vMins").value, rating: $("vRate").value, notes: $("vNotes").value });
      if (!r.ok) { setErr("vErr", r.error); return; } toast("Visit saved");
      var s = US.sites.get($("vSite").value); if (s && s.status === "new") US.sites.update(s.id, { status: "visiting" });
    } else if (kind === "comp") {
      var gate = US.plans.can("competitor.track"); if (!gate.ok) { US.ui.plans.showUpgrade(gate); return; }
      r = M().competitors.track({ businessId: b.id, name: $("cName").value });
      if (!r.ok) { setErr("cErr", r.error); return; } sel.openComp = r.competitor.id; toast("Now tracking " + r.competitor.name);
    } else if (kind === "obs") {
      var id = f.dataset.id, g = function (k) { var el = f.querySelector('[data-f="' + k + '"]'); return el ? el.value : ""; };
      r = M().competitors.observe(id, { observedAt: g("date"), busy: g("busy"), item: g("item"), price: g("price"), notes: g("notes") });
      if (!r.ok) { f.querySelector("[data-err]").textContent = r.error; return; } sel.openComp = id; toast("Observation saved");
    } else if (kind === "chk") {
      r = M().checklist.add(b.id, $("kGroup").value, $("kText").value, $("kDue").value);
      if (!r.ok) { setErr("kErr", r.error); return; } toast("Task added");
    } else return;
    refresh();
  }

  function onClick(e) {
    var t, b = US.business.get(US.business.getActiveId());
    if (!b) return;
    if ((t = e.target.closest("[data-m-preset]"))) {
      var p = M().reminders.PRESETS.filter(function (x) { return x.id === t.dataset.mPreset; })[0], T = M().dates.today();
      var siteId = t.dataset.mSite || null, comp = t.dataset.mComp ? M().competitors.get(t.dataset.mComp) : null;
      if (siteId || comp) {   // the context is known, so schedule it straight away
        var txt = comp ? "Recheck prices at " + comp.name : p.text + ": " + siteName(siteId);
        var r = M().reminders.create({ text: txt, dueAt: p.when(T), kind: p.kind, siteId: siteId, businessId: b.id });
        toast(r.ok ? "Reminder set for " + M().dates.label(r.reminder.dueAt) : r.error); if (r.ok) refresh(); return;
      }
      preset = { text: p.text, dueAt: p.when(T), kind: p.kind };
      US.ui.businesses.openWorkspace(b.id, "reminders"); return;
    }
    if ((t = e.target.closest("[data-m-track]"))) { var tg = US.plans.can("competitor.track"); if (!tg.ok) { US.ui.plans.showUpgrade(tg); return; } var c = candCache[Number(t.dataset.mTrack)]; if (!c) return; var tr = M().competitors.track({ businessId: b.id, name: c.name, lat: c.lat, lng: c.lng, placeRef: c.placeRef, sub: c.sub }); if (!tr.ok) { toast(tr.error); return; } sel.openComp = tr.competitor.id; toast("Now tracking " + c.name); refresh(); return; }
    if ((t = e.target.closest("[data-m-rm]"))) {
      var map = { reminder: M().reminders.remove, visit: M().visits.remove, obs: M().competitors.removeObservation, chk: M().checklist.remove, scenario: M().scenarios.remove, competitor: M().competitors.untrack };
      var fn = map[t.dataset.mRm]; if (!fn) return;
      var ok = function () { fn(t.dataset.id); refresh(); };
      if (t.dataset.mRm === "competitor" && typeof root.openPhase1Confirm === "function") root.openPhase1Confirm("Stop tracking?", "Its observations are deleted with it.", ok); else ok();
      return;
    }
    if (e.target.closest("[data-m-seed]")) { var sd = M().checklist.seed(b.id); toast(sd.ok ? "Added " + sd.count + " starter tasks" : sd.error); refresh(); return; }
    if ((t = e.target.closest("[data-m-plsave]"))) {
      var st = planState(b), nm = $("plName").value, cur = st.scenarioId ? M().scenarios.get(st.scenarioId) : null;
      // same name as the loaded scenario = update it; a new name = a new scenario
      var updId = cur && cur.name.toLowerCase() === String(nm).trim().toLowerCase() ? cur.id : null;
      if (!updId) { var sg = US.plans.can("scenario.save"); if (!sg.ok) { US.ui.plans.showUpgrade(sg); return; } }
      var res = M().scenarios.save(b.id, nm, readPlan(), updId);
      if (!res.ok) { setErr("plErr", res.error); showPlanErrors(res.errors); return; }
      st.scenarioId = res.scenario.id; st.values = res.scenario.assumptions; toast("Scenario saved"); refresh(); return;
    }
    if ((t = e.target.closest("[data-m-plload]"))) { var sc = M().scenarios.get(t.dataset.mPlload); if (!sc) return; var s2 = planState(b); s2.values = Object.assign({}, sc.assumptions); s2.scenarioId = sc.id; refresh(); return; }
  }
  function showPlanErrors(errs) { document.querySelectorAll("[data-plerr]").forEach(function (el) { el.textContent = errs && errs[el.dataset.plerr] ? errs[el.dataset.plerr] : ""; }); }

  function onChange(e) {
    var t = e.target, b = US.business.get(US.business.getActiveId()); if (!b || !t.matches) return;
    if (t.matches("[data-m-toggle]")) { var r = M().reminders.get(t.dataset.mToggle); if (!r) return; var res = r.done ? M().reminders.reopen(r.id) : M().reminders.complete(r.id); if (res.next) toast("Done. Next one set for " + M().dates.label(res.next.dueAt)); refresh(); }
    else if (t.matches("[data-m-resched]")) { var rr = M().reminders.reschedule(t.dataset.mResched, t.value); toast(rr.ok ? "Moved to " + M().dates.label(t.value) : rr.error); refresh(); }
    else if (t.matches("[data-m-chk]")) { M().checklist.toggle(t.dataset.mChk); refresh(); }
    else if (t.matches("[data-m-vsite]")) { sel.visitSite = t.value; US.ui.businesses.renderWorkspace(); }
    else if (t.matches("[data-m-csite]")) { sel.candSite = t.value; US.ui.businesses.renderWorkspace(); }
    else if (t.matches("[data-m-plsite]")) {
      var st = planState(b); st.siteId = t.value || null; var s = st.siteId ? US.sites.get(st.siteId) : null;
      st.values = Object.assign(readPlan(), s && s.rent !== null && s.rent !== undefined ? { rent: s.rent } : {}); US.ui.businesses.renderWorkspace();
    }
  }
  function onInput(e) {
    if (!e.target.matches || !e.target.matches("[data-pl]")) return;
    var b = US.business.get(US.business.getActiveId()); if (!b) return;
    var st = planState(b); st.values = readPlan();
    var r = US.planner.calc(st.values); showPlanErrors(r.ok ? {} : r.errors && Object.keys(r.errors).filter(function (k) { return st.values[k] !== "" && st.values[k] !== undefined; }).reduce(function (o, k) { o[k] = r.errors[k]; return o; }, {}));
    $("plResult").innerHTML = planResult(b, st.values);
  }
  function onToggle(e) { var d = e.target; if (d && d.matches && d.matches("details[data-m-det]") && d.open) sel.openComp = d.dataset.mDet; }

  function init() {
    doc.addEventListener("submit", onSubmit); doc.addEventListener("click", onClick); doc.addEventListener("change", onChange); doc.addEventListener("input", onInput);
    doc.addEventListener("toggle", onToggle, true);
    US.ui.businesses.registerTab({ id: "competitors", label: "Competitors", order: 10, render: tabCompetitors });
    US.ui.businesses.registerTab({ id: "visits", label: "Site visits", order: 20, render: tabVisits });
    US.ui.businesses.registerTab({ id: "reminders", label: "Reminders", order: 30, render: tabReminders });
    US.ui.businesses.registerTab({ id: "checklist", label: "Checklist", order: 40, render: tabChecklist });
    US.ui.businesses.registerTab({ id: "planner", label: "Planner", order: 50, render: tabPlanner });
    renderDue();
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();

  US.ui = US.ui || {};
  US.ui.manage = { renderDue: renderDue };
})(typeof window !== "undefined" ? window : globalThis);
