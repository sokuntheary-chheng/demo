// Phase F end-to-end: plans & entitlements, demo checkout, listings + moderation, admin console, reports.
// Run: NODE_PATH=<dir with node_modules/playwright> node tests/e2e/phase-f.e2e.js
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const URL = "file:///" + path.resolve(__dirname, "../../index.html").replace(/\\/g, "/");
const SHOTS = process.env.SHOTS || "";
let failures = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failures++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1344, height: 1000 }, acceptDownloads: true });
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
  const switchTo = async (email, name) => {
    await page.evaluate(([e, n]) => { localStorage.setItem("userEmail", e); localStorage.setItem("userName", n); }, [email, name]);
    await page.reload(); await ready(); await hideWelcome();
  };
  const modalText = () => page.locator("#usModal").textContent();
  const makeBiz = (name, extra = "") => page.evaluate(([n]) => { const r = US.business.create({ name: n, mode: "planned", typeId: "specialty_cafe", budget: { intent: "rent", mode: "range", min: 1500, max: 2500 } }); US.business.setActive(r.business.id); return r.ok; }, [name]);
  const mkSite = (name, lat, lng, rent) => page.evaluate(([n, la, ln, r]) => { const b = US.business.list()[0]; return US.sites.create({ businessId: b.id, name: n, lat: la, lng: ln, rent: r }).ok; }, [name, lat, lng, rent]);

  await page.goto(URL); await ready();
  await asUser("fox@example.com", "Fox");          // first account in this browser => super admin

  // ---- 1. roles and the user chip
  ok(await page.evaluate(() => US.roles.get("fox@example.com")) === "super_admin", "the first account is the super admin");
  ok(await page.locator('.nav-item[data-nav="admin"]').isVisible(), "super admin sees the Admin nav item");
  ok(/Super admin · Free plan/.test(await page.locator(".user-chip .user-role").textContent()), "chip shows role and plan: " + (await page.locator(".user-chip .user-role").textContent()));

  // ---- 2. free-plan limits -> upgrade prompt -> plans page
  ok(await makeBiz("Green Lantern Cafe"), "first business allowed on Free");
  await page.reload(); await ready(); await hideWelcome();
  await page.evaluate(() => openWizard());
  ok(await page.locator("#usModal").isVisible() && /Free includes 1 business/.test(await modalText()), "second business is blocked with a reason: " + (await modalText()).slice(0, 90).replace(/\s+/g, " "));
  ok(/Demo billing/.test(await modalText()) && /Pro is \$19/.test(await modalText()), "the prompt names the upgrade and says it is a demo");
  ok(await page.locator("#onboardingModal").isHidden(), "wizard did not open");
  await page.locator("[data-us-plans]").click();
  ok(await page.locator("#view-plans").isVisible() && await page.locator(".pl-card").count() === 3, "'See plans' opens Plans & billing with 3 plans");
  ok(/Demo billing/.test(await page.locator("#plansRoot").textContent()) && /1 \/ 1/.test(await page.locator(".pl-meter").first().textContent()), "demo banner and usage meter (1 / 1) shown");
  await shot("f1-plans");

  // ---- 3. demo checkout
  await page.locator("[data-pl-buy=pro]").click();
  ok(/Demo checkout/.test(await modalText()) && /Never enter a real card/.test(await modalText()), "checkout is clearly a demo");
  await page.locator("#ckNum").fill("5555 5555 5555 4444"); await page.locator("#ckExp").fill("12/39"); await page.locator("#ckCvc").fill("123");
  await page.locator("[data-ck-pay]").click();
  ok(/Use the test card/.test(await page.locator("[data-ckerr=number]").textContent()), "a real-looking card is refused");
  ok(await page.evaluate(() => US.plans.current().plan.id) === "free", "nothing was subscribed");
  await page.locator("[data-ck-fill]").click();
  await page.locator("[data-ck-pay]").click();
  await page.waitForFunction(() => document.getElementById("usModal").classList.contains("hidden"));
  ok(await page.evaluate(() => US.plans.current().plan.id) === "pro" && /Pro plan/.test(await page.locator(".user-chip .user-role").textContent()), "upgraded to Pro (demo); chip updated");
  ok(/No money was taken/.test(await page.locator("#plansRoot").textContent()) && /card ending 4242/.test(await page.locator("#plansRoot").textContent()), "invoice says no money was taken; only last 4 shown");
  const stored = await page.evaluate(() => JSON.stringify(Object.values(localStorage)));
  ok(!stored.includes("4242424242424242") && !stored.includes("4242 4242 4242 4242") && !stored.includes("5555"), "no full card number is stored anywhere");
  await page.evaluate(() => openWizard());
  ok(await page.locator("#onboardingModal").isVisible(), "Pro lifts the business limit");
  await page.locator("#wzCancel").click();
  await page.locator("[data-pl-cancel]").click();
  await page.locator("#phase1ConfirmOk").click().catch(() => {});
  ok(/Cancelled\. You keep Pro until/.test(await page.locator("#plansRoot").textContent()), "cancelling keeps Pro until the period ends");
  await page.locator("[data-pl-resume]").click();
  ok(/renews/.test(await page.locator("#plansRoot").textContent()), "a cancelled plan can be resumed");

  // ---- 4. a free member hits the other limits
  await asUser("sam@example.com", "Sam");
  ok(await page.locator('.nav-item[data-nav="admin"]').isHidden(), "a normal member does not see Admin");
  await makeBiz("Sam Cafe");
  await page.reload(); await ready(); await hideWelcome();
  await mkSite("S1", 11.5528, 104.9255, 2000); await mkSite("S2", 11.5795, 104.8916, 1800); await mkSite("S3", 11.5388, 104.9154, 2200);
  await page.evaluate(() => { const b = US.business.list()[0]; US.sites.list(b.id).forEach((s) => US.sites.setCompare && 0); });
  await page.reload(); await ready(); await hideWelcome();
  await go("saved");
  const cmps = page.locator(".sv-card [data-cmp]");
  await cmps.nth(0).check(); await cmps.nth(1).check();
  await cmps.nth(2).click();
  ok(await page.locator("#usModal").isVisible() && /sites in a comparison/.test(await modalText()), "Free allows 2 sites in a comparison; the third prompts an upgrade");
  await page.locator("[data-us-close]").click();
  await go("explore"); await page.waitForFunction(() => US.ui.explore.map() !== null);
  await page.locator("#exGapBtn").click();
  ok(await page.locator("#usModal").isVisible() && /opportunity map/.test(await modalText()), "the opportunity map is a Pro feature");
  await page.locator("[data-us-close]").click();
  await go("saved"); await page.locator("[data-open-report]").click();
  ok(await page.locator("#usModal").isVisible() && /printable reports/.test(await modalText()), "reports are a Pro feature");
  await page.locator("[data-us-close]").click();
  await page.evaluate(() => { const b = US.business.list()[0]; US.sites.create({ businessId: b.id, name: "S4", lat: 11.57, lng: 104.92 }); US.sites.create({ businessId: b.id, name: "S5", lat: 11.56, lng: 104.93 }); });
  await go("explore");
  await page.evaluate(() => US.ui.explore.focusPoint(11.5300, 104.9000, "New spot"));
  await page.waitForSelector("#exSaveForm");
  await page.locator("#exSName").fill("Sixth site");
  await page.locator("#exSaveForm button[type=submit]").click();
  ok(await page.locator("#usModal").isVisible() && /saved sites/.test(await modalText()), "the sixth saved site is blocked on Free");
  await page.locator("[data-us-close]").click();

  // ---- 5. listings: post -> pending -> moderation
  await go("listings");
  await page.locator("[data-ls-tab=post]").first().click();
  await page.locator("#lsForm button[type=submit]").click();
  ok(await page.locator("[data-lserr=title]").textContent() !== "" && await page.locator("[data-lserr=price]").textContent() !== "" && await page.locator("[data-lserr=location]").textContent() !== "", "listing form names every missing field");
  await page.locator("#lsTitle").fill("<img src=x onerror=alert(1)> Corner shophouse");
  await page.locator("#lsPrice").fill("2100"); await page.locator("#lsArea").fill("80");
  await page.locator("#lsSearch").fill("11.5530, 104.9250");
  ok(await page.locator("#lsLat").inputValue() === "11.5530", "pasting lat,lng fills the location");
  await page.locator("#lsDesc").fill("Ground floor. Call +855 12 345 678"); await page.locator("#lsContact").fill("sam@example.com");
  await page.locator("#lsForm button[type=submit]").click();
  ok(/Pending review/.test(await page.locator("#listingsRoot").textContent()) && /Submitted\. An admin will review/.test(await page.locator("#listingsRoot").textContent()), "the listing is pending review");
  ok(await page.locator("#listingsRoot img").count() === 0, "a hostile title is escaped");
  await page.locator("[data-ls-tab=browse]").click();
  ok(/No approved listings yet/.test(await page.locator("#listingsRoot").textContent()), "pending listings are not public");

  await switchTo("fox@example.com", "Fox");
  ok(/\d/.test(await page.locator("#navAdminCount").textContent()) && await page.locator("#navAdminCount").isVisible(), "admin nav shows the review count");
  await go("admin");
  ok(await page.locator(".ls-card").count() === 1 && /contact details/.test(await page.locator("#adminRoot").textContent()), "queue shows the listing with calculated hints (contact in description)");
  ok(/not decisions/.test(await page.locator("#adminRoot").textContent()), "hints are labelled as not decisions");
  await page.locator("[data-ad-reject]").click();
  ok(await page.evaluate(() => US.listings.pending().length) === 1, "rejecting without a reason is refused");
  await page.locator("[data-ad-reason]").fill("Please remove the phone number from the description");
  await page.locator("[data-ad-reject]").click();
  await switchTo("sam@example.com", "Sam"); await go("listings"); await page.locator("[data-ls-tab=mine]").first().click();
  ok(/Rejected/.test(await page.locator("#listingsRoot").textContent()) && /remove the phone number/.test(await page.locator("#listingsRoot").textContent()), "the owner sees the rejection and the reason");
  await page.locator("[data-ls-edit]").click();
  await page.locator("#lsDesc").fill("Ground floor, tiled.");
  await page.locator("#lsForm button[type=submit]").click();
  ok(/Pending review/.test(await page.locator("#listingsRoot").textContent()), "editing resubmits for review");
  await switchTo("fox@example.com", "Fox"); await go("admin");
  await page.locator("[data-ad-approve]").click();
  ok(await page.evaluate(() => US.listings.approved().length) === 1, "admin approves");

  // ---- 6. another user browses, analyses, saves and reports
  await asUser("lee@example.com", "Lee"); await makeBiz("Lee Cafe"); await page.reload(); await ready(); await hideWelcome();
  await go("listings");
  ok(await page.locator(".ls-card").count() === 1 && /Unverified/.test(await page.locator("#listingsRoot").textContent()), "approved listing is visible to others, marked unverified");
  ok(/sam@example\.com/.test(await page.locator("#listingsRoot").textContent()), "contact is shown on approved listings");
  await page.locator("[data-ls-map]").click();
  await page.waitForSelector("#exAnalysis .ex-factor");
  ok(/Community listing, unverified/.test(await page.locator("#exAnalysis").textContent()) && await page.locator("#exSRent").inputValue() === "2100", "analysis shows the listing box; price pre-fills the save form");
  await page.locator("#exShowLs").check();
  ok(await page.locator("#exploreMap .us-marker.ls").count() >= 1, "community listings can be shown on the map");
  await go("listings");
  await page.locator("[data-ls-save]").click();
  ok(await page.evaluate(() => US.sites.list().some((s) => /unverified/.test(s.notes) && s.rent === 2100)), "'Save as site' turns a listing into a saved site with its price");
  await page.locator(".ls-report summary").click();
  await page.locator("[data-ls-report]").click();
  ok(await page.evaluate(() => US.listings.reported().length) === 1, "a listing can be reported");

  // ---- 7. admin: accounts, roles, grants, audit
  await switchTo("fox@example.com", "Fox"); await go("admin");
  await page.locator("[data-ad-tab=reports]").click();
  const repCount = await page.locator("#adminRoot .ls-card").count();
  ok(repCount === 1, "reported listing appears in the reports queue (" + repCount + ") " + (repCount === 1 ? "" : (await page.locator("#adminRoot").innerText()).slice(0, 300)));
  await page.locator("[data-ad-dismiss]").click();
  await page.locator("[data-ad-tab=accounts]").click();
  ok(await page.locator("tbody tr").count() === 3, "accounts tab lists everyone");
  await page.locator('[data-ad-role="sam@example.com"]').selectOption("admin");
  await page.locator('[data-ad-plan="lee@example.com"]').selectOption("team");
  ok(await page.evaluate(() => US.roles.get("sam@example.com") === "admin" && US.plans.current("lee@example.com").plan.id === "team"), "super admin changes a role and grants a plan");
  await page.locator("[data-ad-tab=revenue]").click();
  ok(/Demo numbers/.test(await page.locator("#adminRoot").textContent()) && /Demo MRR/.test(await page.locator("#adminRoot").textContent()), "overview labels revenue as demo");
  await page.locator("[data-ad-tab=audit]").click();
  const audit = await page.locator("#adminRoot").textContent();
  ok(/role\.set/.test(audit) && /plan\.grant/.test(audit) && /listing\.approve/.test(audit) && /listing\.reject/.test(audit), "audit log records moderation, role and plan changes");
  await shot("f2-admin");
  await switchTo("sam@example.com", "Sam");
  ok(await page.locator('.nav-item[data-nav="admin"]').isVisible(), "a promoted admin now sees the console");
  await go("admin"); await page.locator("[data-ad-tab=accounts]").click();
  ok(await page.locator("[data-ad-role]").count() === 0 && /Only a super admin/.test(await page.locator("#adminRoot").textContent()), "an admin cannot change roles");
  await switchTo("lee@example.com", "Lee"); await go("admin");
  ok(/Admins only/.test(await page.locator("#adminRoot").textContent()) || await page.locator('.nav-item[data-nav="admin"]').isHidden(), "a member is refused");
  ok(/Team plan/.test(await page.locator(".user-chip .user-role").textContent()), "the granted plan shows in the chip");

  // ---- 8. reports (Pro)
  await switchTo("fox@example.com", "Fox");
  await page.evaluate(() => { const b = US.business.list()[0]; const s = US.sites.create({ businessId: b.id, name: "<script>alert(1)</script> BKK1", lat: 11.5528, lng: 104.9255, rent: 2200 }).site; US.sites.addPoint(s.id, "pro", "Great footfall"); US.sites.setDecision(s.id, "chosen", "Best balance"); US.sites.create({ businessId: b.id, name: "Toul Kork block", lat: 11.5795, lng: 104.8916, rent: 1800 }); });
  await page.reload(); await ready(); await hideWelcome(); await go("saved");
  await page.locator("[data-open-report]").click();
  await page.waitForSelector("#rpFrame");
  const doc = await page.locator("#rpFrame").getAttribute("srcdoc");
  ok(/Green Lantern Cafe/.test(doc) && /not a forecast or a probability of success/.test(doc) && /where2open-5f-v1/.test(doc) && /Decision: chosen/.test(doc), "report contains the brief, caveat, model and decision");
  ok(!/<script>alert/.test(doc) && /&lt;script&gt;/.test(doc), "site names are escaped in the report");
  await shot("f3-report");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("[data-rp-html]").click()]);
  const html = fs.readFileSync(await dl.path(), "utf8");
  ok(dl.suggestedFilename().endsWith("-report.html") && html.startsWith("<!doctype html>"), "HTML report downloads as a self-contained file: " + dl.suggestedFilename());
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.locator("[data-rp-csv]").click()]);
  const csv = fs.readFileSync(await dl2.path(), "utf8");
  ok(/score_calculated/.test(csv) && /price_entered/.test(csv), "CSV downloads with calculated and entered columns kept apart");
  ok(!/\n"=|,"=/.test(csv), "CSV cells cannot start a formula");
  await page.locator("[data-us-close]").click();

  ok(real().length === 0, "no JavaScript errors or dialogs: " + JSON.stringify(real()));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
