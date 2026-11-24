// Phase D end-to-end: ideas for people with no business, opportunity (gap) map, benchmarks,
// analytics charts, and the grounded assistant.
// Run: NODE_PATH=<dir with node_modules/playwright> node tests/e2e/phase-d.e2e.js
const { chromium } = require("playwright");
const path = require("path");
const URL = "file:///" + path.resolve(__dirname, "../../index.html").replace(/\\/g, "/");
const SHOTS = process.env.SHOTS || "";
let failures = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failures++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1344, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  page.on("dialog", (d) => { errors.push("dialog: " + d.message()); d.dismiss(); });
  const real = () => errors.filter((e) => !/Failed to load resource|net::ERR|ERR_INTERNET|unpkg|googleapis|gstatic|unsplash|cartocdn/i.test(e));
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: false }); };
  const ready = () => page.waitForFunction(() => window.US && US.boot && US.boot.ready, null, { timeout: 15000 });
  const go = (v) => page.evaluate((x) => switchView(x), v);
  const hideWelcome = () => page.evaluate(() => document.getElementById("welcomeScreen").classList.add("hidden"));
  const asUser = async (email, name) => {
    await page.evaluate(async ([e, n]) => { await US.auth.register({ email: e, name: n, password: "pass-for-" + n + "-1" }); localStorage.setItem("userEmail", e); localStorage.setItem("userName", n); }, [email, name]);
    await page.reload(); await ready(); await hideWelcome();
  };
  const ask = async (text) => {
    const before = await page.locator("#chatMessages .chat-message").count();
    await page.locator("#chatInput").fill(text);
    await page.locator("#sendChatBtn").click();
    await page.waitForFunction((n) => document.querySelectorAll("#chatMessages .chat-message").length >= n + 2, before, { timeout: 20000 });
    return page.locator("#chatMessages .chat-message").last().textContent();
  };

  await page.goto(URL); await ready();
  await asUser("e@example.com", "Eve");
  await page.evaluate((e) => { US.shared.collection("subscriptions").put({ id: "sub-" + US.util.slug(e), email: e, planId: "team", status: "active", source: "admin", renewsAt: new Date(Date.now() + 3e10).toISOString(), invoices: [] }); }, "e@example.com");

  // ---- 1. no business yet: ideas + gaps work without one
  await go("ideas");
  ok(await page.locator(".idea-card").count() >= 6, "ideas page lists under-served kinds of business");
  const ideasTxt = await page.locator("#ideasRoot").textContent();
  ok(/MAPPED competitors/.test(ideasTxt) && /under-map/.test(ideasTxt), "ideas carry the OpenStreetMap caveat");
  ok(/too thinly mapped/i.test(ideasTxt) && /Co-working/.test(ideasTxt), "thinly mapped types are left out and listed");
  const pcts = await page.locator(".idea-meter").evaluateAll((els) => els.map((e) => parseInt(e.getAttribute("aria-label"), 10)));
  ok(pcts.every((v, i) => i === 0 || pcts[i - 1] >= v), "ideas are ranked by under-served share: " + pcts.join(","));
  await shot("d1-ideas");
  const firstType = await page.locator(".idea-card h3").first().textContent();
  await page.locator("[data-idea-start]").first().click();
  ok(await page.locator("#onboardingModal").isVisible(), "'Start a business like this' opens the wizard");
  await page.locator("#wzName").fill("Idea Venture");
  await page.locator("#wzNext").click();
  ok(await page.locator("#wzTypeList [data-type].active").textContent() === firstType, "the idea's type is pre-selected: " + firstType);
  await page.locator("#wzCancel").click();
  ok(await page.evaluate(() => US.business.list().length) === 0, "cancelling creates nothing");

  // assistant with no business
  await go("copilot");
  await page.evaluate(() => setChatMode("preowner"));
  const ia = await ask("Give me ideas for a business");
  ok(/under-served/.test(ia), "assistant (ideas mode) answers without a business");
  const none = await page.evaluate(() => { setChatMode("owner"); return US.advisor.reply("compare my sites", { business: null }).text; });
  ok(/Create a business first/.test(none), "owner questions ask for a business first");

  // ---- 2. business + sites
  await page.evaluate(() => {
    const r = US.business.create({ name: "Green Lantern Cafe", mode: "planned", typeId: "specialty_cafe", budget: { intent: "rent", mode: "range", min: 1500, max: 2500 },
      criteria: [{ kind: "khan_include", strength: "must", params: { khans: ["boeng_keng_kang", "chamkar_mon", "toul_kork"] } }] });
    US.business.setActive(r.business.id);
    const mk = (name, lat, lng, rent) => US.sites.create({ businessId: r.business.id, name, lat, lng, rent });
    mk("BKK1 corner", 11.5528, 104.9255, 2200); mk("Toul Kork block", 11.5795, 104.8916, 1800); mk("Russian Market shophouse", 11.5388, 104.9154, 3100);
    mk("<img src=x onerror=alert(1)>", 11.5700, 104.9200, 2000);
    const w = US.business.create({ name: "Study Hub", mode: "planned", typeId: "coworking", budget: { intent: "explore" } });
    mk.call(null, "x", 0, 0); // ignored: invalid coordinates
    US.sites.create({ businessId: w.business.id, name: "Hub site", lat: 11.5528, lng: 104.9255 });
  });
  await page.reload(); await ready(); await hideWelcome();

  // ---- 3. explore: opportunity map + benchmark
  await go("explore");
  await page.waitForFunction(() => US.ui.explore.map() !== null);
  await page.locator("#exGapBtn").click();
  await page.waitForFunction(() => document.querySelectorAll("#exGapOut .ex-spots li").length > 0, null, { timeout: 30000 });
  const spots = await page.locator("#exGapOut .ex-spots li").count();
  ok(spots >= 1 && spots <= 5, "opportunity map lists " + spots + " top spots");
  ok(await page.locator("#exploreMap path.leaflet-interactive, #exploreMap canvas").count() > 0, "gap map drawn on the map");
  ok(/must-have/i.test(await page.locator("#exGapOut").textContent()) && /Calculated/.test(await page.locator("#exGapOut").textContent()), "gap legend explains must-have grey and calculated");
  const spotKhans = await page.locator("#exGapOut .ex-spots small").allTextContents();
  ok(spotKhans.every((t) => /Boeng Keng Kang|Chamkar Mon|Toul Kork/.test(t)), "spots respect the must-have khans: " + spotKhans.join(" | ").slice(0, 100));
  await shot("d2-gap-map");
  await page.locator("#exGapOut [data-spot]").first().click();
  await page.waitForFunction(() => document.querySelectorAll(".ex-factor").length === 5);
  ok(/How it compares/.test(await page.locator("#exAnalysis").textContent()) && /of inhabited Phnom Penh/.test(await page.locator("#exAnalysis").textContent()), "analysis shows how it compares with the city");
  ok(await page.locator(".ex-pct").count() >= 3, "each factor shows its city percentile");
  await page.locator("#exGapBtn").click();
  ok((await page.locator("#exGapBtn").textContent()) === "Show opportunity map" && await page.locator("#exGapOut").textContent() === "", "gap map can be hidden");

  // ---- 4. analytics
  await go("analytics");
  ok(await page.locator(".viz-tile").count() === 5, "five KPI tiles");
  ok(/4 saved|^4/.test((await page.locator(".viz-tile").first().textContent())) || /4/.test(await page.locator(".viz-tile").first().textContent()), "KPI shows saved sites");
  ok(await page.locator(".viz-card").first().locator("svg path[data-tip]").count() === 4, "ranked bars: one per scored site");
  ok(await page.locator(".viz-heat-row:not(.head)").count() === 4 && await page.locator(".viz-heat .viz-cell").count() === 20, "heat grid is 4 sites x 5 factors");
  ok(await page.locator("svg[aria-label*='Distribution'] path[data-tip]").count() === 10, "histogram has 10 bins");
  ok(await page.locator("svg[aria-label*='Distribution'] g[data-tip]").count() === 4, "all four saved sites are marked on the distribution");
  ok(await page.locator("svg[aria-label*='Price you entered'] g[data-tip]").count() === 4, "scatter plots each priced site");
  ok(await page.locator(".viz-portfolio tbody tr").count() === 2, "portfolio table lists both businesses");
  ok(await page.locator("details.viz-table").count() >= 4, "every chart has a table view (heat grid is itself a table)");
  // tooltips on focus (keyboard) and hover
  await page.locator(".viz-card").first().locator("svg path[data-tip]").first().focus();
  ok(await page.locator("#vizTip").isVisible() && /\/100/.test(await page.locator("#vizTip").textContent()), "keyboard focus shows the tooltip");
  await page.locator(".viz-cell").first().hover();
  ok(await page.locator("#vizTip").isVisible(), "hover shows the tooltip");
  ok(await page.locator("img[src='x']").count() === 0, "a hostile site name is escaped in charts (no injected element)");
  // radius switch
  await page.locator("#vizRadius").selectOption("500");
  ok(/not marked/.test(await page.locator("#analyticsRoot").textContent()), "sites analysed at another radius are not silently mixed in");
  await page.locator("#vizRadius").selectOption("1000");
  await shot("d3-analytics");
  // business with thin data: no-data cell, never zero
  await page.evaluate(() => { US.business.setActive(US.business.list().find((b) => b.name === "Study Hub").id); });
  await page.reload(); await ready(); await hideWelcome(); await go("analytics");
  ok(await page.locator(".viz-cell.nodata").count() >= 1 && /No data/.test(await page.locator(".viz-heat").textContent()), "a factor with no data shows 'No data' in the heat grid");
  ok(!/\b0\b[^0-9]*No data/.test(await page.locator(".viz-heat").innerText()), "missing is never drawn as 0");
  await page.evaluate(() => { US.business.setActive(US.business.list().find((b) => b.name === "Green Lantern Cafe").id); });
  await page.reload(); await ready(); await hideWelcome();

  // ---- 5. assistant grounded in the user's data
  await go("copilot");
  const cmp = await ask("Compare my sites");
  ok(/BKK1 corner/.test(cmp) && /Toul Kork block/.test(cmp) && /\/100/.test(cmp), "compare answer cites the user's sites and scores");
  const where = await ask("Where should I open?");
  ok(/Best open spots/.test(where) && /not guarantees/.test(where), "'where' answer lists open spots with an honest caveat");
  const why = await ask("Why does BKK1 corner score that way?");
  ok(/Population/.test(why) && /above \d+% of the city/.test(why) && /not a probability/.test(why), "explanation gives factors, city percentiles and the caveat");
  const bud = await ask("Is it within my budget?");
  ok(/no verified rent data/.test(bud) && /Over your range/.test(bud), "budget answer is honest about rent data");
  ok(await page.locator("#chatMessages img").count() === 0, "chat never renders injected HTML from place or site names");
  ok(/rule-based|not a language model/i.test(await page.locator(".chat-subtitle").textContent()), "UI says the assistant is rule-based");
  await shot("d4-assistant");

  // ---- 6. isolation
  await asUser("f@example.com", "Fay");
  await go("analytics");
  ok(/Create a business first/.test(await page.locator("#analyticsRoot").textContent()), "another account sees no analytics from this one");

  ok(real().length === 0, "no JavaScript errors or dialogs: " + JSON.stringify(real()));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
