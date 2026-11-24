/* UrbanScope — business wizard (create or edit a business).
 *
 *  1 About       name + planning a new business / analysing an existing one
 *  2 Type        pick from the registry or create your own type
 *  3 Budget      rent / buy / exploring, and cap / range / exact / flexible / none
 *  4 Priorities  traffic, competition, parking, and hard "must" / soft "prefer" requirements
 *  5 Review      plain-language summary, then save
 *
 * Everything typed here is USER-class data. Nothing is scored here.
 */
(function (root) {
  "use strict";
  var US = root.US, doc = root.document, esc = US.util.esc;
  if (!doc) return;

  var STEPS = ["About", "Type", "Budget & space", "Priorities", "Review"];
  var step = 0, draft = null, editingId = null, errors = {}, onDone = null, customOpen = false;

  function el(id) { return doc.getElementById(id); }
  function card() { return el("wizardCard"); }

  function blank() {
    return {
      name: "", mode: "planned", typeId: null,
      budget: { intent: "rent", mode: "cap", min: null, max: null, flexPct: 10 },
      areaSqm: { min: null, max: null }, traffic: 3, competition: 3, parking: "moderate", criteria: [], notes: ""
    };
  }

  // ---------------------------------------------------------------- public
  function open(opts) {
    opts = opts || {};
    editingId = opts.businessId || null;
    onDone = opts.onDone || null;
    var cur = editingId ? US.business.get(editingId) : null;
    draft = cur ? JSON.parse(JSON.stringify(cur)) : blank();
    if (!cur && opts.prefill) Object.keys(opts.prefill).forEach(function (k) { draft[k] = opts.prefill[k]; });
    if (cur && !draft.budget.flexPct) draft.budget.flexPct = 10;
    step = opts.step || 0; errors = {}; customOpen = false;
    render();
    var welcome = doc.getElementById("welcomeScreen"); if (welcome) welcome.classList.add("hidden");   // the wizard replaces the welcome screen
    el("onboardingModal").classList.remove("hidden");
    focusFirst();
  }
  function close() { var m = el("onboardingModal"); if (m) m.classList.add("hidden"); }

  function focusFirst() {
    root.setTimeout(function () {
      var c = card(); if (!c) return;
      var f = c.querySelector("[data-autofocus]") || c.querySelector("input:not([type=hidden]), select, button.choice");
      if (f) f.focus();
    }, 30);
  }

  // ---------------------------------------------------------------- rendering helpers
  function err(field) {
    return errors[field] ? '<div class="wz-error" role="alert">' + esc(errors[field]) + "</div>" : "";
  }
  function seg(name, value, options) {
    return '<div class="wz-seg" role="radiogroup" aria-label="' + esc(name) + '">' + options.map(function (o) {
      var on = o.value === value;
      return '<button type="button" role="radio" aria-checked="' + on + '" class="wz-seg-btn' + (on ? " on" : "") +
        '" data-seg="' + esc(name) + '" data-val="' + esc(o.value) + '">' + esc(o.label) +
        (o.sub ? '<span class="wz-seg-sub">' + esc(o.sub) + "</span>" : "") + "</button>";
    }).join("") + "</div>";
  }
  function numVal(v) { return v === null || v === undefined ? "" : v; }
  function nf(id, label, val, extra) {
    return '<div class="field"><label for="' + id + '">' + esc(label) + '</label><div class="wz-money">' +
      (extra && extra.prefix ? "<span>" + esc(extra.prefix) + "</span>" : "") +
      '<input type="number" inputmode="decimal" min="0" step="any" id="' + id + '" class="field-input" value="' + esc(numVal(val)) + '"' +
      (extra && extra.autofocus ? " data-autofocus" : "") + "></div></div>";
  }

  function header() {
    var title = editingId ? "Edit business" : "New business";
    return '<div class="modal-header"><div class="eyebrow">' + title + ' · Step ' + (step + 1) + " of " + STEPS.length + "</div>" +
      '<h2 id="wzTitle">' + esc(["Tell us about your business", "What kind of business is it?", "Budget and space", "What matters most?", "Review and save"][step]) + "</h2>" +
      '<p>' + esc(["Planning a new one, or already operating?", "Pick a built-in type, or create your own — you are not limited to the list.",
        "Enter a cap, a range or an exact figure — or skip it while you explore.", "Mark what is non-negotiable and what is just nice to have.",
        "Check everything. You can change any of it later."][step]) + "</p></div>";
  }
  function tabs() {
    return '<ol class="wz-steps" aria-label="Progress">' + STEPS.map(function (s, i) {
      var cls = i === step ? "now" : i < step ? "done" : "";
      return '<li class="' + cls + '"' + (i === step ? ' aria-current="step"' : "") + '><button type="button" class="wz-step-btn" data-goto="' + i + '"' +
        (i > step ? " disabled" : "") + '><span class="wz-n">' + (i < step ? "✓" : i + 1) + "</span><span class=\"wz-l\">" + esc(s) + "</span></button></li>";
    }).join("") + "</ol>";
  }

  // ---- step 1
  function stepAbout() {
    return '<div class="field"><label for="wzName">Business name</label>' +
      '<input type="text" id="wzName" class="field-input" maxlength="60" data-autofocus placeholder="e.g. Green Lantern Café" value="' + esc(draft.name) + '" autocomplete="off">' +
      err("name") + "</div>" +
      '<div class="field" style="margin-top:16px"><label>Where are you in the journey?</label>' +
      seg("mode", draft.mode, [
        { value: "planned", label: "Planning a new business", sub: "Find the best place to open" },
        { value: "existing", label: "I already operate", sub: "Understand my area and rivals" }
      ]) + err("mode") + "</div>" +
      '<div class="wz-note">Not sure what business to start yet? Close this and use <strong>Ideas &amp; Gaps</strong> from the sidebar — you can come back any time.</div>';
  }

  // ---- step 2
  function typeGroups(query) {
    var q = String(query || "").trim().toLowerCase();
    var cats = US.open.taxonomy() ? US.open.taxonomy().cats : [];
    var label = {}; cats.forEach(function (c) { label[c.id] = c.label; });
    var types = US.types.all().filter(function (t) { return !q || t.label.toLowerCase().indexOf(q) >= 0 || (label[t.parentCat] || "").toLowerCase().indexOf(q) >= 0; });
    var groups = {}, order = [];
    types.forEach(function (t) { var k = t.builtin ? t.parentCat : "_custom"; if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(t); });
    order.sort(function (a, b) { return a === "_custom" ? -1 : b === "_custom" ? 1 : 0; });
    return order.map(function (k) {
      return '<div class="wz-group"><div class="wz-group-h">' + esc(k === "_custom" ? "Your own types" : (label[k] || k)) + "</div><div class=\"choice-row\">" +
        groups[k].map(function (t) {
          return '<button type="button" class="choice' + (draft.typeId === t.id ? " active" : "") + '" data-type="' + esc(t.id) + '" aria-pressed="' + (draft.typeId === t.id) + '">' + esc(t.label) + "</button>";
        }).join("") + "</div></div>";
    }).join("") || '<div class="wz-empty">No type matches “' + esc(query) + '”. Create your own below.</div>';
  }
  function customForm() {
    var tax = US.open.taxonomy();
    if (!tax) return '<div class="wz-note">Open data has not loaded, so custom types cannot be built yet. Reload and try again.</div>';
    var cats = tax.cats.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.label) + "</option>"; }).join("");
    function checks(name) {
      return '<div class="wz-checks" data-checks="' + name + '">' + tax.subs.map(function (s) {
        return '<label class="wz-check"><input type="checkbox" value="' + esc(s.id) + '"><span>' + esc(s.label) + "</span></label>";
      }).join("") + "</div>";
    }
    return '<div class="wz-custom" id="wzCustom"><div class="field"><label for="wzCtLabel">Name of your business type</label>' +
      '<input type="text" id="wzCtLabel" class="field-input" maxlength="60" placeholder="e.g. Pet grooming, Board-game café"></div>' +
      '<div class="field"><label for="wzCtCat">Closest category</label><select id="wzCtCat" class="field-select">' + cats + "</select></div>" +
      '<div class="field"><label>Which existing places would be your competitors? <span class="wz-req">pick at least one</span></label>' + checks("comp") + "</div>" +
      '<div class="field"><label>Which places bring you customers? <span class="wz-opt">optional</span></label>' + checks("drv") + "</div>" +
      '<div id="wzCtErr"></div>' +
      '<div class="wz-custom-actions"><button type="button" class="btn btn-sm" id="wzCtCancel">Cancel</button><button type="button" class="btn btn-primary btn-sm" id="wzCtSave">Save type</button></div>' +
      '<div class="wz-note">Custom types use a <strong>generic model</strong>: competitors and customer magnets are exactly what you pick here, not tuned research.</div></div>';
  }
  function stepType() {
    var t = draft.typeId ? US.types.get(draft.typeId) : null;
    return '<div class="field"><label for="wzTypeSearch">Search types</label>' +
      '<input type="search" id="wzTypeSearch" class="field-input" placeholder="Search e.g. café, salon, clinic" data-autofocus></div>' +
      '<div id="wzTypeList">' + typeGroups("") + "</div>" + err("typeId") +
      (t ? '<div class="wz-note ok" id="wzTypeNote"><strong>' + esc(t.label) + ":</strong> " + esc(US.types.modelNote(t)) + "</div>" : '<div id="wzTypeNote"></div>') +
      (customOpen ? customForm() : '<button type="button" class="btn btn-soft btn-sm" id="wzCtOpen" style="margin-top:12px">+ Create my own type</button>');
  }

  // ---- step 3
  function stepBudget() {
    var b = draft.budget, a = draft.areaSqm;
    var buy = b.intent === "buy";
    var modes = b.intent === "explore" ? "" : seg("bmode", b.mode, [
      { value: "cap", label: "Up to (cap)", sub: "Most you will pay" },
      { value: "range", label: "Range", sub: "From – to" },
      { value: "exact", label: "Exact", sub: "A specific figure" },
      { value: "flex", label: "Flexible", sub: "Cap, can stretch" },
      { value: "none", label: "No limit", sub: "Decide later" }
    ]);
    var inputs = "";
    if (b.intent !== "explore") {
      if (b.mode === "range") inputs = '<div class="wz-two">' + nf("wzBMin", "Minimum", b.min, { prefix: "$", autofocus: true }) + nf("wzBMax", "Maximum", b.max, { prefix: "$" }) + "</div>";
      else if (b.mode === "cap") inputs = nf("wzBMax", buy ? "Maximum price" : "Maximum per month", b.max, { prefix: "$", autofocus: true });
      else if (b.mode === "exact") inputs = nf("wzBMax", buy ? "Target price" : "Target per month", b.max, { prefix: "$", autofocus: true });
      else if (b.mode === "flex") inputs = '<div class="wz-two">' + nf("wzBMax", "Preferred cap", b.max, { prefix: "$", autofocus: true }) + nf("wzBFlex", "Can stretch by (%)", b.flexPct) + "</div>";
    }
    return '<div class="field"><label>What are you looking to do?</label>' + seg("bintent", b.intent, [
      { value: "rent", label: "Rent", sub: "Monthly lease" }, { value: "buy", label: "Buy", sub: "One-off price" }, { value: "explore", label: "Just exploring", sub: "No budget yet" }
    ]) + "</div>" +
      (modes ? '<div class="field" style="margin-top:14px"><label>How do you want to set it?</label>' + modes + "</div>" : "") +
      (inputs ? '<div style="margin-top:12px">' + inputs + err("budget") + "</div>" : "") +
      '<div class="wz-preview" id="wzBudgetPreview" aria-live="polite"></div>' +
      '<div class="field" style="margin-top:16px"><label>Floor area you need <span class="wz-opt">optional</span></label><div class="wz-two">' +
      nf("wzAMin", "At least (m²)", a.min) + nf("wzAMax", "At most (m²)", a.max) + "</div>" + err("area") + "</div>" +
      '<div class="wz-note">UrbanScope has <strong>no verified rent data</strong>. Rents come from you (and, later, listings other users post), so a budget is a filter you control — not a score.</div>';
  }

  // ---- step 4
  var KIND_LABEL = {
    khan_include: "Must be in…", khan_exclude: "Avoid…", near_poi: "Close to a kind of place", away_from: "Away from a kind of place"
  };
  function critText(c) {
    var p = c.params || {};
    function sub(id) { var t = US.open.taxonomy(); var s = t && t.subs.filter(function (x) { return x.id === id; })[0]; return s ? s.label.toLowerCase() : id; }
    function kn(ids) {
      var ks = US.open.khans() || []; return (ids || []).map(function (id) { var k = ks.filter(function (x) { return x.id === id; })[0]; return k ? k.name : id; }).join(", ");
    }
    if (c.kind === "khan_include") return "In " + kn(p.khans);
    if (c.kind === "khan_exclude") return "Not in " + kn(p.khans);
    if (c.kind === "near_poi") return "Within " + p.maxM + " m of " + sub(p.sub);
    if (c.kind === "away_from") return "At least " + p.minM + " m from " + sub(p.sub);
    return c.kind;
  }
  function stepPriorities() {
    var tax = US.open.taxonomy(), khans = US.open.khans() || [];
    var rows = draft.criteria.map(function (c, i) {
      return '<li class="wz-crit"><span class="wz-pill ' + c.strength + '">' + (c.strength === "must" ? "Must" : "Prefer") + "</span><span>" + esc(critText(c)) +
        '</span><button type="button" class="wz-x" data-rmcrit="' + i + '" aria-label="Remove requirement">×</button></li>';
    }).join("");
    var subOpts = tax ? tax.subs.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.label) + "</option>"; }).join("") : "";
    var khanOpts = khans.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.name) + "</option>"; }).join("");
    return '<div class="wz-two"><div class="field"><label for="wzTraffic">Walk-in foot traffic matters: <strong id="wzTrafficV">' + draft.traffic + "/5</strong></label>" +
      '<input type="range" id="wzTraffic" min="1" max="5" step="1" value="' + draft.traffic + '"><span class="field-hint">1 = not important · 5 = essential</span></div>' +
      '<div class="field"><label for="wzComp">Competition style: <strong id="wzCompV">' + draft.competition + "/5</strong></label>" +
      '<input type="range" id="wzComp" min="1" max="5" step="1" value="' + draft.competition + '"><span class="field-hint">1 = proven busy clusters · 5 = underserved pockets</span></div></div>' +
      '<div class="field" style="margin-top:14px"><label for="wzParking">Parking</label><select id="wzParking" class="field-select">' +
      [["limited", "Limited — motorbike only"], ["moderate", "Moderate — some street / car parking"], ["extensive", "Extensive — dedicated customer parking"]].map(function (o) {
        return '<option value="' + o[0] + '"' + (draft.parking === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      }).join("") + "</select></div>" +
      '<div class="field" style="margin-top:18px"><label>Requirements <span class="wz-opt">optional</span></label>' +
      '<span class="field-hint"><strong>Must</strong> removes places that fail it. <strong>Prefer</strong> only ranks them lower.</span>' +
      (rows ? '<ul class="wz-crits">' + rows + "</ul>" : "") +
      '<div class="wz-addcrit"><select id="wzCKind" class="field-select" aria-label="Requirement type">' +
      Object.keys(KIND_LABEL).map(function (k) { return '<option value="' + k + '">' + KIND_LABEL[k] + "</option>"; }).join("") + "</select>" +
      '<select id="wzCKhan" class="field-select" aria-label="Khan">' + khanOpts + "</select>" +
      '<select id="wzCSub" class="field-select hidden" aria-label="Kind of place">' + subOpts + "</select>" +
      '<input type="number" id="wzCDist" class="field-input hidden" min="0" step="50" value="500" aria-label="Distance in metres" style="max-width:96px">' +
      '<select id="wzCStrength" class="field-select" aria-label="Strength"><option value="must">Must</option><option value="prefer" selected>Prefer</option></select>' +
      '<button type="button" class="btn btn-soft btn-sm" id="wzCAdd">Add</button></div>' + err("criteria") + "</div>";
  }

  // ---- step 5
  function row(k, v) { return "<dt>" + esc(k) + "</dt><dd>" + v + "</dd>"; }
  function stepReview() {
    var v = US.business.validate(draft, { ignoreId: editingId });
    var t = draft.typeId ? US.types.get(draft.typeId) : null;
    var c = v.clean, area = c.areaSqm;
    var probs = Object.keys(v.errors).map(function (k) { return '<li><button type="button" class="wz-link" data-fix="' + k + '">' + esc(v.errors[k]) + "</button></li>"; }).join("");
    var preview = Object.assign({}, c, { id: editingId || "preview", typeId: c.typeId || "specialty_cafe" });
    var note = t && !t.tuned ? "Custom type: scores use a generic model built from the competitors and customer magnets you chose." : "";
    return (probs ? '<div class="wz-problems" role="alert"><strong>Fix these before saving:</strong><ul>' + probs + "</ul></div>" : "") +
      '<dl class="wz-review">' +
      row("Name", esc(c.name || "—")) + row("Stage", c.mode === "existing" ? "Already operating" : "Planning a new business") +
      row("Type", t ? esc(t.label) + ' <span class="wz-pill ' + (t.tuned ? "tuned" : "custom") + '">' + (t.tuned ? "Built-in model" : "Custom · generic model") + "</span>" : "—") +
      row("Budget", esc(US.business.describeBudget(c.budget))) +
      row("Floor area", area.min !== null || area.max !== null ? esc((area.min !== null ? area.min : "any") + " – " + (area.max !== null ? area.max : "any") + " m²") : "Any size") +
      row("Foot traffic", c.traffic + "/5") + row("Competition style", c.competition + "/5") + row("Parking", esc(c.parking)) +
      row("Requirements", c.criteria.length ? '<ul class="wz-crits">' + c.criteria.map(function (x) { return '<li class="wz-crit"><span class="wz-pill ' + x.strength + '">' + (x.strength === "must" ? "Must" : "Prefer") + "</span><span>" + esc(critText(x)) + "</span></li>"; }).join("") + "</ul>" : "None") +
      "</dl>" + (note ? '<div class="wz-note">' + esc(note) + "</div>" : "") +
      '<div class="wz-note">Everything above is <span class="prov prov-user">Yours</span> — typed by you. Scores are calculated separately for each location and never stored here.</div>';
  }

  function render() {
    var body = [stepAbout, stepType, stepBudget, stepPriorities, stepReview][step]();
    var last = step === STEPS.length - 1;
    card().innerHTML = header() +
      '<div class="modal-body wz-body" role="group" aria-labelledby="wzTitle">' + tabs() + '<div class="wz-pane">' + body + "</div></div>" +
      '<div class="modal-footer"><button class="btn btn-sm" id="wzCancel" type="button">Cancel</button>' +
      '<div style="display:flex;gap:8px">' + (step > 0 ? '<button class="btn btn-sm" id="wzBack" type="button">← Back</button>' : "") +
      '<button class="btn btn-primary btn-sm" id="wzNext" type="button">' + (last ? (editingId ? "Save changes" : "Create business") : "Next →") + "</button></div></div>";
    bind();
    updateBudgetPreview();
  }

  // ---------------------------------------------------------------- state sync from the DOM
  function read() {
    function v(id) { var e = el(id); return e ? e.value : undefined; }
    if (step === 0 && el("wzName")) draft.name = v("wzName");
    if (step === 2) {
      if (el("wzBMax")) draft.budget.max = US.util.num(v("wzBMax"));
      if (el("wzBMin")) draft.budget.min = US.util.num(v("wzBMin"));
      if (el("wzBFlex")) draft.budget.flexPct = US.util.num(v("wzBFlex"));
      draft.areaSqm = { min: US.util.num(v("wzAMin")), max: US.util.num(v("wzAMax")) };
    }
    if (step === 3) {
      draft.traffic = Number(v("wzTraffic")) || 3; draft.competition = Number(v("wzComp")) || 3; draft.parking = v("wzParking") || "moderate";
    }
  }

  function stepErrors() {
    var v = US.business.validate(draft, { ignoreId: editingId }), e = {};
    var own = [["name", "mode"], ["typeId"], ["budget", "area"], ["criteria"], []][step] || [];
    own.forEach(function (k) { if (v.errors[k]) e[k] = v.errors[k]; });
    return e;
  }

  function updateBudgetPreview() {
    var p = el("wzBudgetPreview"); if (!p) return;
    read();
    var b = US.schema.normalizeBudget(draft.budget);
    var ok = b.mode === "none" || (b.max !== null && b.max > 0 && (b.mode !== "range" || (b.min !== null && b.min > 0)));
    p.innerHTML = ok ? "You will see: <strong>" + esc(US.business.describeBudget(draft.budget)) + "</strong>" : "";
  }

  // ---------------------------------------------------------------- events
  function go(n) { read(); step = Math.max(0, Math.min(STEPS.length - 1, n)); errors = {}; render(); focusFirst(); }
  function next() {
    read();
    if (step < STEPS.length - 1) {
      errors = stepErrors();
      if (Object.keys(errors).length) { render(); focusError(); return; }
      go(step + 1); return;
    }
    var res = editingId ? US.business.update(editingId, draft) : US.business.create(draft);
    if (!res.ok) {
      errors = res.errors;
      var first = Object.keys(errors)[0];
      var at = { name: 0, mode: 0, typeId: 1, budget: 2, area: 2, criteria: 3 }[first];
      step = at === undefined ? 4 : at; render(); focusError(); return;
    }
    close();
    if (!editingId) US.business.setActive(res.business.id);
    if (onDone) onDone(res.business, !editingId);
  }
  function focusError() {
    root.setTimeout(function () { var e = card().querySelector(".wz-error"); if (e) { var inp = e.parentNode.querySelector("input, select, button"); if (inp) inp.focus(); } }, 30);
  }

  function bind() {
    var c = card();
    c.querySelector("#wzCancel").addEventListener("click", close);
    var back = c.querySelector("#wzBack"); if (back) back.addEventListener("click", function () { go(step - 1); });
    c.querySelector("#wzNext").addEventListener("click", next);
    c.querySelectorAll("[data-goto]").forEach(function (b) { b.addEventListener("click", function () { go(Number(b.dataset.goto)); }); });
    c.querySelectorAll("[data-fix]").forEach(function (b) {
      b.addEventListener("click", function () {
        var at = { name: 0, mode: 0, typeId: 1, budget: 2, area: 2, criteria: 3 }[b.dataset.fix]; go(at === undefined ? 4 : at);
      });
    });
    c.querySelectorAll("input[type=text], input[type=number], input[type=search]").forEach(function (i) {
      i.addEventListener("keydown", function (e) { if (e.key === "Enter" && i.id !== "wzCtLabel" && i.id !== "wzTypeSearch" && i.id !== "wzCDist") { e.preventDefault(); next(); } });
    });

    c.querySelectorAll("[data-seg]").forEach(function (b) {
      b.addEventListener("click", function () {
        read();
        var k = b.dataset.seg, v = b.dataset.val;
        if (k === "mode") draft.mode = v;
        if (k === "bintent") {
          draft.budget.intent = v;
          if (v === "explore") draft.budget.mode = "none";
          else if (draft.budget.mode === "none") draft.budget.mode = "cap";
        }
        if (k === "bmode") { draft.budget.mode = v; if (v === "flex" && !draft.budget.flexPct) draft.budget.flexPct = 10; }
        errors = {}; render(); if (k !== "mode") focusFirst();
      });
    });
    ["wzBMin", "wzBMax", "wzBFlex", "wzAMin", "wzAMax"].forEach(function (id) { var e = c.querySelector("#" + id); if (e) e.addEventListener("input", updateBudgetPreview); });

    // step 2
    var search = c.querySelector("#wzTypeSearch");
    if (search) search.addEventListener("input", function () { c.querySelector("#wzTypeList").innerHTML = typeGroups(search.value); bindTypes(); });
    bindTypes();
    var openC = c.querySelector("#wzCtOpen"); if (openC) openC.addEventListener("click", function () { customOpen = true; render(); var l = el("wzCtLabel"); if (l) l.focus(); });
    var cc = c.querySelector("#wzCtCancel"); if (cc) cc.addEventListener("click", function () { customOpen = false; render(); });
    var cs = c.querySelector("#wzCtSave"); if (cs) cs.addEventListener("click", saveCustomType);
    var cform = c.querySelector("#wzCustom");
    if (cform) { var clr = function () { var e = el("wzCtErr"); if (e) e.innerHTML = ""; }; cform.addEventListener("input", clr); cform.addEventListener("change", clr); }

    // step 4
    var tr = c.querySelector("#wzTraffic"), cm = c.querySelector("#wzComp");
    if (tr) tr.addEventListener("input", function () { el("wzTrafficV").textContent = tr.value + "/5"; });
    if (cm) cm.addEventListener("input", function () { el("wzCompV").textContent = cm.value + "/5"; });
    var kind = c.querySelector("#wzCKind");
    if (kind) {
      var sync = function () {
        var k = kind.value, khanKind = k === "khan_include" || k === "khan_exclude";
        el("wzCKhan").classList.toggle("hidden", !khanKind);
        el("wzCSub").classList.toggle("hidden", khanKind);
        el("wzCDist").classList.toggle("hidden", khanKind);
        el("wzCStrength").value = k === "khan_exclude" ? "must" : el("wzCStrength").value;
      };
      kind.addEventListener("change", sync); sync();
      c.querySelector("#wzCAdd").addEventListener("click", addCriterion);
    }
    c.querySelectorAll("[data-rmcrit]").forEach(function (b) {
      b.addEventListener("click", function () { read(); draft.criteria.splice(Number(b.dataset.rmcrit), 1); render(); });
    });
  }

  function bindTypes() {
    card().querySelectorAll("[data-type]").forEach(function (b) {
      b.addEventListener("click", function () {
        draft.typeId = b.dataset.type; errors = {};
        card().querySelectorAll("[data-type]").forEach(function (x) { var on = x.dataset.type === draft.typeId; x.classList.toggle("active", on); x.setAttribute("aria-pressed", on); });
        var t = US.types.get(draft.typeId);
        el("wzTypeNote").className = "wz-note ok";
        el("wzTypeNote").innerHTML = "<strong>" + esc(t.label) + ":</strong> " + esc(US.types.modelNote(t));
        var e = card().querySelector(".wz-error"); if (e) e.remove();
      });
    });
  }

  function checked(name) {
    return Array.prototype.map.call(card().querySelectorAll('[data-checks="' + name + '"] input:checked'), function (i) { return i.value; });
  }
  function saveCustomType() {
    var r = US.types.createCustom({
      label: el("wzCtLabel").value, parentCat: el("wzCtCat").value, competitorSubs: checked("comp"), driverSubs: checked("drv")
    });
    if (!r.ok) { el("wzCtErr").innerHTML = '<div class="wz-error" role="alert">' + r.errors.map(esc).join(" ") + "</div>"; return; }
    draft.typeId = r.type.id; customOpen = false; errors = {}; render();
  }

  function addCriterion() {
    read();
    var k = el("wzCKind").value, strength = el("wzCStrength").value, params = {};
    if (k === "khan_include" || k === "khan_exclude") params.khans = [el("wzCKhan").value];
    else { params.sub = el("wzCSub").value; params[k === "near_poi" ? "maxM" : "minM"] = US.util.num(el("wzCDist").value); }
    var r = US.schema.normalizeCriterion({ kind: k, strength: strength, params: params });
    if (!r.ok) { errors = { criteria: r.error }; render(); return; }
    // merge khan lists of the same kind+strength instead of stacking duplicates
    var dupe = draft.criteria.filter(function (c) { return c.kind === k && c.strength === strength && params.khans; })[0];
    if (dupe) { if (dupe.params.khans.indexOf(params.khans[0]) < 0) dupe.params.khans.push(params.khans[0]); }
    else draft.criteria.push(r.criterion);
    errors = {}; render();
  }

  US.ui = US.ui || {};
  US.ui.wizard = { open: open, close: close };
  US.ui.critText = critText;
  // Global entry point used by buttons across the app: always the "new business" flow.
  root.openWizard = function () { US.ui.businesses.newBusiness(); };
})(typeof window !== "undefined" ? window : globalThis);
