// Phase C end-to-end: score any point from real data, save sites, decisions, compare 2-4.
// Run: NODE_PATH=<dir with node_modules/playwright> node tests/e2e/phase-c.e2e.js
const { chromium } = require("playwright");
const path = require("path");
const URL = "file:///" + path.resolve(__dirname, "../../index.html").replace(/\\/g, "/");
const SHOTS = process.env.SHOTS || "";
let failures = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failures++; };

const P = { bkk1: [11.5528, 104.9255], tk: [11.5795, 104.8916], ttp: [11.5388, 104.9154], riverside: [11.5760, 104.9290], senSok: [11.6100, 104.8860] };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1344, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  const real = () => errors.filter((e) => !/Failed to load resource|net::ERR|ERR_INTERNET|unpkg|googleapis|gstatic|unsplash|cartocdn/i.test(e));
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: false }); };
  const ready = () => page.waitForFunction(() => window.US && US.boot && US.boot.ready, null, { timeout: 15000 });
  const go = (v) => page.evaluate((x) => switchView(x), v);
  const hideWelcome = () => page.evaluate(() => document.getElementById("welcomeScreen").classList.add("hidden"));
  const asUser = async (email, name) => {
    await page.evaluate(async ([e, n]) => { await US.auth.register({ email: e, name: n, password: "pass-for-" + n + "-1" }); localStorage.setItem("userEmail", e); localStorage.setItem("userName", n); }, [email, name]);
    await page.reload(); await ready(); await hideWelcome();
  };

  await page.goto(URL); await ready();
  await asUser("c@example.com", "Cee");
  await page.evaluate((e) => { US.shared.collection("subscriptions").put({ id: "sub-" + US.util.slug(e), email: e, planId: "team", status: "active", source: "admin", renewsAt: new Date(Date.now() + 3e10).toISOString(), invoices: [] }); }, "c@example.com");

  // ---- 1. no business yet: honest prompts, nothing invented
  await go("explore");
  ok(await page.locator("#exAnalysis .biz-empty").isVisible(), "explore asks for a business first");
  await go("saved"); ok(/Create a business first/.test(await page.locator("#savedRoot").textContent()), "saved view asks for a business");
  await go("compare"); ok(/Create a business first/.test(await page.locator("#compareRoot").textContent()), "compare view asks for a business");
  ok((await page.locator("#navSavedCount").textContent()) === "0" && (await page.locator("#navCompareCount").textContent()) === "0", "nav counts are 0 (no sample shortlist)");
  await go("overview");
  ok(await page.locator("details.sample-block").count() === 0 && !/Top Match Score|Sample corridors/.test(await page.locator("main").innerText()), "the old sample-site dashboard is gone");

  // ---- 2. create a business, then analyse by clicking the map
  await page.evaluate(() => {
    const r = US.business.create({ name: "Green Lantern Cafe", mode: "planned", typeId: "specialty_cafe", budget: { intent: "rent", mode: "range", min: 1500, max: 2500 }, areaSqm: { min: 60, max: 120 },
      criteria: [{ kind: "khan_include", strength: "must", params: { khans: ["boeng_keng_kang", "chamkar_mon"] } }, { kind: "near_poi", strength: "prefer", params: { sub: "university", maxM: 1500 } }] });
    US.business.setActive(r.business.id);
  });
  await page.reload(); await ready(); await hideWelcome();
  await go("explore");
  await page.waitForFunction(() => US.ui.explore.map() !== null, null, { timeout: 8000 });
  const clickAt = async (lat, lng) => {
    const pt = await page.evaluate(([la, ln]) => { const m = US.ui.explore.map(); m.setView([la, ln], 15, { animate: false }); const p = m.latLngToContainerPoint([la, ln]); const r = document.getElementById("exploreMap").getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }, [lat, lng]);
    await page.evaluate(() => window.scrollTo(0, 0));
    const box = await page.locator("#exploreMap").boundingBox();
    const target = await page.evaluate(([la, ln]) => { const m = US.ui.explore.map(); const p = m.latLngToContainerPoint([la, ln]); return p; }, [lat, lng]);
    await page.mouse.click(box.x + target.x, box.y + target.y);
    await page.waitForFunction(() => document.getElementById("exAnalysis").textContent.length > 50);
  };
  await clickAt(...P.bkk1);
  const panel = await page.locator("#exAnalysis").textContent();
  ok(await page.locator(".ex-factor").count() === 5, "analysis shows all five factors");
  ok(/residents within 1000 m/.test(panel) && /mapped/.test(panel), "factor evidence cites real counts");
  ok(/Boeng Keng Kang khan/.test(panel), "khan is identified from boundaries");
  ok(await page.locator("#exAnalysis .prov-open").count() >= 5 && await page.locator("#exAnalysis .prov-calculated").count() >= 1, "factors tagged Open data; score tagged Calculated");
  ok(/not a probability of success/i.test(panel), "score is labelled a suitability score, not a probability");
  const score1 = Number(await page.locator(".ex-score strong").textContent());
  ok(score1 > 50 && score1 <= 100, "BKK1 scores sensibly: " + score1);
  ok(await page.locator(".ex-check").count() === 2 && await page.locator(".ex-check.ok").count() >= 1, "requirements are checked against real data");
  ok(await page.locator("#exAnalysis .ex-banner.ok").count() === 1, "meets must-haves banner shown");
  ok(await page.locator("#exploreMap .ex-dot").count() > 10, "competitors / customer magnets are drawn on the map");
  await shot("c1-analysis");

  // ---- 3. radius changes the evidence; edge of city scores lower
  await page.locator("#exRadius").selectOption("500");
  await page.waitForFunction(() => /within 500 m/.test(document.getElementById("exAnalysis").textContent));
  ok(true, "radius change re-analyses at 500 m");
  await page.locator("#exRadius").selectOption("1000");
  await clickAt(...P.senSok);
  const score2 = Number(await page.locator(".ex-score strong").textContent());
  ok(score2 < score1 - 10, `outer Sen Sok (${score2}) scores below central BKK1 (${score1})`);
  ok(await page.locator("#exAnalysis .ex-banner.bad").count() === 1, "outside the must-have khans => flagged as failing");

  // ---- 4. search
  await page.locator("#exSearch").fill("Toul Kork");
  await page.waitForSelector("#exResults button");
  ok(/khan/i.test(await page.locator("#exResults button").first().textContent()), "search finds the khan");
  await page.locator("#exResults button").first().click();
  await page.waitForFunction(() => /Toul Kork/.test(document.getElementById("exTitle") ? document.getElementById("exTitle").textContent : ""));
  ok(true, "choosing a search result analyses it");
  await page.locator("#exSearch").fill("11.5528, 104.9255");
  ok(await page.locator("#exResults button").count() === 1, "pasting lat,lng offers a direct analysis");

  // ---- 5. save sites (validation, duplicates)
  await clickAt(...P.bkk1);
  await page.locator("#exSName").fill("");
  await page.locator("#exSaveForm button[type=submit]").click();
  ok(/name/i.test(await page.locator("#exSErr").textContent()), "saving needs a name");
  await page.locator("#exSName").fill("BKK1 corner");
  await page.locator("#exSRent").fill("2200"); await page.locator("#exSArea").fill("90");
  await page.locator("#exSaveForm button[type=submit]").click();
  await page.waitForFunction(() => /Saved as/.test(document.getElementById("exAnalysis").textContent));
  ok(await page.evaluate(() => US.sites.list().length) === 1, "site saved");
  await clickAt(P.bkk1[0] + 0.0001, P.bkk1[1]);
  ok(/Saved as/.test(await page.locator("#exAnalysis").textContent()), "clicking an already-saved point recognises it (no duplicate)");
  for (const [name, p, rent] of [["Toul Kork block", P.tk, 1800], ["Russian Market shophouse", P.ttp, 3100], ["Riverside unit", P.riverside, 2400]]) {
    await clickAt(...p);
    await page.locator("#exSName").fill(name); await page.locator("#exSRent").fill(String(rent));
    await page.locator("#exSaveForm button[type=submit]").click();
    await page.waitForFunction(() => /Saved as/.test(document.getElementById("exAnalysis").textContent));
  }
  ok(await page.evaluate(() => US.sites.list().length) === 4, "four sites saved");
  ok((await page.locator("#navSavedCount").textContent()) === "4", "nav badge counts saved sites");
  ok(await page.locator("#exploreMap .us-marker.saved").count() === 4, "saved sites appear as map markers");
  await shot("c2-explore-saved");

  // ---- 6. saved view: edit, verdicts, pros/cons, decision needs a reason
  await go("saved");
  ok(await page.locator(".sv-card").count() === 4, "saved view lists four cards");
  const russian = () => page.locator(".sv-card", { hasText: "Russian Market shophouse" });
  ok(/Over budget/.test(await russian().textContent()), "price above the range is flagged: over budget");
  ok(/Within budget/.test(await page.locator(".sv-card", { hasText: "BKK1 corner" }).textContent()), "price inside the range is within budget");
  ok(/No size/.test(await page.locator(".sv-card", { hasText: "Riverside unit" }).textContent()), "missing size shows as such");
  await russian().locator("[data-field=rent]").fill("2300");
  await russian().locator("[data-field=rent]").dispatchEvent("change");
  await page.waitForFunction(() => { const c = [...document.querySelectorAll(".sv-card")].find((x) => /Russian Market/.test(x.textContent)); return c && /Within budget/.test(c.textContent); });
  ok(true, "editing the price updates the verdict");
  await russian().locator("[data-newpt=pro]").fill("Next to the busiest market");
  await russian().locator("[data-addpt=pro]").click();
  await russian().locator("[data-newpt=con]").fill("Narrow, congested lanes");
  await russian().locator("[data-addpt=con]").click();
  ok(await russian().locator(".sv-pts.pro li").count() === 1 && await russian().locator(".sv-pts.con li").count() === 1, "pros and cons recorded");
  await russian().locator("[data-decide=rejected]").click();
  ok(await page.evaluate(() => US.sites.list().filter((s) => s.decision.outcome === "rejected").length) === 0, "rejecting without a reason is refused");
  await russian().locator("[data-reason]").fill("Congestion would hurt delivery orders");
  await russian().locator("[data-decide=rejected]").click();
  ok(await page.evaluate(() => US.sites.list().filter((s) => s.decision.outcome === "rejected" && /Congestion/.test(s.decision.reason)).length) === 1, "decision with a reason is recorded");
  await page.locator("#svStatus").selectOption("rejected");
  ok(await page.locator(".sv-card").count() === 1, "status filter works");
  await page.locator("#svStatus").selectOption("all");
  await shot("c3-saved");

  // ---- 7. compare
  await page.locator(".sv-card", { hasText: "BKK1 corner" }).locator("[data-cmp]").check();
  await go("compare");
  ok(/Select at least 2/.test(await page.locator("#compareRoot").textContent()), "one site is not a comparison");
  await page.locator("[data-pick]", { hasText: "Toul Kork block" }).click();
  ok(await page.locator(".cmp-table").count() === 1 && await page.locator(".cmp-table thead th").count() === 3, "two sites => table with two columns");
  await page.locator("[data-pick]", { hasText: "Russian Market shophouse" }).click();
  await page.locator("[data-pick]", { hasText: "Riverside unit" }).click();
  ok(await page.locator(".cmp-table thead th").count() === 5, "four sites compared");
  const txt = await page.locator(".cmp-table").textContent();
  ok(/Calculated/.test(txt) && /Open data/.test(txt) && /Yours/.test(txt), "table is grouped by data class");
  ok(await page.locator("td.best").count() >= 5, "best value per row is highlighted");
  ok(/Narrow, congested lanes/.test(txt) && /Congestion would hurt delivery/.test(txt), "pros, cons and decision reasons appear");
  ok(/Pros/.test(txt) && /Cons/.test(txt) && /Decision/.test(txt) && /Budget fit/.test(txt), "decision rows present");
  await shot("c4-compare");
  await page.evaluate(() => { const b = US.business.list()[0]; US.sites.create({ businessId: b.id, name: "Fifth", lat: 11.5700, lng: 104.9200 }); });
  await page.reload(); await ready(); await hideWelcome(); await go("compare");
  await page.locator("[data-pick]", { hasText: "Fifth" }).click();
  ok(await page.locator(".cmp-table thead th").count() === 5, "the fifth site is refused (max 4)");
  ok((await page.locator("#navCompareCount").textContent()) === "4", "compare badge shows 4");
  await page.locator("[data-unpick]").first().click();
  ok(await page.locator(".cmp-table thead th").count() === 4, "removing a column works");
  const copied = await page.evaluate(() => { const b = US.business.list()[0]; return US.sites.brief(US.sites.getCompare(b.id).map(US.sites.get), b); });
  ok(/not a probability of success/.test(copied) && /Pros:/.test(copied), "decision brief carries the caveat and the reasoning");

  // ---- 8. dock + dashboard reflect the real data
  await go("overview");
  ok(await page.locator("#compareDock.visible .dock-chip").count() === 3, "compare dock lists the real compare set");
  ok(await page.locator("#dashSites .ex-saved li").count() === 3 && /5 saved/.test(await page.locator("#dashSites").textContent()), "dashboard summarises the shortlist");
  await shot("c5-dashboard");

  // ---- 9. persistence and isolation
  await page.reload(); await ready();
  ok(await page.evaluate(() => US.sites.list().length) === 5, "sites survive a reload");
  await asUser("d@example.com", "Dee");
  ok(await page.evaluate(() => US.sites.list().length) === 0 && await page.evaluate(() => US.business.list().length) === 0, "another account sees no sites");

  ok(real().length === 0, "no JavaScript errors: " + JSON.stringify(real()));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
