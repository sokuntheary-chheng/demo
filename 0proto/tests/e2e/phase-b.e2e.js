// Phase B end-to-end: real sign-up/in, empty new account, business wizard (custom type, budget modes,
// requirements), dashboard cards, workspace, switcher, legacy account claim, isolation.
// Run:  NODE_PATH=<dir containing node_modules/playwright> node tests/e2e/phase-b.e2e.js
const { chromium } = require("playwright");
const path = require("path");
const URL = "file:///" + path.resolve(__dirname, "../../index.html").replace(/\\/g, "/");
const SHOTS = process.env.SHOTS || "";
let failures = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failures++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1344, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  const real = () => errors.filter((e) => !/Failed to load resource|net::ERR|ERR_INTERNET|unpkg|googleapis|gstatic|unsplash|cartocdn/i.test(e));
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + ".png") }); };

  // an upgrading user who has legacy, password-less data in this browser
  await ctx.addInitScript(() => {
    if (!localStorage.getItem("__seeded")) {
      localStorage.setItem("__seeded", "1");
      localStorage.setItem("userEmail", "legacy@example.com");
      localStorage.setItem("userName", "Legacy");
      localStorage.setItem("userBusinesses", JSON.stringify([{ id: "biz-legacy", name: "Legacy Café", concept: "Specialty Café", maxBudget: 2500, trafficWeight: 4, lowCompWeight: 3, parkingNeed: "moderate", createdAt: "2026-01-01T00:00:00.000Z" }]));
    }
  });
  const ready = () => page.waitForFunction(() => window.US && US.boot && US.boot.ready, null, { timeout: 15000 });
  const signOut = async () => {
    await page.evaluate(() => document.getElementById("signOutBtn").click());
    await page.waitForFunction(() => localStorage.getItem("userEmail") === null && !document.getElementById("authModal").classList.contains("hidden"), null, { timeout: 15000 });
  };

  await page.goto(URL); await ready();

  // ---- 1. a restored legacy session keeps working; its business was migrated, not lost
  const legacy = await page.evaluate(() => ({ list: US.business.list().map((b) => [b.name, b.typeId, b.budget.max]), cards: document.querySelectorAll("#dashboardBusinessCards .biz-card").length, chip: document.querySelector(".user-chip .user-name").textContent }));
  ok(JSON.stringify(legacy.list) === JSON.stringify([["Legacy Café", "specialty_cafe", 2500]]), "legacy business migrated into the repository: " + JSON.stringify(legacy.list));
  ok(legacy.cards === 1 && legacy.chip === "Legacy", "dashboard shows the migrated card; chip shows the real name (" + legacy.chip + ")");

  // ---- 2. sign-out, then the sign-in dialog is honest
  await signOut();
  ok(await page.locator("#googleSignIn").count() === 0, "no fake Google button");
  ok((await page.locator(".user-chip .user-name").textContent()) === "Not signed in", "chip says Not signed in after sign-out");
  await page.locator("#signInSubmit").click();
  ok(/valid email/i.test(await page.locator("#signInError").textContent()), "empty sign-in is rejected with a message");
  await page.locator("#authEmail").fill("nobody@example.com");
  await page.locator("#authPassword").fill("whatever123");
  await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => !document.getElementById("signInError").hidden);
  ok(/No account found/i.test(await page.locator("#signInError").textContent()), "unknown email -> 'No account found'");
  ok(await page.evaluate(() => localStorage.getItem("userEmail")) === null, "failed sign-in does not create a session");

  // ---- 3. legacy account claims itself by choosing a password
  await page.locator("#authEmail").fill("legacy@example.com");
  await page.locator("#authPassword").fill("short");
  await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => /password/i.test(document.getElementById("signInError").textContent));
  ok(await page.evaluate(() => localStorage.getItem("userEmail")) === null, "weak password cannot claim a legacy account");
  await page.locator("#authPassword").fill("legacy-pass-1");
  await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => localStorage.getItem("userEmail") === "legacy@example.com", null, { timeout: 15000 });
  await ready();
  ok(await page.evaluate(() => US.business.list().length) === 1, "legacy account signed in with its data after setting a password");
  await signOut();
  await page.locator("#authEmail").fill("legacy@example.com");
  await page.locator("#authPassword").fill("wrong-password");
  await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => /Incorrect password/.test(document.getElementById("signInError").textContent));
  ok(true, "wrong password is rejected");

  // ---- 4. sign-up validation then success
  await page.locator("#showSignUp").click();
  await page.locator("#signUpEmail").fill("");
  await page.locator("#signUpSubmit").click();
  ok(/valid email/i.test(await page.locator("#signUpError").textContent()), "sign-up: empty email message");
  await page.locator("#signUpEmail").fill("owner@example.com");
  await page.locator("#signUpSubmit").click();
  ok(/name/i.test(await page.locator("#signUpError").textContent()), "sign-up: name required");
  await page.locator("#signUpName").fill("Sokha Phan");
  await page.locator("#signUpPassword").fill("short");
  await page.locator("#signUpSubmit").click();
  ok(/at least 8/i.test(await page.locator("#signUpError").textContent()), "sign-up: short password rejected");
  await page.locator("#signUpPassword").fill("a-good-password");
  await page.locator("#signUpConfirm").fill("a-different-one");
  await page.locator("#signUpSubmit").click();
  ok(/do not match/i.test(await page.locator("#signUpError").textContent()), "sign-up: mismatched confirmation rejected");
  await page.locator("#signUpConfirm").fill("a-good-password");
  await page.locator("#signUpSubmit").click();
  await page.waitForFunction(() => localStorage.getItem("userEmail") === "owner@example.com" && !document.getElementById("welcomeScreen").classList.contains("hidden"), null, { timeout: 15000 });
  await ready();

  await page.evaluate((e) => { US.shared.collection("subscriptions").put({ id: "sub-" + US.util.slug(e), email: e, planId: "team", status: "active", source: "admin", renewsAt: new Date(Date.now() + 3e10).toISOString(), invoices: [] }); }, "owner@example.com");
  // ---- 5. a brand-new account starts empty (no sample business, shortlist, or compare list)
  const fresh = await page.evaluate(() => ({
    biz: US.business.list().length, saved: document.getElementById("navSavedCount").textContent, cmp: document.getElementById("navCompareCount").textContent,
    chip: document.querySelector(".user-chip .user-name").textContent, av: document.getElementById("signOutBtn").textContent, role: document.querySelector(".user-chip .user-role").textContent,
    leak: document.body.innerText.includes("Sokha Phan Founder"),
  }));
  ok(fresh.biz === 0 && fresh.saved === "0" && fresh.cmp === "0", "new account: 0 businesses, 0 saved, 0 compare");
  ok(fresh.chip === "Sokha Phan" && fresh.av === "SP" && /Free plan/.test(fresh.role), `chip shows real identity: ${fresh.chip} / ${fresh.av} / ${fresh.role}`);

  // ---- 6. dashboard empty state, then the wizard
  await page.evaluate(() => { document.getElementById("welcomeScreen").classList.add("hidden"); switchView("overview"); });
  ok(await page.locator("#dashboardBusinessCards .biz-empty").isVisible(), "dashboard shows 'Add your first business'");
  await shot("b1-dashboard-empty");
  await page.locator("#dashboardBusinessCards [data-biz-action=new]").click();
  ok(await page.locator("#onboardingModal").isVisible(), "wizard opens");
  ok(/Step 1 of 5/.test(await page.locator("#wizardCard .eyebrow").textContent()), "wizard has 5 steps");
  await page.locator("#wzNext").click();
  ok(/name/i.test(await page.locator("#wizardCard .wz-error").first().textContent()), "step 1 blocks an empty name");
  await page.locator("#wzName").fill("Paws & Relax");
  await shot("b2-wizard-step1");
  await page.locator("#wzNext").click();

  // step 2: must pick a type; custom type creation
  await page.locator("#wzNext").click();
  ok(/type/i.test(await page.locator("#wizardCard .wz-error").first().textContent()), "step 2 blocks no type");
  const builtinCount = await page.locator("#wzTypeList [data-type]").count();
  ok(builtinCount >= 23, "type picker lists the built-in types (" + builtinCount + ")");
  await page.locator("#wzTypeSearch").fill("clinic");
  ok(await page.locator("#wzTypeList [data-type]").count() >= 2, "type search filters");
  await page.locator("#wzTypeSearch").fill("zzzz");
  ok(/Create your own/i.test(await page.locator("#wzTypeList").textContent()), "empty search points to custom types");
  await page.locator("#wzCtOpen").click();
  await page.locator("#wzCtSave").click();
  ok(/name|competit|category/i.test(await page.locator("#wzCtErr").textContent()), "custom type requires a name and competitors");
  await page.locator("#wzCtLabel").fill("Pet Grooming");
  await page.locator("#wzCtCat").selectOption("personal_care");
  await page.locator('[data-checks=comp] input[value=beauty_salon]').check();
  await page.locator('[data-checks=drv] input[value=apartment]').check();
  await shot("b3-wizard-custom-type");
  await page.locator("#wzCtSave").click();
  ok(/generic model/i.test(await page.locator("#wzTypeNote").textContent()), "custom type is labelled 'generic model'");
  ok(await page.locator('#wzTypeList [data-type].active').textContent() === "Pet Grooming", "custom type is selected and listed under 'Your own types'");
  await page.locator("#wzNext").click();

  // step 3: budget modes
  ok(await page.locator("#wzBMax").isVisible(), "cap mode shows a single amount");
  await page.locator("#wzNext").click();
  ok(/greater than zero/i.test(await page.locator("#wizardCard .wz-error").first().textContent()), "empty cap is rejected");
  await page.locator('[data-seg=bmode][data-val=range]').click();
  await page.locator("#wzBMin").fill("2500"); await page.locator("#wzBMax").fill("1500");
  await page.waitForFunction(() => /1,500 – \$2,500/.test(document.getElementById("wzBudgetPreview").textContent), null, { timeout: 5000 }).catch(() => {});
  ok(/1,500 – \$2,500/.test(await page.locator("#wzBudgetPreview").textContent()), "reversed range is shown corrected: " + (await page.locator("#wzBudgetPreview").textContent()));
  await page.locator('[data-seg=bmode][data-val=flex]').click();
  await page.locator("#wzBMax").fill("2000");
  await page.waitForFunction(() => /stretch 10% to \$2,200/.test(document.getElementById("wzBudgetPreview").textContent), null, { timeout: 5000 }).catch(() => {});
  ok(/stretch 10% to \$2,200/.test(await page.locator("#wzBudgetPreview").textContent()), "flexible mode previews the stretch");
  await page.locator('[data-seg=bintent][data-val=explore]').click();
  ok(await page.locator("#wzBMax").count() === 0, "exploring hides budget inputs");
  await page.locator('[data-seg=bintent][data-val=rent]').click();
  await page.locator('[data-seg=bmode][data-val=range]').click();
  await page.locator("#wzBMin").fill("1500"); await page.locator("#wzBMax").fill("2500");
  await page.locator("#wzAMin").fill("60"); await page.locator("#wzAMax").fill("120");
  await shot("b4-wizard-budget");
  await page.locator("#wzNext").click();

  // step 4: priorities and requirements
  await page.locator("#wzTraffic").fill("5");
  await page.locator("#wzCKind").selectOption("khan_include");
  await page.locator("#wzCStrength").selectOption("must");
  await page.locator("#wzCKhan").selectOption({ index: 0 });
  await page.locator("#wzCAdd").click();
  await page.locator("#wzCKind").selectOption("near_poi");
  await page.locator("#wzCSub").selectOption("university");
  await page.locator("#wzCDist").fill("800");
  await page.locator("#wzCAdd").click();
  ok(await page.locator(".wz-crit").count() === 2, "two requirements added");
  ok(await page.locator(".wz-pill.must").count() === 1 && await page.locator(".wz-pill.prefer").count() === 1, "one must, one prefer");
  await shot("b5-wizard-priorities");
  await page.locator("#wzNext").click();

  // step 5: review
  const review = await page.locator(".wz-review").textContent();
  ok(/Paws & Relax/.test(review) && /Pet Grooming/.test(review) && /\$1,500 – \$2,500 \/ month/.test(review) && /60 – 120 m²/.test(review), "review summarises everything");
  ok(/Custom · generic model/.test(review), "review labels the custom model");
  ok(/generic model/.test(await page.locator("#wizardCard").textContent()), "review states that a custom type uses a generic model");
  await shot("b6-wizard-review");
  await page.locator("#wzBack").click();
  ok(/Step 4 of 5/.test(await page.locator("#wizardCard .eyebrow").textContent()), "back works");
  ok(await page.locator(".wz-crit").count() === 2, "going back keeps answers");
  await page.locator("#wzNext").click();
  await page.locator("#wzNext").click();   // Create business

  // ---- 7. workspace opens, data persisted, UI everywhere reflects the new business
  await page.waitForFunction(() => !document.getElementById("view-business").classList.contains("hidden"), null, { timeout: 5000 });
  ok(/Paws & Relax/.test(await page.locator("#biz-ws-h").textContent()), "workspace opens for the new business");
  ok(await page.locator("#onboardingModal").isHidden(), "wizard closed");
  const saved = await page.evaluate(() => { const b = US.business.list()[0]; return { n: US.business.list().length, type: b.typeId, budget: b.budget, crit: b.criteria.length, area: b.areaSqm, own: b.ownerId, cls: b.cls }; });
  ok(saved.n === 1 && /^businessType-/.test(saved.type) && saved.budget.mode === "range" && saved.budget.min === 1500 && saved.crit === 2 && saved.area.min === 60, "stored correctly: " + JSON.stringify(saved));
  ok(saved.own === "owner-example-com" || /owner/.test(saved.own), "owned by the signed-in user: " + saved.own);
  await shot("b7-workspace");
  ok(await page.locator("#bizSwitchSel").inputValue() !== "", "sidebar switcher lists the business");
  ok(/Paws & Relax/.test(await page.locator("#topContextSummary").textContent()), "top context pill shows the business: " + (await page.locator("#topContextSummary").textContent()));
  await page.locator('[data-biz-action=tab][data-tab=brief]').click();
  ok(/Must/.test(await page.locator("#view-business").textContent()) && /Within 800 m of/.test(await page.locator("#view-business").textContent()), "requirements tab lists must/prefer rules");
  await page.locator('[data-biz-action=tab][data-tab=overview]').click();

  // ---- 8. edit
  await page.locator('#view-business [data-biz-action=edit]').first().click();
  ok(await page.locator("#wzName").inputValue() === "Paws & Relax", "edit pre-fills the wizard");
  await page.locator("#wzName").fill("Paws & Relax Studio");
  await page.locator("[data-goto='4']").isDisabled().then((d) => ok(d, "cannot jump ahead of the current step"));
  for (let i = 0; i < 4; i++) await page.locator("#wzNext").click();
  ok(/Save changes/.test(await page.locator("#wzNext").textContent()), "edit mode says Save changes");
  await page.locator("#wzNext").click();
  await page.waitForFunction(() => /Studio/.test(document.getElementById("biz-ws-h").textContent));
  ok(await page.evaluate(() => US.business.list().length) === 1, "edit updates in place (no duplicate)");

  // ---- 9. second business via the switcher, duplicate name refused
  await page.locator("#bizSwitchSel").selectOption("__new");
  await page.locator("#wzName").fill("paws & relax studio");
  await page.locator("#wzNext").click();
  ok(/already have/i.test(await page.locator("#wizardCard .wz-error").first().textContent()), "duplicate name refused (case-insensitive)");
  await page.locator("#wzName").fill("Corner Bakery");
  await page.locator("#wzNext").click();
  await page.locator('#wzTypeList [data-type="bakery"]').click();
  await page.locator("#wzNext").click();
  await page.locator("#wzBMax").fill("1800");
  await page.locator("#wzNext").click(); await page.locator("#wzNext").click(); await page.locator("#wzNext").click();
  await page.waitForFunction(() => /Corner Bakery/.test(document.getElementById("biz-ws-h").textContent));
  await page.evaluate(() => switchView("overview"));
  ok(await page.locator("#dashboardBusinessCards .biz-card").count() === 2, "dashboard lists both businesses");
  ok(await page.locator("#dashboardBusinessCards .biz-card.active").count() === 1, "exactly one active");
  await shot("b8-dashboard-cards");

  // ---- 10. persistence + isolation
  await page.reload(); await ready();
  ok(await page.evaluate(() => US.business.list().length) === 2 && await page.locator("#dashboardBusinessCards .biz-card").count() === 2, "businesses survive a reload");
  await signOut();
  await page.locator("#authEmail").fill("owner@example.com");
  await page.locator("#authPassword").fill("a-good-password");
  await page.locator("#signInSubmit").click();
  await page.waitForFunction(() => localStorage.getItem("userEmail") === "owner@example.com", null, { timeout: 15000 });
  await ready();
  ok(await page.evaluate(() => US.business.list().length) === 2, "correct password -> data intact after sign-out/in");
  await signOut();
  await page.locator("#showSignUp").click();
  await page.locator("#signUpName").fill("Other Person");
  await page.locator("#signUpEmail").fill("other@example.com");
  await page.locator("#signUpPassword").fill("another-password");
  await page.locator("#signUpConfirm").fill("another-password");
  await page.locator("#signUpSubmit").click();
  await page.waitForFunction(() => localStorage.getItem("userEmail") === "other@example.com", null, { timeout: 15000 });
  await ready();
  ok(await page.evaluate(() => US.business.list().length) === 0 && await page.evaluate(() => US.types.all().filter((t) => !t.builtin).length) === 0, "another account sees no businesses and no custom types");

  // ---- 11. a signed-out visitor cannot create a business
  await signOut();
  await page.evaluate(() => document.getElementById("authModal").classList.add("hidden"));
  await page.evaluate(() => openWizard());
  ok(await page.locator("#onboardingModal").isHidden() && await page.locator("#authModal").isVisible(), "signed-out visitor is sent to sign in, not the wizard");

  ok(real().length === 0, "no JavaScript errors: " + JSON.stringify(real()));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
