// Phase G: the whole journey as a brand-new person, through the real UI, plus every view loads cleanly.
// Run: NODE_PATH=<dir with node_modules/playwright> node tests/e2e/phase-g.e2e.js
const { chromium } = require("playwright");
const path = require("path");
const URL = "file:///" + path.resolve(__dirname, "../../index.html").replace(/\\/g, "/");
const SHOTS = process.env.SHOTS || "";
let failures = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failures++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1344, height: 1000 }, acceptDownloads: true });
  // OFFLINE=1 blocks every http(s) request, so the journey proves the prototype works without internet (demo plan C).
  if (process.env.OFFLINE === "1") await ctx.route(/^https?:\/\//, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  page.on("dialog", (d) => { errors.push("dialog: " + d.message()); d.dismiss(); });
  const real = () => errors.filter((e) => !/Failed to load resource|net::ERR|ERR_INTERNET|unpkg|googleapis|gstatic|unsplash|cartocdn/i.test(e));
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: false }); };
  const ready = () => page.waitForFunction(() => window.US && US.boot && US.boot.ready, null, { timeout: 15000 });
  const nav = (v) => page.locator(`.nav-item[data-nav="${v}"]`).click();
  const body = () => page.locator("main").innerText();

  await page.goto(URL); await ready();

  // ---- 1. sign up through the real dialog
  ok(await page.locator("#authModal").isVisible(), "a visitor is asked to sign in");
  await page.locator("#showSignUp").click();
  await page.locator("#signUpName").fill("Dara Sok"); await page.locator("#signUpEmail").fill("dara@example.com");
  await page.locator("#signUpPassword").fill("a-long-password"); await page.locator("#signUpConfirm").fill("a-long-password");
  await page.locator("#signUpSubmit").click();
  await page.waitForFunction(() => !document.getElementById("welcomeScreen").classList.contains("hidden"), null, { timeout: 15000 });
  await ready();
  ok(/Dara Sok/.test(await page.locator(".user-chip .user-name").textContent()) && /Super admin/.test(await page.locator(".user-chip .user-role").textContent()), "signed in; first account is the super admin in this prototype");

  // ---- 2. create a business through the wizard
  await page.locator("#getStartedBtn").click();
  await page.locator("#wzName").fill("Green Lantern Cafe");
  await page.locator("#wzNext").click();
  await page.locator('#wzTypeList [data-type="specialty_cafe"]').click();
  await page.locator("#wzNext").click();
  await page.locator('[data-seg=bmode][data-val=range]').click();
  await page.locator("#wzBMin").fill("1500"); await page.locator("#wzBMax").fill("2500");
  await page.locator("#wzNext").click();
  await page.locator("#wzCKind").selectOption("khan_include"); await page.locator("#wzCStrength").selectOption("must");
  await page.locator("#wzCKhan").selectOption("boeng_keng_kang"); await page.locator("#wzCAdd").click();
  await page.locator("#wzCKhan").selectOption("chamkar_mon"); await page.locator("#wzCAdd").click();
  await page.locator("#wzNext").click();
  await page.locator("#wzNext").click();
  await page.waitForFunction(() => !document.getElementById("view-business").classList.contains("hidden"));
  ok(/Green Lantern Cafe/.test(await page.locator("#biz-ws-h").textContent()), "business created; workspace opens");

  // ---- 3. explore: search, analyse, read the whole picture
  await nav("explore");
  await page.waitForFunction(() => US.ui.explore.map() !== null);
  await page.locator("#exSearch").fill("Boeng Keng Kang");
  await page.locator("#exResults button").first().click();
  await page.waitForSelector("#exAnalysis .ex-factor");
  const panel = await page.locator("#exAnalysis").innerText();
  ok(/Why this score/i.test(panel) && /How it compares/.test(panel), "score, factors and benchmark shown");
  ok(/Who is around/.test(panel) && /residents/.test(panel) && /bus stops/.test(panel), "area profile and getting-there shown");
  ok(/No age, income or household data/.test(panel), "it says what it does not know about people");
  ok(/Risks & unknowns/i.test(panel) && /What Where2Open does not cover/.test(panel), "risks and the not-covered list shown");
  ok(!/low risk|no risk/i.test(panel), "it never says 'low risk'");
  await shot("g1-explore");
  await page.locator("#exSName").fill("BKK1 corner"); await page.locator("#exSRent").fill("2200"); await page.locator("#exSArea").fill("90");
  await page.locator("#exSaveForm button[type=submit]").click();
  await page.waitForFunction(() => /Saved as/.test(document.getElementById("exAnalysis").textContent));
  await page.evaluate(() => US.ui.explore.focusPoint(11.5388, 104.9154, "Russian Market shophouse"));
  await page.waitForSelector("#exSaveForm");
  await page.locator("#exSRent").fill("2900");
  await page.locator("#exSaveForm button[type=submit]").click();
  await page.waitForFunction(() => /Saved as/.test(document.getElementById("exAnalysis").textContent));
  ok(await page.evaluate(() => US.sites.list().length) === 2, "two sites saved");

  // ---- 4. saved sites: risks, pros/cons, watch, decision
  await nav("saved");
  const bkk = page.locator(".sv-card", { hasText: "BKK1 corner" });
  ok(/problem/.test(await bkk.textContent()) && /to check/.test(await bkk.textContent()), "each saved site shows a risk summary");
  ok(await page.evaluate(() => { const b = US.business.list()[0], s = US.sites.list(b.id).find((x) => x.name === "BKK1 corner"); return US.area.risks(s.analysis, { business: b, site: s }).items.some((r) => r.id === "novisit"); }), "before a visit the risk list says you have not visited");
  await bkk.locator("[data-newpt=pro]").fill("Close to offices");
  await bkk.locator("[data-addpt=pro]").click();
  await page.locator(".sv-card", { hasText: "BKK1 corner" }).locator("[data-watch]").click();
  ok(await page.evaluate(() => US.watch.list().length) === 1, "watching the area around a saved site");
  await nav("overview");
  ok(/No change since/.test(await page.locator("#dashWatch").textContent()), "dashboard Area watch shows 'no change' until the data is refreshed");

  // ---- 5. workspace tools
  await page.evaluate(() => US.ui.businesses.openWorkspace(US.business.getActiveId(), "visits"));
  await page.locator("#vSite").selectOption({ label: "BKK1 corner" });
  await page.locator("#vCount").fill("35"); await page.locator("#vMins").fill("10"); await page.locator("#vTime").selectOption("lunch"); await page.locator("#vRate").selectOption("4");
  await page.locator("form[data-mform=visit] button[type=submit]").click();
  await page.locator("[data-m-preset=revisit][data-m-site]").click();
  await page.evaluate(() => US.ui.businesses.openWorkspace(US.business.getActiveId(), "competitors"));
  await page.locator("[data-m-track]").first().click();
  await page.evaluate(() => US.ui.businesses.openWorkspace(US.business.getActiveId(), "planner"));
  for (const [k, v] of Object.entries({ rent: 2200, staffMonthly: 1500, utilitiesMonthly: 300, otherMonthly: 200, avgTicket: 5, marginPct: 70, customersPerDay: 70, fitOut: 8000, equipment: 6000 })) await page.locator("#pl_" + k).fill(String(v));
  ok(/Pays back in/.test(await page.locator("#plResult").textContent()), "planner computes a result");
  await page.locator("#plName").fill("Base case"); await page.locator("[data-m-plsave]").click();
  ok(await page.evaluate(() => US.manage.visits.listForBusiness(US.business.getActiveId()).length === 1 && US.manage.competitors.list(US.business.getActiveId()).length === 1 && US.manage.reminders.list().length >= 1 && US.manage.scenarios.list(US.business.getActiveId()).length === 1), "visit, competitor, reminder and scenario recorded");
  await nav("saved");
  ok(await page.evaluate(() => { const b = US.business.list()[0], s = US.sites.list(b.id).find((x) => x.name === "BKK1 corner"); return !US.area.risks(s.analysis, { business: b, site: s }).items.some((r) => r.id === "novisit"); }), "after a visit the 'not visited' risk disappears");

  // ---- 6. compare and decide
  const c0 = page.locator(".sv-card [data-cmp]");
  await c0.nth(0).click(); await c0.nth(1).click();
  await nav("compare");
  ok(await page.locator(".cmp-table thead th").count() === 3, "two sites compared");
  await nav("saved");
  const card = () => page.locator(".sv-card", { hasText: "BKK1 corner" });
  await card().locator("[data-reason]").fill("Best balance of rent and customers");
  await card().locator("[data-decide=chosen]").click();
  ok(await page.evaluate(() => US.sites.list().some((s) => s.decision.outcome === "chosen")), "a site is chosen with a reason");

  // ---- 7. insight views
  await nav("analytics");
  const tiles = await page.locator("#analyticsRoot .viz-tile").count(), svgs = await page.locator("#analyticsRoot .viz-card svg").count();
  ok(tiles === 5 && svgs >= 3, "analytics charts render (" + tiles + " tiles, " + svgs + " charts)");
  await nav("ideas");
  ok(await page.locator(".idea-card").count() >= 5, "ideas render");
  await nav("copilot");
  await page.locator("#chatInput").fill("Compare my sites"); await page.locator("#sendChatBtn").click();
  await page.waitForFunction(() => /BKK1 corner/.test(document.getElementById("chatMessages").textContent));
  ok(true, "the assistant answers from the user's sites");

  // ---- 8. paid features: blocked, upgrade, report
  await nav("saved"); await page.locator("#savedRoot [data-open-report]").click();
  ok(await page.locator("#usModal").isVisible() && /printable reports/.test(await page.locator("#usModal").textContent()), "reports need Pro");
  await page.locator("[data-us-plans]").click();
  await page.locator("[data-pl-buy=pro]").click();
  await page.locator("[data-ck-fill]").click(); await page.locator("[data-ck-pay]").click();
  await page.waitForFunction(() => document.getElementById("usModal").classList.contains("hidden"));
  await nav("saved"); await page.locator("#savedRoot [data-open-report]").click();
  await page.waitForSelector("#rpFrame");
  const html = await page.locator("#rpFrame").getAttribute("srcdoc");
  ok(/Risks to check/.test(html) && /Not covered: age, income/.test(html) && /Decision: chosen/.test(html) && /Close to offices/.test(html), "the report carries risks, the not-covered list, the decision and the pros");
  await shot("g2-report");
  await page.locator("[data-us-close]").click();

  // ---- 9. sign out / in keeps everything; another person sees nothing
  await page.locator("#signOutBtn").click();
  await page.waitForFunction(() => !document.getElementById("authModal").classList.contains("hidden"));
  await page.locator("#authEmail").fill("dara@example.com"); await page.locator("#authPassword").fill("wrong-password-1");
  await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => /Incorrect/.test(document.getElementById("signInError").textContent));
  await page.locator("#authPassword").fill("a-long-password"); await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => localStorage.getItem("userEmail") === "dara@example.com" && !document.getElementById("welcomeScreen").classList.contains("hidden"));
  await ready();
  ok(await page.evaluate(() => US.sites.list().length === 2 && US.business.list().length === 1 && US.watch.list().length === 1 && US.plans.current().plan.id === "pro"), "everything is still there after signing out and in");
  await page.evaluate(async () => { await US.auth.register({ email: "other@example.com", name: "Other", password: "another-password" }); localStorage.setItem("userEmail", "other@example.com"); localStorage.setItem("userName", "Other"); });
  await page.reload(); await ready(); await page.evaluate(() => document.getElementById("welcomeScreen").classList.add("hidden"));
  ok(await page.evaluate(() => US.sites.list().length + US.business.list().length + US.watch.list().length + US.manage.reminders.list().length) === 0, "a second person sees none of it");

  // ---- 10. every view loads cleanly
  const views = await page.evaluate(() => Array.from(document.querySelectorAll(".nav-item[data-nav]")).map((b) => b.dataset.nav));
  for (const v of views) {
    await page.evaluate((x) => switchView(x), v);
    const visible = await page.evaluate(() => Array.from(document.querySelectorAll(".app-view")).filter((s) => !s.classList.contains("hidden") && !s.hidden).map((s) => s.id));
    ok(visible.length === 1, `view ${v} shows exactly one section (${visible.join(",")})`);
  }
  ok(real().length === 0, "no JavaScript errors or dialogs in the whole journey: " + JSON.stringify(real()));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
