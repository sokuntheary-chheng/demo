// Browser check of the interface layer only: tabs, dialog, forms and language switching.
// The API is mocked in the browser, so this needs the web app running but no API or database.
//   WEB_URL=http://localhost:3000 pnpm --filter @where2open/web e2e:ui
import { chromium } from 'playwright';

const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3000';

const types = [
  {
    id: 'specialty-cafe',
    name: 'Specialty Café',
    competitorCategories: [],
    driverCategories: [],
    isTuned: true,
    weights: { population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 },
  },
];
const datasets = [
  {
    dataset: 'places',
    source: 'OpenStreetMap contributors',
    version: null,
    licence: 'ODbL 1.0',
    retrievedAt: '2026-12-01',
    mode: 'bundled',
    rowCount: 1234,
    limitations: null,
  },
];

let failures = 0;
const log = [];
async function step(name, fn) {
  try {
    await fn();
    log.push(`ok   ${name}`);
  } catch (e) {
    failures++;
    log.push(`FAIL ${name}\n     ${String(e.message).split('\n')[0]}`);
  }
}

const browser = await chromium.launch({
  headless: true,
  ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
});
const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
const consoleErrors = [];
page.on(
  'console',
  (m) => m.type() === 'error' && !/tile|openstreetmap|ERR_|favicon|401 \(Unauthorized\)/i.test(m.text()) && consoleErrors.push(m.text()),
);
page.on('pageerror', (e) => consoleErrors.push(String(e)));

const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
let signedIn = true;
const user = { id: 'u1', email: 'owner@example.com', fullName: 'Sok Owner', role: 'user', emailVerified: true, onboarded: true, language: 'en' };
await page.route('**/api/me', (r) =>
  signedIn
    ? r.fulfill(json({ user }))
    : r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { code: 'unauthenticated', message: 'Sign in to continue.' } }) }),
);
const freePlan = { code: 'free', name: 'Free', description: null, monthlyAnalysisQuota: 5, maxCompareSites: null, compareLimit: 3, monthlyPrice: null, yearlyPrice: null, currency: null, customPricing: false, yearly: null, graceDays: 0, features: ['analyses_limited', 'map_and_scores'], requestable: false };
const paidPlan = (code, name, quota, features, monthly, yearly) => ({ ...freePlan, code, name, monthlyAnalysisQuota: quota, features, requestable: true, monthlyPrice: monthly, yearlyPrice: yearly, currency: monthly === null ? null : 'USD', yearly: monthly !== null && yearly < monthly * 12 ? { effectiveMonthly: yearly / 12, annualSavings: monthly * 12 - yearly, discountPercent: Math.round(((monthly * 12 - yearly) / (monthly * 12)) * 1000) / 10 } : null });
await page.route('**/api/plans', (r) => r.fulfill(json({ items: [freePlan, paidPlan('business', 'Business', 100, ['analyses_larger'], 10, 96), paidPlan('enterprise', 'Enterprise', null, ['custom_quota'], null, null)] })));
await page.route('**/api/me/subscription/history', (r) => r.fulfill(json({ items: [] })));
await page.route('**/api/me/payments', (r) => r.fulfill(json({ items: [] })));
await page.route('**/api/me/subscription', (r) =>
  r.fulfill(
    json({
      plan: freePlan,
      status: 'active',
      startsAt: '2026-12-01T00:00:00.000Z',
      expiresAt: null,
      renewalDate: null,
      billingPeriod: null,
      agreedPrice: null,
      currency: null,
      paymentStatus: 'not_applicable',
      cancelAtPeriodEnd: false,
      inGrace: false,
      graceEndsAt: null,
      lapsed: null,
      usage: { used: 2, quota: 5, remaining: 3, percent: 40, state: 'normal', periodStart: '2026-11-30T17:00:00.000Z', periodEnd: '2026-12-31T17:00:00.000Z' },
      pendingRequest: null,
      requests: [],
    }),
  ),
);
await page.route('**/api/business-types', (r) => r.fulfill(json({ items: types })));
await page.route('**/api/datasets', (r) => r.fulfill(json({ items: datasets })));
await page.route('**/api/layers/**', (r) =>
  r.fulfill(
    json({
      type: 'FeatureCollection',
      features: [],
      meta: { count: 0, truncated: false, source: 'x', licence: null, retrievedAt: '2026-12-01' },
    }),
  ),
);
await page.route('**/*tile.openstreetmap.org/**', (r) => r.abort());

await step('landing page is public and links to sign-in and pricing', async () => {
  signedIn = false;
  await page.goto(WEB_URL);
  await page.getByRole('heading', { name: 'Find the right place. Make smarter decisions.' }).waitFor();
  await page.getByRole('link', { name: 'Sign in' }).waitFor();
  await page.getByRole('link', { name: 'Pricing' }).first().click();
  await page.getByRole('heading', { name: 'Plans', level: 1 }).waitFor();
  await page.getByText('Concept: no online payment in this version').waitFor();
});

await step('landing: header menus open on click, close on Escape and outside click, reach their sections, mobile accordion', async () => {
  signedIn = false;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(WEB_URL);
  const platform = page.getByRole('button', { name: 'Platform', exact: true });
  await platform.click();
  if ((await platform.getAttribute('aria-expanded')) !== 'true') throw new Error('the Platform menu did not open');
  await page.keyboard.press('Escape');
  if ((await platform.getAttribute('aria-expanded')) !== 'false') throw new Error('Escape did not close the menu');
  await platform.click();
  await page.mouse.click(640, 600);
  if ((await platform.getAttribute('aria-expanded')) !== 'false') throw new Error('a click outside did not close the menu');

  await platform.click();
  await page.locator('[data-panel="platform"]').getByRole('link', { name: 'Reports' }).click();
  await page.waitForTimeout(1200);
  const top = await page.evaluate(() => document.getElementById('platform-reports').getBoundingClientRect().top);
  if (top < 0 || top > 300) throw new Error(`Platform > Reports left the target at ${top}px`);

  await page.getByRole('button', { name: 'Resources', exact: true }).click();
  await page.locator('[data-panel="resources"]').getByRole('button', { name: 'Help & Feedback' }).click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole('button', { name: 'Open the menu' }).click();
  const mobilePlatform = page.getByRole('button', { name: 'Platform', exact: true });
  await mobilePlatform.click();
  if ((await mobilePlatform.getAttribute('aria-expanded')) !== 'true') throw new Error('the mobile Platform accordion did not open');
  await page.getByRole('link', { name: 'Site Analysis' }).click();
  await page.getByRole('button', { name: 'Open the menu' }).waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) throw new Error(`the page scrolls sideways by ${overflow}px on a phone`);
  await page.setViewportSize({ width: 1280, height: 800 });
});

await step('landing: platform cards sit in one row that the arrows and dots scroll sideways', async () => {
  signedIn = false;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(WEB_URL);
  await page.evaluate(() => document.getElementById('platform').scrollIntoView());
  const prev = page.getByRole('button', { name: 'Previous features' });
  const next = page.getByRole('button', { name: 'Next features' });
  const track = page.getByRole('list', { name: 'Platform features' });
  await track.hover();
  if (!(await prev.isDisabled())) throw new Error('Previous should be disabled at the start');
  const spread = await track.locator('article').evaluateAll((els) => { const t = els.map((e) => e.getBoundingClientRect().top); return Math.max(...t) - Math.min(...t); });
  if (spread > 8) throw new Error(`the cards are not in one row (spread ${spread}px)`);
  await next.click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Platform features"]').scrollLeft > 100);
  if (await prev.isDisabled()) throw new Error('Previous should work after scrolling');
  await page.getByRole('button', { name: 'Show feature 5' }).click();
  await page.waitForFunction(() => {
    const el = document.querySelector('[aria-label="Platform features"]');
    return el.scrollLeft >= el.scrollWidth - el.clientWidth - 4;
  });
  await page.waitForFunction(() => document.querySelector('[aria-label="Next features"]').disabled);
});

await step('sign-in card: the demo account button appears after about one second and a picked account fills the form', async () => {
  signedIn = false;
  const features = (r) => r.fulfill(json({ emailDelivery: 'disabled', demo: true }));
  const accounts = (r) =>
    r.fulfill(json({ accounts: [{ slot: 'demo01', email: 'demo01@demo.test' }, { slot: 'demo02', email: 'demo02@demo.test' }], total: 15 }));
  await page.route('**/api/features', features);
  await page.route('**/api/auth/demo/accounts', accounts);
  try {
    await page.goto(WEB_URL + '/login');
    const button = page.getByRole('button', { name: 'Sign in with a demo account' });
    const started = Date.now();
    await button.waitFor({ timeout: 4000 });
    const waited = Date.now() - started;
    if (waited > 1900) throw new Error(`the demo button took ${waited} ms`);
    await button.click();
    await page.getByRole('button', { name: 'Demo 01', exact: true }).click();
    await page.getByText(/Demo 01/).first().waitFor();
    if ((await page.getByLabel('Email').inputValue()) !== 'demo01@demo.test') throw new Error('the picked demo account did not fill the email');
  } finally {
    await page.unroute('**/api/features', features);
    await page.unroute('**/api/auth/demo/accounts', accounts);
  }
});

await step('landing: the platform row advances by itself, stands still under the pointer and starts again from the first card', async () => {
  signedIn = false;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(WEB_URL);
  await page.evaluate(() => document.getElementById('platform').scrollIntoView());
  await page.mouse.move(640, 20);
  const left = () => page.evaluate(() => document.querySelector('[aria-label="Platform features"]').scrollLeft);
  await page.waitForFunction(() => document.querySelector('[aria-label="Platform features"]').scrollLeft > 100, null, { timeout: 8000 });
  await page.getByRole('list', { name: 'Platform features' }).hover();
  await page.waitForTimeout(800);
  const held = await left();
  await page.waitForTimeout(4500);
  if ((await left()) !== held) throw new Error('the row moved while the pointer was on it');
  await page.mouse.move(640, 20);
  await page.waitForFunction(() => {
    const el = document.querySelector('[aria-label="Platform features"]');
    return el.scrollLeft >= el.scrollWidth - el.clientWidth - 4;
  }, null, { timeout: 12000 });
  await page.waitForFunction(() => document.querySelector('[aria-label="Platform features"]').scrollLeft <= 8, null, { timeout: 8000 });
});

await step('landing: a platform image opens a full-size preview that closes on Escape and on an outside click', async () => {
  signedIn = false;
  for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.goto(WEB_URL);
    await page.evaluate(() => document.getElementById('platform').scrollIntoView());
    const open = page.getByRole('button', { name: /^Enlarge image: The site analysis screen/ });
    await open.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const image = dialog.getByRole('img');
    const box = await image.boundingBox();
    const natural = await image.evaluate((el) => el.naturalWidth / el.naturalHeight);
    if (!box || Math.abs(box.width / box.height - natural) > 0.02) throw new Error(`the preview changed the aspect ratio: ${JSON.stringify(box)} vs ${natural}`);
    if (box.width > size.width || box.height > size.height) throw new Error('the preview is larger than the screen');
    if ((await page.evaluate(() => getComputedStyle(document.body).overflow)) !== 'hidden') throw new Error('the page can still scroll behind the preview');
    await image.click();
    if (!(await dialog.isVisible())) throw new Error('a click on the image closed the preview');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await open.click();
    await dialog.waitFor();
    await page.mouse.click(4, size.height / 2);
    await dialog.waitFor({ state: 'detached' });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
});

await step('landing: fixed header, team book, FAQ, sign-in popup, pricing', async () => {
  signedIn = false;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(WEB_URL);
  await page.evaluate(() => scrollTo(0, 2500));
  const top = await page.evaluate(() => document.querySelector('header').getBoundingClientRect().top);
  if (top !== 0) throw new Error(`the header moved to ${top} after scrolling`);

  await page.getByRole('button', { name: /CHHENG Sokuntheary/ }).click();
  const book = page.getByRole('dialog');
  await book.getByText('Full-Stack Developer').first().waitFor();
  await book.getByRole('button', { name: 'Next member' }).click();
  await book.getByText('HY Leanggech').first().waitFor();
  await page.keyboard.press('Escape');
  await book.waitFor({ state: 'detached' });

  const faq = page.getByRole('button', { name: 'How does Where2Open evaluate a location?' });
  await faq.click();
  if ((await faq.getAttribute('aria-expanded')) !== 'true') throw new Error('the FAQ answer did not open');

  await page.getByRole('link', { name: 'Sign in' }).first().click();
  const popup = page.getByRole('dialog');
  await popup.getByRole('button', { name: 'Sign in' }).waitFor();
  if (!/\/login$/.test(page.url())) throw new Error(`the address is ${page.url()}`);
  await popup.getByRole('link', { name: 'Create an account' }).click();
  await popup.getByLabel('Confirm password').waitFor();
  await page.keyboard.press('Escape');
  await popup.waitFor({ state: 'detached' });
  if (new URL(page.url()).pathname !== '/') throw new Error(`the address is ${page.url()}`);

  await page.goto(WEB_URL + '/pricing');
  await page.getByRole('article', { name: 'Business' }).waitFor();
  const freeClass = await page.getByRole('article', { name: 'Free' }).getAttribute('class');
  if (/ring-brand/.test(freeClass ?? '')) throw new Error('the Free plan card has the blue outline');
});

await step('the app sends a visitor without a session to sign-in', async () => {
  await page.goto(WEB_URL + '/analyze');
  await page.waitForURL(/\/login\?next=/);
});

await step('sign-in and register validate before calling the server', async () => {
  await page.goto(WEB_URL + '/login');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('alert').first().waitFor();
  await page.goto(WEB_URL + '/register');
  await page.getByLabel('Email').fill('not-an-email');
  await page.getByLabel('Password', { exact: true }).fill('short');
  await page.getByLabel('Confirm password').fill('different');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByText('Enter a valid email address.').waitFor();
  await page.getByText('Use at least 10 characters.').first().waitFor();
  await page.getByText('You need to accept the terms to continue.').waitFor();
  await page.getByText('The passwords do not match.').waitFor();
  await page.getByLabel('Confirm password').fill('short');
  await page.getByText('The passwords do not match.').waitFor({ state: 'detached' });
});

await step('subscription page shows the plan meter and the admin page refuses a normal user', async () => {
  signedIn = true;
  await page.goto(WEB_URL + '/subscription');
  await page.getByRole('heading', { name: 'Current plan: Free' }).waitFor();
  await page.getByRole('meter', { name: 'Analyses used this month' }).waitFor();
  await page.getByText('2 of 5 analyses used (40%)').waitFor();
  await page.getByText('3 remaining').waitFor();
  await page.getByText('Concept: there is no online payment in this version.').first().waitFor();
  const billing = page.getByRole('group', { name: 'Billing period' });
  await billing.getByRole('button', { name: /^Yearly/ }).click();
  await page.getByText('$96.00').waitFor();
  await page.getByText('You save $24.00 a year (20%).').waitFor();
  await billing.getByRole('button', { name: /^Monthly/ }).click();
  await page.getByText('Custom quotation').waitFor();
  await page.getByRole('table').getByRole('columnheader', { name: /Free/ }).waitFor();
  await page.getByRole('button', { name: 'What is the difference between monthly and yearly billing?' }).click();
  await page.getByText(/billed once for the year/).waitFor();
  await page.goto(WEB_URL + '/admin');
  await page.getByRole('alert').filter({ hasText: 'You do not have access to this page.' }).waitFor();
});

await step('admin console: sections, user management limits by role, support inbox and audit log', async () => {
  const row = (over) => ({
    id: '11111111-1111-4111-8111-111111111111',
    email: 'buyer@example.com',
    fullName: 'Dara Buyer',
    role: 'user',
    isActive: true,
    emailVerified: true,
    planCode: 'free',
    createdAt: '2026-12-01T00:00:00.000Z',
    lastSeenAt: null,
    runCount: 3,
    ...over,
  });
  const rows = [row({}), row({ id: '22222222-2222-4222-8222-222222222222', email: 'boss@example.com', fullName: 'Vanna Boss', role: 'admin' })];
  await page.route('**/api/admin/overview', (r) =>
    r.fulfill(json({ users: { total: 12, active: 11, suspended: 1, newThisWeek: 2 }, pendingUpgrades: 4, openSupport: 5, runs: { queued: 1, running: 2, failedLast7d: 3, doneLast7d: 9 } })),
  );
  await page.route('**/api/admin/users?**', (r) => r.fulfill(json({ items: rows, total: rows.length })));
  await page.route('**/api/admin/users/*', (r) =>
    r.fulfill(
      json({
        ...rows[0],
        planExpiresAt: null,
        usedThisMonth: 2,
        quota: 5,
        activeSessions: 1,
        recentRuns: [],
        recentEvents: [],
      }),
    ),
  );
  await page.route('**/api/admin/upgrade-requests?**', (r) => r.fulfill(json({ items: [], total: 0, page: 1, pageSize: 10 })));
  await page.route('**/api/admin/support?**', (r) =>
    r.fulfill(
      json({
        items: [
          {
            id: '33333333-3333-4333-8333-333333333333',
            kind: 'data_error',
            subject: 'Cafe closed',
            message: 'The cafe near the market closed last month.',
            rating: null,
            context: { place: 'Central Market' },
            status: 'open',
            adminNote: null,
            createdAt: '2026-12-10T00:00:00.000Z',
            handledAt: null,
            user: { id: 'u9', email: 'buyer@example.com', fullName: 'Dara Buyer' },
          },
        ],
      }),
    ),
  );
  await page.route('**/api/admin/audit**', (r) =>
    r.fulfill(
      json({
        items: [
          { id: 'a1', actorEmail: 'boss@example.com', action: 'user.suspended', targetType: 'user', targetId: '11111111-1111-4111-8111-111111111111', details: { reason: 'abuse' }, createdAt: '2026-12-11T00:00:00.000Z' },
        ],
      }),
    ),
  );

  user.role = 'admin';
  try {
    await page.goto(WEB_URL + '/admin');
    await page.getByRole('heading', { name: 'Admin', exact: true }).waitFor();
    await page.getByText('11 active, 1 suspended, 2 new this week').waitFor();
    for (const name of ['Overview', 'Users', 'Requests', 'Subscriptions', 'Plan pricing', 'Plans and usage', 'Jobs', 'Support inbox', 'Audit log'])
      await page.getByRole('tab', { name }).waitFor();

    await page.getByRole('tab', { name: 'Users' }).click();
    await page.getByText('Dara Buyer').waitFor();
    await page.getByRole('button', { name: 'Details' }).first().click();
    await page.getByRole('button', { name: 'Suspend', exact: true }).waitFor();
    if ((await page.getByLabel('Change role').count()) !== 0) throw new Error('an admin can see the role control');
    await page.getByRole('button', { name: 'Details' }).last().click();
    await page.getByText('Only a super admin can manage another admin.').waitFor();

    await page.getByRole('tab', { name: 'Support inbox' }).click();
    await page.getByText('Cafe closed').waitFor();
    await page.getByText('place: Central Market').waitFor();

    await page.getByRole('tab', { name: 'Audit log' }).click();
    await page.getByRole('listitem').getByText('Suspended a user').waitFor();
    await page.getByText('reason: abuse').waitFor();

    user.role = 'super_admin';
    await page.reload();
    await page.getByRole('tab', { name: 'Users' }).click();
    await page.getByRole('button', { name: 'Details' }).first().click();
    await page.getByLabel('Change role').waitFor();
  } finally {
    user.role = 'user';
  }
});

await step('English page loads with the three tabs', async () => {
  signedIn = true;
  await page.goto(WEB_URL + '/analyze');
  await page.getByRole('heading', { name: 'Site analysis' }).waitFor();
  await page.getByRole('combobox', { name: 'Business type' }).waitFor();
  for (const name of ['Analysis', 'Compare', 'Ask why']) await page.getByRole('tab', { name }).waitFor();
  if ((await page.locator('html').getAttribute('lang')) !== 'en') throw new Error('html lang is not en');
});

await step('tabs switch by click and by arrow key, and only the active panel is shown', async () => {
  await page.getByRole('tab', { name: 'Compare' }).click();
  await page.getByText('Pick two to four sites').waitFor();
  await page.getByRole('tab', { name: 'Compare' }).press('ArrowRight');
  await page.getByText('Score a point first').waitFor();
  if (await page.getByText('Pick two to four sites').count()) throw new Error('an inactive panel is still rendered');
  await page.getByRole('tab', { name: 'Analysis' }).click();
});

await step('the data dialog opens with datasets, closes on Escape and returns focus', async () => {
  const button = page.getByRole('button', { name: 'Data and limitations' });
  await button.click();
  const dialog = page.getByRole('dialog', { name: 'Data and limitations' });
  await dialog.getByRole('cell', { name: /OpenStreetMap contributors, ODbL 1\.0/ }).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  if (!(await button.evaluate((el) => el === document.activeElement)))
    throw new Error('focus did not return to the button');
});

await step('the coordinates form shares the API limits and shows translated errors', async () => {
  const submit = page.getByRole('button', { name: 'Score these coordinates' });
  await submit.click();
  await page.getByRole('alert').filter({ hasText: 'Enter a number.' }).waitFor();
  await page.getByLabel('Latitude').fill('95');
  await page.getByLabel('Longitude').fill('104.9');
  await submit.click();
  await page.getByRole('alert').filter({ hasText: 'Latitude must be between -90 and 90.' }).waitFor();
});

await step('the language menu switches to Khmer and back, keeping the page working', async () => {
  await page.getByRole('button', { name: /Language: English/ }).click();
  await page.getByRole('menuitemradio', { name: /ខ្មែរ/ }).click();
  await page.waitForURL(/\/km\/analyze$/);
  if ((await page.locator('html').getAttribute('lang')) !== 'km') throw new Error('html lang is not km');
  await page.getByRole('button', { name: 'ទិន្នន័យ និងដែនកំណត់' }).waitFor();
  await page.getByRole('tab', { name: 'ប្រៀបធៀប' }).waitFor();
  await page.getByText('Where2Open has no rent').count();
  await page.getByRole('button', { name: /ភាសា: / }).click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/km'));
  await page.getByRole('tab', { name: 'Compare' }).waitFor();
});

await step('mobile width has no horizontal scroll in Khmer', async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`${WEB_URL}/km/analyze`);
  await page.getByRole('tab', { name: 'ការវិភាគ' }).waitFor();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 1) throw new Error(`horizontal overflow of ${overflow}px`);
});

await step('no browser console errors', async () => {
  if (consoleErrors.length) throw new Error(consoleErrors.slice(0, 3).join(' | '));
});

await browser.close();
console.log(log.join('\n'));
process.exit(failures ? 1 : 0);
