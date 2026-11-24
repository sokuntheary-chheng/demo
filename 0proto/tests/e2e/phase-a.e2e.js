// Phase A browser check. Run: npm i playwright && npx playwright install chromium, then `node tests/e2e/phase-a.e2e.js`
// Phase A end-to-end check against the real page (file://).
const { chromium } = require("playwright");
const path = require("path"), os = require("os");
const URL = require("url").pathToFileURL(path.resolve(__dirname, "..", "..", "index.html")).href;
const TMP = os.tmpdir();
let failures = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failures++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1344, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  // external CDNs (fonts/leaflet/tiles/unsplash) may be offline in CI: ignore network errors only
  const real = () => errors.filter((e) => !/Failed to load resource|net::ERR|ERR_INTERNET|unpkg|googleapis|gstatic|unsplash|cartocdn/i.test(e));

  // --- seed legacy (pre-namespace) data once, as an upgrading user would have ---
  await ctx.addInitScript(() => {
    if (!localStorage.getItem("__seeded")) {
      localStorage.setItem("__seeded", "1");
      localStorage.setItem("userEmail", "legacy@example.com");
      localStorage.setItem("userName", "Legacy");
      localStorage.setItem("urbanSavedIds", JSON.stringify(["bkk1-st282"]));
      localStorage.setItem("userBusinesses", JSON.stringify([{ id: "biz-legacy", name: "Legacy Café", concept: "Specialty Café", maxBudget: 2500, trafficWeight: 4, lowCompWeight: 3, parkingNeed: "moderate", createdAt: "2026-01-01" }]));
    }
  });

  await page.goto(URL);
  await page.waitForFunction(() => window.US && window.US.boot && window.US.boot.ready, null, { timeout: 15000 });

  // 1. foundation + open data in the real page
  const info = await page.evaluate(() => ({
    status: US.open.status().map((s) => [s.id, s.loaded]),
    pop: Math.round(US.open.populationWithin(11.5528, 104.9255, 1000)),
    cafes: US.open.countWithin(11.5528, 104.9255, 500, ["cafe"]),
    khan: US.open.khanAt(11.5528, 104.9255).name,
    failures: US.boot.open.failures,
  }));
  ok(info.status.every(([, l]) => l), "all 5 open datasets load in the browser: " + JSON.stringify(info.status.map((s) => s[0])));
  ok(info.failures.length === 0, "no dataset load failures");
  ok(info.pop > 50000 && info.pop < 90000, "population within 1 km of BKK1 = " + info.pop);
  ok(info.cafes > 0, "cafés within 500 m of BKK1 = " + info.cafes);
  ok(info.khan === "Boeng Keng Kang", "khanAt BKK1 = " + info.khan);

  // 2. legacy migration into the legacy user's namespace
  const mig = await page.evaluate(() => ({
    oldKey: localStorage.getItem("urbanSavedIds"),
    ns: localStorage.getItem("us:legacy@example.com:urbanSavedIds"),
    biz: localStorage.getItem("us:legacy@example.com:userBusinesses"),
    sessionKept: localStorage.getItem("userEmail"),
  }));
  ok(mig.oldKey === null, "legacy global key removed");
  ok(mig.ns === '["bkk1-st282"]', "legacy shortlist moved into the user's namespace");
  ok(/Legacy Café/.test(mig.biz || ""), "legacy business moved");
  ok(mig.sessionKept === "legacy@example.com", "session identity untouched");
  ok(await page.locator("#authModal").isHidden(), "restored session: auth modal hidden");

  // 3. sign out -> reload -> sign-in dialog, no user chip data
  await page.locator("#signOutBtn").click();
  await page.waitForFunction(() => window.US && window.US.boot && !document.getElementById("authModal").classList.contains("hidden"), null, { timeout: 15000 });
  ok(await page.evaluate(() => localStorage.getItem("userEmail")) === null, "sign out clears session identity");
  ok(await page.evaluate(() => !!localStorage.getItem("us:legacy@example.com:urbanSavedIds")), "sign out keeps the user's own data");
  ok(await page.locator("#authModal").isVisible(), "sign-in dialog shown after sign out");

  // 4. a different user sees none of the first user's data
  await page.evaluate(() => US.auth.register({ email: "second@example.com", name: "Second", password: "second-pass-1" }));
  await page.locator("#authEmail").fill("second@example.com");
  await page.locator("#authPassword").fill("second-pass-1");
  await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => window.US && window.US.boot && localStorage.getItem("userEmail") === "second@example.com" && !document.getElementById("welcomeScreen").classList.contains("hidden"), null, { timeout: 15000 });
  const second = await page.evaluate(() => ({
    saved: localStorage.getItem("us:second@example.com:urbanSavedIds"),
    biz: localStorage.getItem("us:second@example.com:userBusinesses") || "",
    leak: Object.keys(localStorage).filter((k) => k.startsWith("us:second@example.com:") && /Legacy|bkk1-st282/.test(localStorage.getItem(k) || "")),
    navSaved: (document.getElementById("navSavedCount") || {}).textContent,
  }));
  ok(second.leak.length === 0, "second user's namespace has no data from the first user: " + JSON.stringify(second.leak));
  ok(!/Legacy/.test(second.biz), "second user does not inherit 'Legacy Café'");
  ok(await page.locator("#welcomeScreen").isVisible(), "welcome screen shown after sign-in");

  // 5. identity switch back restores the first user's data
  await page.evaluate(() => { document.getElementById("signOutBtn").click(); });
  await page.waitForFunction(() => localStorage.getItem("userEmail") === null && !document.getElementById("authModal").classList.contains("hidden"), null, { timeout: 15000 });
  await page.locator("#authEmail").fill("legacy@example.com");
  await page.locator("#authPassword").fill("legacy-pass-1");   // first sign-in of a legacy account sets its password
  await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => localStorage.getItem("userEmail") === "legacy@example.com" && !document.getElementById("welcomeScreen").classList.contains("hidden"), null, { timeout: 15000 });
  ok(/Legacy Café/.test(await page.evaluate(() => localStorage.getItem("us:legacy@example.com:userBusinesses"))), "signing back in finds the first user's data intact");

  // 6. every primary view still renders without errors
  await page.evaluate(() => { document.getElementById("welcomeScreen").classList.add("hidden"); });
  for (const v of ["overview", "explore", "compare", "saved", "copilot", "analytics", "settings", "ideas", "listings", "plans"]) {
    await page.evaluate((view) => document.querySelector(`.nav-item[data-nav="${view}"]`).click(), v);
    const visible = await page.evaluate(() => Array.from(document.querySelectorAll(".app-view")).filter((s) => !s.classList.contains("hidden")).map((s) => s.id));
    ok(visible.length === 1 && visible[0] === "view-" + v, `view ${v} renders alone (${visible.join(",")})`);
  }

  // 7. Settings panels: open datasets + export/import
  await page.evaluate(() => document.querySelector('.nav-item[data-nav="settings"]').click());
  await page.locator('[data-stab="data"]').click();
  const ds = await page.evaluate(() => ({
    rows: document.querySelectorAll("#openDatasetList .ds-row").length,
    badges: document.querySelectorAll("#openDatasetList .prov-open").length,
    thin: (document.querySelector("#openDatasetList .ds-thin") || {}).textContent || "",
    text: document.getElementById("openDatasetList").textContent,
  }));
  ok(ds.rows === 5 && ds.badges === 5, "5 dataset rows, each with an Open-data badge (" + ds.rows + "/" + ds.badges + ")");
  ok(/9,351 places/.test(ds.text) && /ODbL/.test(ds.text) && /CC BY 4.0/.test(ds.text), "dataset rows show counts and licences");
  ok(/Co-working/.test(ds.thin), "thinly mapped categories are disclosed: " + ds.thin.slice(0, 90));
  await page.screenshot({ path: path.join(TMP, "us-shot-settings-data.png"), fullPage: false });

  await page.locator('[data-stab="account"]').click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#exportDataBtn").click()]);
  const fs = require("fs"); const fp = await dl.path();
  const dump = JSON.parse(fs.readFileSync(fp, "utf8"));
  ok(dump.app === "urbanscope" && dump.user === "legacy@example.com" && /Legacy Café/.test(dump.data.userBusinesses), "export downloads this user's data only: " + dl.suggestedFilename());
  ok(!Object.keys(dump.data).some((k) => k === "userEmail"), "export never contains the session identity");
  await page.screenshot({ path: path.join(TMP, "us-shot-settings-account.png"), fullPage: false });

  // import into a fresh account
  const sample = path.join(TMP, "us-export-sample.json"); fs.writeFileSync(sample, JSON.stringify(dump));
  await page.evaluate(() => document.getElementById("signOutBtn").click());
  await page.waitForFunction(() => localStorage.getItem("userEmail") === null && !document.getElementById("authModal").classList.contains("hidden"), null, { timeout: 15000 });
  await page.evaluate(() => US.auth.register({ email: "importer@example.com", name: "Importer", password: "importer-pass-1" }));
  await page.locator("#authEmail").fill("importer@example.com");
  await page.locator("#authPassword").fill("importer-pass-1");
  await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => localStorage.getItem("userEmail") === "importer@example.com" && !document.getElementById("welcomeScreen").classList.contains("hidden"), null, { timeout: 15000 });
  await page.evaluate(() => { document.getElementById("welcomeScreen").classList.add("hidden"); document.querySelector('.nav-item[data-nav="settings"]').click(); });
  await page.locator("#importReplace").check();
  await page.locator("#importDataInput").setInputFiles(sample);
  await page.waitForFunction(() => /Legacy Café/.test(localStorage.getItem("us:importer@example.com:userBusinesses") || ""), null, { timeout: 15000 });
  ok(true, "import wrote the exported businesses into the importing account");
  await page.setInputFiles("#importDataInput", []).catch(() => {});
  await page.waitForTimeout(1200);
  const bad = await page.evaluate(() => { const r = US.storage.importAll({ app: "x", data: {} }); return r.ok; });
  ok(bad === false, "foreign files are rejected");

  ok(real().length === 0, "no JavaScript errors: " + JSON.stringify(real()));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
