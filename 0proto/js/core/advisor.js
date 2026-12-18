/* Where2Open — the assistant.
 *
 * Rule-based and grounded: every answer is built from the user's own saved sites and the open data,
 * with the numbers shown. It is NOT a language model and says so. It never claims an outcome
 * ("you will succeed"); it explains scores, trade-offs and gaps, and tells the person what to verify.
 * A real LLM can later replace reply() behind the same surface, still fed these facts.
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};

  function money(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
  function bizOf(ctx) { return ctx && ctx.business ? ctx.business : US.business.get(US.business.getActiveId()); }
  function has(q, re) { return re.test(q); }

  function siteFrom(q, sites, ctx) {
    var lower = q.toLowerCase();
    var named = sites.filter(function (s) { return lower.indexOf(s.name.toLowerCase()) >= 0; })[0];
    if (named) return named;
    if (ctx && ctx.selectedSiteId) { var sel = US.sites.get(ctx.selectedSiteId); if (sel) return sel; }
    return sites.slice().sort(function (a, b) { return (b.analysis.score || -1) - (a.analysis.score || -1); })[0] || null;
  }

  function factorLines(a) {
    var bm = US.insight.benchmark(a);
    return a.factors.map(function (f) {
      var p = bm && bm.factors[f.key] !== null && bm.factors[f.key] !== undefined ? " (above " + bm.factors[f.key] + "% of the city)" : "";
      return "• **" + f.label + "** " + (f.status === "missing" ? "has no usable data. " + f.evidence : f.value + "/100" + p + ": " + f.evidence);
    });
  }

  // ---------------------------------------------------------------- answers
  function noBusiness() {
    return { text: "Create a business first, so I know what you are opening and your budget. Or ask me for **ideas** and I will show which kinds of business look under-served in Phnom Penh.",
      chips: ["Needs a business", "Ask for ideas"] };
  }
  function ideasAnswer() {
    var res = US.insight.ideas(1000);
    if (!res) return { text: "Open data is still loading. Try again in a moment.", chips: [] };
    var top = res.items.slice(0, 4);
    var lines = top.map(function (i, n) {
      return (n + 1) + ". **" + i.type.label + "**: " + i.gapShare + "% of inhabited areas have customers nearby but no mapped competitor within 1 km" +
        (i.topKhans.length ? " (most in " + i.topKhans.map(function (k) { return k.name + " " + k.share + "%"; }).join(", ") + ")" : "") + ".";
    });
    return { text: "Kinds of business that look under-served from open data:\n" + lines.join("\n") + "\n\n" + res.caveat +
      " Types with fewer than 20 mapped places citywide are left out because the data is too thin.", chips: ["Open data", "Ideas, not predictions", res.sample + " sample areas"] };
  }
  function whereAnswer(biz) {
    var type = US.types.get(biz.typeId);
    var m = US.insight.opportunityMap(biz, 1000, 5);
    if (!m) return { text: "Open data is still loading. Try again in a moment.", chips: [] };
    if (!m.top.length) return { text: "No point in the city passes your must-haves. Loosen a requirement in the business brief and ask again.", chips: ["No eligible spots"] };
    var lines = m.top.slice(0, 3).map(function (p, i) {
      return (i + 1) + ". **" + p.label + "**" + (p.khan ? " (" + p.khan + ")" : "") + ": suitability " + p.score + "/100, " + p.competitors + " mapped competitors within 1 km, " + p.confidence + " confidence.";
    });
    return { text: "Best open spots for **" + biz.name + "** (" + type.label + "), after your must-haves:\n" + lines.join("\n") +
      "\n\nThese are starting points to visit, not guarantees. Open Explore, switch on the opportunity map, and click a spot for the full breakdown.", chips: ["Model " + m.modelVersion, m.points.length + " areas scored", "Calculated"] };
  }
  function compareAnswer(biz, sites) {
    if (sites.length < 2) return { text: "You need at least two saved sites to compare. Right now you have " + sites.length + ". Save locations from the Explore map first.", chips: [sites.length + " saved"] };
    var ranked = sites.slice().sort(function (a, b) { return (b.analysis.score || -1) - (a.analysis.score || -1); });
    var lines = ranked.slice(0, 4).map(function (s, i) {
      var f = US.sites.fit(s, biz);
      return (i + 1) + ". **" + s.name + "** " + (s.analysis.score === null ? "no score" : s.analysis.score + "/100") + ", " + f.budget.note.toLowerCase() + (s.rent !== null && s.rent !== undefined ? " (" + money(s.rent) + ")" : "") +
        (s.cons.length ? " Concern you noted: " + s.cons[0].text + "." : "") + (s.decision.outcome !== "undecided" ? " Decision: " + s.decision.outcome + " (" + s.decision.reason + ")." : "");
    });
    var top = ranked[0], second = ranked[1];
    var gap = top.analysis.score !== null && second.analysis.score !== null ? top.analysis.score - second.analysis.score : null;
    return { text: "Your saved sites, best score first:\n" + lines.join("\n") + (gap !== null && gap <= 4 ? "\n\nThe top two are within " + gap + " points, so price, pros and cons matter more than the score." : "") +
      "\n\nThe score measures location suitability. It does not know your lease terms or how the landlord behaves.", chips: ["Your sites", "Calculated scores"] };
  }
  function explainAnswer(biz, site) {
    if (!site) return { text: "Save a site first, then I can explain its score.", chips: ["No saved sites"] };
    var a = site.analysis, bm = US.insight.benchmark(a);
    return { text: "**" + site.name + "**: " + (a.score === null ? "no score" : a.score + "/100") + ", " + a.confidence + " confidence. " + (bm ? bm.text : "") + "\n" + factorLines(a).join("\n") +
      (a.concerns.length ? "\n\nWatch out: " + a.concerns[0] : "") + "\n\nSuitability only, not a probability of success.", chips: ["Model " + a.modelVersion, a.radius + " m", "Open data"] };
  }
  function competitorsAnswer(biz, site) {
    var type = US.types.get(biz.typeId);
    if (!site) return { text: "Save a site first, then I can list who competes around it.", chips: [] };
    var mix = US.insight.competitorMix(site.lat, site.lng, site.analysis.radius, type);
    if (!mix) return { text: "Open data is still loading.", chips: [] };
    if (!mix.total) return { text: "No mapped competitors within " + site.analysis.radius + " m of **" + site.name + "**. That can mean untapped demand or a place OSM has not mapped. Visit and look.", chips: ["0 mapped"] };
    return { text: "Around **" + site.name + "** there are **" + mix.total + "** mapped competitors within " + site.analysis.radius + " m (" + mix.perKm2 + " per km²):\n" +
      mix.rows.slice(0, 4).map(function (r) { return "• " + r.label + ": " + r.count; }).join("\n") + "\nNearest: " + mix.nearest.map(function (n) { return n.name + " " + n.d + " m"; }).join("; ") + ".",
      chips: ["OSM", mix.total + " competitors"] };
  }
  function budgetAnswer(biz, sites) {
    var head = "Your budget: **" + US.business.describeBudget(biz.budget) + "**. Where2Open has no verified rent data, so every price below is one you entered.";
    var priced = sites.filter(function (s) { return s.rent !== null && s.rent !== undefined; });
    if (!priced.length) return { text: head + "\nNone of your saved sites has a price yet. Add the quote you were given on each site card.", chips: ["No prices entered"] };
    var lines = priced.map(function (s) { return "• **" + s.name + "** " + money(s.rent) + ": " + US.sites.fit(s, biz).budget.note; });
    return { text: head + "\n" + lines.join("\n"), chips: [priced.length + " of " + sites.length + " priced", "Your data"] };
  }
  function help(biz) {
    return { text: "I answer from your saved sites and the open data. Try:\n• **Where should I open?** for the best spots after your must-haves\n• **Compare my sites** for a ranked summary with trade-offs\n• **Why does [site name] score that way?** for the factor breakdown\n• **Who are the competitors?** around a site\n• **Is it within my budget?**\n• **Give me ideas** for under-served kinds of business\n\nI am a rule-based assistant, not a language model, and I only use data shown in the app.",
      chips: ["Rule-based", biz ? biz.name : "No business"] };
  }

  function reply(question, ctx) {
    var q = String(question || "").trim(), lower = q.toLowerCase();
    var mode = ctx && ctx.mode === "ideas" ? "ideas" : "owner";
    if (!q) return help(bizOf(ctx));
    if (has(lower, /\b(help|what can you|how do you)\b/)) return help(bizOf(ctx));
    if (mode === "ideas" || has(lower, /\b(ideas?|what business|what should i (start|open)|under-?served)\b/)) {
      if (mode === "ideas" && has(lower, /\b(where|area|khan|district)\b/)) {
        var res = US.insight.ideas(1000), top = res && res.items[0];
        if (top && top.topKhans.length) return { text: "For **" + top.type.label + "**, the khans with the most under-served ground are " + top.topKhans.map(function (k) { return "**" + k.name + "** (" + k.share + "%)"; }).join(", ") + ". " + res.caveat, chips: ["Open data"] };
      }
      return ideasAnswer();
    }
    var biz = bizOf(ctx);
    if (!biz) return noBusiness();
    var sites = US.sites.list(biz.id), site = siteFrom(q, sites, ctx);
    if (has(lower, /\b(where|best (area|location|spot|place)|opportunit|gap|white.?space|should i open)\b/)) return whereAnswer(biz);
    if (has(lower, /\b(compare|which (site|one|location)|choose|decide|shortlist|rank)\b/)) return compareAnswer(biz, sites);
    if (has(lower, /\b(competitors?|rivals?|competition)\b/)) return competitorsAnswer(biz, site);
    if (has(lower, /\b(budget|rent|price|afford|cost|cheap|expensive)\b/)) return budgetAnswer(biz, sites);
    if (has(lower, /\b(why|explain|score|factor|strength|weak|risk|concern|caution)\b/)) return explainAnswer(biz, site);
    return help(biz);
  }

  function welcome(mode, ctx) {
    if (mode === "ideas") return { text: "Welcome. You do not need a business yet. Ask me for **ideas** and I will show which kinds of business look under-served in Phnom Penh, and where. I answer from open data and I am not a language model.", chips: ["No profile needed", "Open data"] };
    var biz = bizOf(ctx);
    if (!biz) return noBusiness();
    var sites = US.sites.list(biz.id);
    return { text: "Hi. I am helping with **" + biz.name + "** (" + (US.types.get(biz.typeId) || {}).label + ", " + US.business.describeBudget(biz.budget) + "). You have **" + sites.length + "** saved site" + (sites.length === 1 ? "" : "s") + ". Ask **Where should I open?** or **Compare my sites**.",
      chips: [sites.length + " saved", "Rule-based assistant"] };
  }
  function suggestions(mode) {
    return mode === "ideas"
      ? ["Give me ideas for a business", "Where are the gaps?", "What can you do?"]
      : ["Where should I open?", "Compare my sites", "Who are the competitors?", "Is it within my budget?"];
  }

  US.advisor = { reply: reply, welcome: welcome, suggestions: suggestions };
})(typeof window !== "undefined" ? window : globalThis);
