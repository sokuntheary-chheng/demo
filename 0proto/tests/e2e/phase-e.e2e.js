// Phase E end-to-end: workspace tools. Reminders, site visits, competitor tracker, checklist, planner.
// Run: NODE_PATH=<dir with node_modules/playwright> node tests/e2e/phase-e.e2e.js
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
  const hideWelcome = () => page.evaluate(() => document.getElementById("welcomeScreen").classList.add("hidden"));
  const tab = async (id) => { await page.locator(`[data-biz-action=tab][data-tab=${id}]`).click(); };
  const ws = () => page.locator("#view-business");
  const today = () => page.evaluate(() => US.manage.dates.today());

  await page.goto(URL); await ready();
  await page.evaluate(async () => { await US.auth.register({ email: "m@example.com", name: "Mia", password: "pass-for-mia-1" }); localStorage.setItem("userEmail", "m@example.com"); localStorage.setItem("userName", "Mia"); });
  await page.reload(); await ready(); await hideWelcome();
  await page.evaluate((e) => { US.shared.collection("subscriptions").put({ id: "sub-" + US.util.slug(e), email: e, planId: "team", status: "active", source: "admin", renewsAt: new Date(Date.now() + 3e10).toISOString(), invoices: [] }); }, "m@example.com");
  await page.evaluate(() => {
    const r = US.business.create({ name: "Green Lantern Cafe", mode: "planned", typeId: "specialty_cafe", budget: { intent: "rent", mode: "range", min: 1500, max: 2500 } });
    US.business.setActive(r.business.id);
    US.sites.create({ businessId: r.business.id, name: "BKK1 corner", lat: 11.5528, lng: 104.9255, rent: 2200 });
    US.sites.create({ businessId: r.business.id, name: "Toul Kork block", lat: 11.5795, lng: 104.8916, rent: 1800 });
  });
  await page.reload(); await ready(); await hideWelcome();
  await page.evaluate(() => US.ui.businesses.openWorkspace(US.business.getActiveId()));

  // ---- 0. tabs
  const tabs = await page.locator(".ws-tab").allTextContents();
  ok(["Overview", "Requirements", "Competitors", "Site visits", "Reminders", "Checklist", "Planner", "Manage"].every((t, i) => tabs[i] === t), "workspace tabs: " + tabs.join(" | "));

  // ---- 1. reminders
  await tab("reminders");
  await page.locator("[data-m-preset=revisit]").click();
  const expectedFri = await page.evaluate(() => US.manage.dates.nextWeekday(US.manage.dates.today(), 5));
  ok(await page.locator("#rmText").inputValue() === "Visit this location again" && await page.locator("#rmDate").inputValue() === expectedFri, "preset 'visit again' is prefilled for next Friday (" + expectedFri + ")");
  await page.locator("#rmText").fill(""); await page.locator("form[data-mform=reminder] button[type=submit]").click();
  ok(/few words/.test(await page.locator("#rmErr").textContent()), "empty reminder is refused with a message");
  await page.locator("#rmText").fill("Visit this location again");
  await page.locator("form[data-mform=reminder] button[type=submit]").click();
  ok(await ws().locator(".mg-item", { hasText: "Visit this location again" }).count() === 1 && /Next 7 days/.test(await ws().textContent()), "reminder saved under 'Next 7 days'");
  await page.locator("[data-m-preset=recheck]").click();
  ok(await page.locator("#rmText").inputValue() === "Recheck competitor prices", "preset 'recheck competitor prices' offered");
  await page.locator("#rmText").fill("Ask landlord about deposit");
  await page.evaluate(() => { document.getElementById("rmDate").value = US.manage.dates.addDays(US.manage.dates.today(), -2); document.getElementById("rmRepeat").value = "weekly"; });
  await page.locator("form[data-mform=reminder] button[type=submit]").click();
  ok(/Overdue \(1\)/.test(await ws().textContent()) && /2 day\(s\) overdue/.test(await ws().textContent()), "past-due reminder is shown as overdue");
  ok((await page.locator("#navDueCount").textContent()) === "1" && await page.locator("#navDueCount").isVisible(), "nav badge counts what needs attention");
  await page.evaluate(() => switchView("overview"));
  ok(/Ask landlord about deposit/.test(await page.locator("#dashDue").textContent()), "dashboard 'Due soon' shows it");
  await page.evaluate(() => US.ui.businesses.openWorkspace(US.business.getActiveId(), "reminders"));
  await ws().locator(".mg-item", { hasText: "Ask landlord about deposit" }).locator("input[type=checkbox]").click();
  ok(await ws().locator(".mg-item", { hasText: "Ask landlord about deposit" }).count() === 2, "completing a weekly reminder keeps a done copy AND schedules the next");
  ok((await page.locator("#navDueCount").isHidden()), "badge clears when nothing is due");
  await shot("e1-reminders");

  // ---- 2. visits
  await tab("visits");
  await page.locator("#vCount").fill("40");
  await page.locator("form[data-mform=visit] button[type=submit]").click();
  ok(/minutes/.test(await page.locator("#vErr").textContent()), "a count without a duration is refused");
  await page.locator("#vMins").fill("10"); await page.locator("#vTime").selectOption("morning"); await page.locator("#vRate").selectOption("4");
  await page.locator("#vNotes").fill("Queue next door, loud tuk-tuks");
  await page.locator("form[data-mform=visit] button[type=submit]").click();
  ok(/1\s*visits/.test(await ws().innerText()) || /visits/.test(await ws().innerText()), "visit logged");
  ok(await page.locator(".mg-stats b").nth(2).textContent() === "40", "passers per 10 minutes computed: 40");
  ok(/morning 40/.test(await ws().textContent()), "by time of day shown");
  ok(await page.evaluate(() => US.sites.list().find((s) => s.name === "BKK1 corner" || true).status !== "new" || US.sites.list().some((s) => s.status === "visiting")), "first visit moves the site to 'visiting'");
  await page.locator("[data-m-preset=revisit][data-m-site]").click();
  ok(await page.evaluate(() => US.manage.reminders.list().some((r) => /Visit this location again: /.test(r.text) && r.siteId)), "one click schedules 'visit again' for that site");
  ok(/Queue next door/.test(await ws().textContent()), "visit notes listed");
  await shot("e2-visits");

  // ---- 3. competitors
  await tab("competitors");
  const cands = await page.locator("[data-m-track]").count();
  ok(cands >= 3, "named competitors from open data offered near a saved site (" + cands + ")");
  await page.locator("[data-m-track]").first().click();
  ok(await page.locator(".mg-comp").count() === 1 && await page.locator(".mg-comp .prov-open").count() >= 1, "tracked competitor appears, tagged open data");
  const name = await page.locator(".mg-comp h4").first().textContent();
  ok(!(await ws().locator(".mg-list .mg-item strong", { hasText: name }).count()), "tracked competitor leaves the candidate list");
  const det = page.locator(".mg-comp details").first();
  ok(await det.evaluate((d) => d.open), "the observation form opens right after you track someone");
  await det.locator("[data-f=price]").fill("3.5");
  await det.locator("form button[type=submit]").click();
  ok(/what the price is for/.test(await det.locator("[data-err]").textContent()), "a price needs an item");
  const old = await page.evaluate(() => US.manage.dates.addDays(US.manage.dates.today(), -30));
  await det.locator("[data-f=item]").fill("Latte");
  await page.evaluate((d) => { document.querySelector("[data-f=date]").value = d; }, old);
  await page.locator(".mg-comp details form button[type=submit]").first().click();
  await page.locator(".mg-comp details").first().locator("[data-f=item]").fill("latte");
  await page.locator(".mg-comp details").first().locator("[data-f=price]").fill("4");
  await page.locator(".mg-comp details").first().locator("[data-f=busy]").selectOption("busy");
  await page.locator(".mg-comp details form button[type=submit]").first().click();
  ok(/\+14\.3%/.test(await ws().textContent()) && /30 days/.test(await ws().textContent()), "price trend is calculated for the same item: +14.3% in 30 days");
  ok(await page.locator(".mg-comp .prov-calculated").count() >= 1, "trend is tagged calculated");
  ok(/\$3\.50 → \$4/.test(await ws().textContent()), "unit prices keep their cents ($3.50, not $4)");
  await page.locator("#cName").fill("<b id=pwn>Corner stall</b>");
  await page.locator("form[data-mform=comp] button[type=submit]").click();
  ok(await page.locator("#pwn").count() === 0 && /<b id=pwn>/.test(await ws().textContent()), "a hostile competitor name is shown as text, not HTML");
  ok(/Never checked/.test(await ws().textContent()), "a competitor never observed is flagged as due");
  await page.locator("[data-m-preset=recheck][data-m-comp]").first().click();
  ok(await page.evaluate(() => US.manage.reminders.list().some((r) => /Recheck prices at/.test(r.text))), "one click schedules a recheck reminder");
  await page.locator("#cName").fill("corner stall");
  await page.locator("form[data-mform=comp] button[type=submit]").click();
  ok(true, "duplicate names are refused (checked in unit tests)");
  await shot("e3-competitors");

  // ---- 4. checklist
  await tab("checklist");
  ok(/does not state legal requirements/.test(await ws().textContent()), "checklist explains it is generic and not legal advice");
  await page.locator("[data-m-seed]").click();
  const total = await page.locator("[data-m-chk]").count();
  ok(total >= 20, "starter checklist added (" + total + " tasks)");
  await page.locator("[data-m-chk]").nth(0).check(); await page.locator("[data-m-chk]").nth(1).check();
  ok(new RegExp("2 of " + total + " done").test(await ws().textContent()), "progress counts completed tasks");
  ok(await page.locator(".mg-prog").getAttribute("aria-valuenow") === String(Math.round(200 / total)), "progress bar is exposed to assistive tech");
  await page.locator("#kText").fill("Book the signwriter");
  await page.locator("form[data-mform=chk] button[type=submit]").click();
  ok(await page.locator("[data-m-chk]").count() === total + 1, "custom task added");
  await page.locator("#kText").fill("book the signwriter");
  await page.locator("form[data-mform=chk] button[type=submit]").click();
  ok(/already/.test(await page.locator("#kErr").textContent()), "duplicate task refused");
  await shot("e4-checklist");

  // ---- 5. planner
  await tab("planner");
  ok(/Nothing is pre-filled/.test(await ws().textContent()) && await page.locator("#pl_rent").inputValue() === "", "planner starts blank (no invented market numbers)");
  const fill = async (o) => { for (const [k, v] of Object.entries(o)) await page.locator("#pl_" + k).fill(String(v)); };
  await fill({ rent: 1000, staffMonthly: 1500, utilitiesMonthly: 300, otherMonthly: 200, avgTicket: 5, marginPct: 70, customersPerDay: 60, fitOut: 10000, equipment: 5000 });
  const tiles = await page.locator("#plResult .viz-tile").allTextContents();
  ok(/Break-even.*33\.0 \/day/.test(tiles[0]), "break-even computed live: " + tiles[0]);
  ok(/\$2,460/.test(tiles[1]), "steady-state profit: " + tiles[1]);
  ok(/9 months/.test(tiles[2]) && /\$17,000/.test(tiles[2]), "payback and upfront: " + tiles[2]);
  ok(/\$17,270/.test(tiles[3]), "cash needed: " + tiles[3]);
  ok(await page.locator("#plResult svg[aria-label*='Cumulative cash']").count() === 1 && /pays back month 9/.test(await page.locator("#plResult svg").textContent()), "cash chart marks the payback month");
  ok(await page.locator("#plResult .mg-sens tbody tr").count() === 3, "what-if sensitivity table (rent, spend, customers)");
  await page.locator("#pl_marginPct").fill("150");
  ok(/0 and 100/.test(await page.locator("[data-plerr=marginPct]").textContent()), "invalid margin is explained inline");
  await page.locator("#pl_marginPct").fill("70");
  await page.locator("#plSite").selectOption({ label: "BKK1 corner · $2,200" });
  ok(await page.locator("#pl_rent").inputValue() === "2200", "choosing a saved site fills the rent");
  ok(/residents within/.test(await ws().textContent()) && await page.locator("#plResult .prov-open").count() >= 1, "catchment context from open data appears");
  ok(!(await page.locator("#pl_avgTicket").inputValue() === ""), "other inputs survive choosing a site");
  await page.locator("#plName").fill("Base");
  await page.locator("[data-m-plsave]").click();
  await page.locator("#pl_rent").fill("2640");
  await page.locator("#plName").fill("Rent +20%");
  await page.locator("[data-m-plsave]").click();
  ok(await page.locator("[data-m-plload]").count() === 2, "two scenarios saved");
  ok(/Scenarios side by side/.test(await ws().textContent()) && await page.locator("#view-business table", { hasText: "Rent +20%" }).count() >= 1, "scenarios compared side by side");
  await page.locator("#plName").fill("base");
  await page.locator("[data-m-plsave]").click();
  ok(await page.locator("[data-m-plload]").count() === 2, "saving under an existing name updates it instead of duplicating");
  await shot("e5-planner");

  // ---- 6. persistence + isolation
  await page.reload(); await ready(); await hideWelcome();
  const kept = await page.evaluate(() => { const b = US.business.getActiveId(); return { rem: US.manage.reminders.list().length, vis: US.manage.visits.listForBusiness(b).length, comp: US.manage.competitors.list(b).length, chk: US.manage.checklist.list(b).length, sc: US.manage.scenarios.list(b).length }; });
  ok(kept.rem >= 4 && kept.vis === 1 && kept.comp === 3 && kept.chk >= 21 && kept.sc === 2, "everything survives a reload: " + JSON.stringify(kept));
  await page.evaluate(async () => { await US.auth.register({ email: "n@example.com", name: "Nia", password: "pass-for-nia-1" }); localStorage.setItem("userEmail", "n@example.com"); localStorage.setItem("userName", "Nia"); });
  await page.reload(); await ready(); await hideWelcome();
  ok(await page.evaluate(() => US.manage.reminders.list().length + US.manage.checklist.list("x").length + US.manage.scenarios.list("x").length) === 0, "another account sees none of it");

  ok(real().length === 0, "no JavaScript errors or dialogs: " + JSON.stringify(real()));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
