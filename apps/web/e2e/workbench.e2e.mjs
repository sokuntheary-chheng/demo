// End-to-end check of the Where2Open workbench in a real browser.
// Needs the API, the database with data loaded, and the web app running (the owner starts `pnpm dev` in WSL).
// Uses Playwright's Chromium (install once: pnpm --filter @where2open/web exec playwright install --with-deps chromium).
//   WEB_URL=http://localhost:3000 SHOTS=./shots pnpm e2e
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';

const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3000';
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const sites = Object.fromEntries(
  JSON.parse(readFileSync(new URL('../../../packages/scoring/test/vectors/pop_multi.json', import.meta.url), 'utf8')).map((s) => [s.id, s]),
);

let failures = 0;
const log = [];
async function step(name, fn) {
  try {
    await fn();
    log.push(`ok   ${name}`);
  } catch (e) {
    failures++;
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fail-${failures}.png` }).catch(() => undefined);
    log.push(`FAIL ${name}\n     ${String(e.message).split('\n').slice(0, 4).join(' | ')}`);
  }
}
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

const browser = await chromium.launch({ headless: true, ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) });
const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(String(e)));

async function scoreCoords(lat, lng) {
  await page.getByLabel('Latitude').fill(String(lat));
  await page.getByLabel('Longitude').fill(String(lng));
  await page.getByRole('button', { name: 'Score these coordinates' }).click();
}

const account = { email: `e2e-${Date.now()}@where2open.test`, password: 'e2e-password-123', name: 'E2E Tester' };

async function signIn() {
  const post = (path, body) => fetch(`${WEB_URL}/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const registered = await post('/auth/register', { fullName: account.name, email: account.email, password: account.password, acceptTerms: true });
  if (registered.status !== 202) throw new Error(`register answered ${registered.status}`);
  const inbox = await (await fetch(`${WEB_URL}/api/dev/inbox?email=${encodeURIComponent(account.email)}`)).json();
  const token = new URL(inbox.items[0].link).searchParams.get('token');
  const verified = await post('/auth/verify-email', { token });
  if (verified.status !== 200) throw new Error(`verify answered ${verified.status}`);
  await page.goto(`${WEB_URL}/login`);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/onboarding$/);
  await page.getByRole('button', { name: 'Continue to dashboard' }).click();
  await page.waitForURL(/\/dashboard$/);
}

async function openWorkbench() {
  await page.goto(`${WEB_URL}/analyze`);
}

await step('registers, confirms by the dev inbox, signs in and finishes onboarding', signIn);

await step('welcome card: opens on the first dashboard visit, skips with the button, and stays away after a reload', async () => {
  const card = page.getByRole('dialog', { name: 'Welcome to Where2Open' });
  await card.waitFor();
  for (const title of ['Create', 'Answer', 'Generate']) await card.getByText(title, { exact: true }).waitFor();
  await card.getByRole('button', { name: 'Dismiss the quick guide' }).waitFor();
  await card.getByRole('button', { name: 'Skip' }).click();
  await card.waitFor({ state: 'detached' });
  await page.reload();
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await page.waitForTimeout(800);
  if ((await page.getByRole('dialog').count()) !== 0) throw new Error('the welcome card came back after it was skipped');
  if ((await page.getByText('How to start (Quick guide)').count()) !== 0) throw new Error('the old quick guide card is still on the dashboard');
});

await step('the shell shows the left navigation and a signed-in account menu', async () => {
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  for (const name of ['Dashboard', 'Site analysis', 'Favorites', 'Reports', 'Notifications', 'Subscription', 'Settings', 'Help'])
    await nav.getByRole('link', { name }).waitFor();
  await page.getByText('Create your first analysis').first().waitFor();
});

await step('subscription shows the Free plan and meter, and an upgrade request can be sent and cancelled', async () => {
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Subscription' }).click();
  await page.getByRole('heading', { name: 'Current plan: Free' }).waitFor();
  const meter = page.getByRole('meter', { name: 'Analyses used this month' });
  await meter.waitFor();
  if ((await meter.getAttribute('aria-valuemax')) !== '5') throw new Error('the Free quota is not 5');
  await page.getByRole('button', { name: 'Request Business plan' }).click();
  await page.getByLabel('Reason for the request (optional)').fill('Testing the flow');
  await page.getByRole('button', { name: 'Send request' }).click();
  await page.getByText(/Your request for Business is Pending/).waitFor();
  await page.getByRole('button', { name: 'Cancel request' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel request' }).click();
  await page.getByRole('button', { name: 'Request Business plan' }).waitFor();
  await page.getByText('Cancelled', { exact: true }).first().waitFor();
});

await step('wizard: creates a draft, validates each step, keeps answers across a reload, lists and deletes the draft', async () => {
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Dashboard' }).click();
  await page.getByRole('link', { name: 'New analysis' }).first().click();
  await page.waitForURL(/\/analyses\/new$/);
  await page.getByRole('heading', { name: 'What would you like to do?' }).waitFor();
  const explore = page.getByRole('button', { name: /Explore locations without a business/ });
  if (await explore.isDisabled()) throw new Error('the general-areas card must be clickable');
  await explore.click();
  await page.getByRole('heading', { name: 'Find the best areas for any business' }).waitFor();
  await page.getByText(/does not compare competitors/).waitFor();
  if ((await page.getByLabel('Business type').count()) !== 0) throw new Error('the explore form must not ask for a business type');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('heading', { name: 'What would you like to do?' }).waitFor();
  await page.getByRole('button', { name: /I am starting a business/ }).click();
  await page.getByLabel('Business name').fill('E2E Cafe');
  await page.getByRole('button', { name: 'Create draft and continue' }).click();
  await page.waitForURL(/\/analyses\/[0-9a-f-]+\/edit\?step=2$/);
  await page.getByRole('heading', { name: 'Who are your target customers?' }).waitFor();

  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('alert').filter({ hasText: 'Choose or add at least one customer group.' }).waitFor();
  await page.getByText('Students', { exact: true }).click();
  await page.getByLabel('Add a customer group').fill('Tourists');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Next' }).click();

  await page.getByRole('heading', { name: "What's your investment budget?" }).waitFor();
  await page.getByLabel('Lowest').fill('9000');
  await page.getByLabel('Highest').fill('1000');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('alert').filter({ hasText: 'The highest amount must not be below the lowest.' }).waitFor();
  await page.getByLabel('Highest').fill('20000');
  await page.getByRole('button', { name: 'Next' }).click();

  await page.getByRole('heading', { name: 'Where do you want to open your business?' }).waitFor();
  await page.getByRole('radio', { name: /Specific Khans/ }).check();
  await page.getByRole('checkbox', { name: 'Daun Penh', exact: true }).check();
  await page.getByRole('heading', { name: 'Data coverage for this area' }).waitFor();
  await page.getByText(/(High|Medium|Low) coverage/).first().waitFor();
  await page.getByRole('rowheader', { name: 'Mapped places' }).waitFor();
  await page.getByRole('rowheader', { name: 'Water layer' }).waitFor();
  await page.getByText(/Daun Penh, about [\d.]+ km²/).waitFor();
  await page.getByText(/cells are usable/).waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: 'Notify me' }).first().click();
  await page.getByRole('button', { name: 'On the list ✓' }).waitFor();
  await page.getByRole('button', { name: 'On the list ✓' }).click();
  await page.getByRole('button', { name: 'Notify me' }).first().waitFor();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('heading', { name: "What's your investment budget?" }).waitFor();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'Where do you want to open your business?' }).waitFor();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'What matters most to your business?' }).waitFor();
  await page.getByLabel('Notes (optional)').fill('Near a school');
  await page.getByText('All changes saved').waitFor();
  await page.getByRole('button', { name: 'Review' }).last().click();
  await page.getByRole('heading', { name: 'Review your analysis' }).waitFor();

  await page.reload();
  await page.getByRole('heading', { name: 'Review your analysis' }).waitFor();
  for (const text of ['E2E Cafe', 'Students, Tourists', '9000 – 20000 USD', 'Daun Penh, Phnom Penh', 'Near a school'])
    await page.getByText(text).first().waitFor();
  if (await page.getByRole('button', { name: 'Generate analysis' }).isDisabled()) throw new Error('generate should be enabled for a complete draft');

  await page.getByRole('button', { name: 'Save and close' }).click();
  await page.waitForURL(/\/dashboard$/);
  await page.getByText('E2E Cafe').waitFor();
  await page.getByText('Step 6 of 6').waitFor();

  await page.getByRole('link', { name: 'Continue' }).click();
  await page.getByRole('heading', { name: 'Review your analysis' }).waitFor();
  await page.getByRole('button', { name: 'Delete draft' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await page.waitForURL(/\/dashboard$/);
  await page.getByText('Create your first analysis').first().waitFor();
});

await step('run: generates an analysis, shows progress and the top sites, lists it, notifies and uses one unit', async () => {
  await page.goto(`${WEB_URL}/analyses/new`);
  await page.getByRole('button', { name: /I am starting a business/ }).click();
  await page.getByLabel('Business name').fill('E2E Run');
  await page.getByRole('button', { name: 'Create draft and continue' }).click();
  await page.getByRole('heading', { name: 'Who are your target customers?' }).waitFor();
  await page.getByText('Students', { exact: true }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: "What's your investment budget?" }).waitFor();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'Where do you want to open your business?' }).waitFor();
  await page.getByRole('radio', { name: /Specific Khans/ }).check();
  await page.getByRole('checkbox', { name: 'Daun Penh', exact: true }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'What matters most to your business?' }).waitFor();
  await page.getByRole('button', { name: 'Review' }).last().click();
  await page.getByRole('heading', { name: 'Review your analysis' }).waitFor();
  await page.getByRole('button', { name: 'Generate analysis' }).click();
  await page.waitForURL(/\/analyses\/[0-9a-f-]+$/);
  await page.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 90000 });
  await page.getByText(/Best site scores \d+ out of 100/).waitFor();
  const ranked = page.locator('ol[aria-label="Ranked sites"] > li');
  await ranked.first().waitFor({ timeout: 30000 });
  const rows = await ranked.count();
  if (rows < 1 || rows > 10) throw new Error(`expected 1 to 10 top sites, got ${rows}`);

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /Dashboard/ }).click();
  await page.getByText('E2E Run').first().waitFor();
  await page.getByText('Done', { exact: true }).first().waitFor();
  await page.getByLabel('1 unread').waitFor({ timeout: 40000 });

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /Notifications/ }).click();
  await page.getByText(/Your analysis "E2E Run" is finished/).waitFor();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await page.getByLabel('1 unread').waitFor({ state: 'detached' });

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Subscription' }).click();
  const meter = page.getByRole('meter', { name: 'Analyses used this month' });
  await meter.waitFor();
  for (let i = 0; i < 20 && (await meter.getAttribute('aria-valuenow')) !== '1'; i++) await page.waitForTimeout(500);
  if ((await meter.getAttribute('aria-valuenow')) !== '1') throw new Error('the run did not use exactly one analysis');
});

async function rowMenuItem(name) {
  await page.getByRole('button', { name: /^More actions for/ }).first().click();
  await page.getByRole('menuitem', { name }).click();
}

await step('dashboard: counts, search, filter, archive, restore and run again', async () => {
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('link', { name: /Dashboard/ }).click();
  const tiles = page.getByRole('list', { name: 'Your analyses at a glance' });
  await tiles.waitFor();
  await tiles.getByText('Analyses total').waitFor();
  await page.getByText('E2E Run').first().waitFor();

  const search = page.getByLabel('Search by name');
  await search.fill('zzz-nothing');
  await page.getByText('No analyses match these filters').waitFor();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await search.fill('e2e');
  await page.getByText('E2E Run').first().waitFor();
  await page.getByRole('button', { name: /^Done/ }).click();
  await page.getByText('E2E Run').first().waitFor();

  await rowMenuItem('Archive');
  await page.getByText('No analyses match these filters').waitFor();
  await page.getByRole('button', { name: /^Archived/ }).click();
  await page.getByText('E2E Run').first().waitFor();
  await rowMenuItem('Restore');
  await page.getByText('No analyses match these filters').waitFor();
  await page.getByRole('button', { name: /^Done/ }).click();
  await page.getByText('E2E Run').first().waitFor();

  await rowMenuItem('Run again');
  await page.waitForURL(/\/analyses\/[0-9a-f-]+$/);
  await page.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 90000 });
});

await step('evaluate my location: scores the spot, explains it and lists better places', async () => {
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /Dashboard/ }).click();
  await page.getByRole('link', { name: 'Evaluate my location' }).click();
  await page.waitForURL(/\/evaluate$/);
  await page.getByRole('button', { name: 'Evaluate this location' }).click();
  await page.getByRole('alert').first().waitFor();
  await page.getByLabel('Business name').fill('E2E Existing');
  await page.getByLabel('Latitude').fill('95');
  await page.getByLabel('Longitude').fill('104.9255');
  await page.getByRole('button', { name: 'Evaluate this location' }).click();
  await page.getByRole('alert').filter({ hasText: 'Latitude must be between -90 and 90.' }).waitFor();
  await page.getByLabel('Latitude').fill('10');
  await page.getByLabel('Longitude').fill('100');
  await page.getByRole('button', { name: 'Evaluate this location' }).click();
  await page.getByText('That point is outside the mapped Phnom Penh area.').waitFor();

  await page.getByLabel('Latitude').fill('11.5528');
  await page.getByLabel('Longitude').fill('104.9255');
  await page.getByLabel('Look for better places in').selectOption({ label: 'Boeng Keng Kang' });
  await page.getByRole('button', { name: 'Evaluate this location' }).click();
  await page.waitForURL(/\/analyses\/[0-9a-f-]+$/);
  await page.getByRole('heading', { name: 'Your location' }).waitFor({ timeout: 90000 });
  await page.getByLabel(/Your location scores \d+ out of 100/).waitFor();
  await page.getByText('Similar places per 10,000 residents').waitFor();
  await page.getByRole('heading', { name: 'Strengths' }).waitFor();
  await page.getByRole('heading', { name: 'Weak points' }).waitFor();
  await page.getByText(/score higher than your location|scores as well as the best alternatives/).waitFor();
  await page.getByRole('heading', { name: 'Better places nearby' }).waitFor();

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /Dashboard/ }).click();
  await page.getByText('E2E Existing').first().waitFor();
  await page.getByText('Existing location', { exact: true }).first().waitFor();
});

await step('results: ranked map with circles, details and a saved note', async () => {
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /Dashboard/ }).click();
  await page.getByRole('listitem').filter({ hasText: 'E2E Run' }).getByRole('link', { name: 'Open' }).first().click();
  await page.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 30000 });
  await page.locator('.leaflet-container').waitFor();
  const items = page.locator('ol[aria-label="Ranked sites"] > li');
  await items.first().waitFor();
  const count = await items.count();
  if (count < 1 || count > 10) throw new Error(`expected 1 to 10 ranked sites, got ${count}`);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click(),
  ]);
  if (!download.suggestedFilename().endsWith('-top-sites.csv')) throw new Error('unexpected CSV file name');
  const csv = readFileSync(await download.path(), 'utf8');
  const csvLines = csv.trim().split('\r\n');
  if (csvLines.length !== count + 1) throw new Error(`CSV has ${csvLines.length - 1} rows for ${count} listed sites`);
  if (!csvLines[0].includes('population_score') || !csvLines[1].includes('saved')) throw new Error('CSV columns are wrong');
  await page.waitForFunction((n) => document.querySelectorAll('.w2o-pin').length >= n, count);
  await page.waitForFunction(() => document.querySelectorAll('.leaflet-overlay-pane path').length >= 2);
  await page.locator('.leaflet-scores-pane canvas').waitFor();
  await page.getByRole('list', { name: 'How the scores spread' }).waitFor();
  await page.getByRole('heading', { name: 'Areas by khan' }).waitFor();
  await page.getByRole('region', { name: 'Selected area' }).getByText('Residents', { exact: true }).waitFor();

  await page.getByRole('button', { name: 'Load more' }).click();
  await page.waitForFunction((n) => document.querySelectorAll('ol[aria-label="Ranked sites"] > li').length > n, count);
  const list = page.getByRole('list', { name: 'Ranked sites' });
  const opener = list.getByRole('button', { name: /^View details/ });
  for (let i = 0; i < (await items.count()) && (await opener.count()) === 0; i++) {
    await list.getByRole('button', { name: /^Show #/ }).nth(i).click();
  }
  await opener.click();
  await page.waitForURL(/\/sites\/[0-9a-f-]+$/, { timeout: 30000 });
  await page.getByRole('heading', { name: 'Competition' }).waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: 'Analysis finished' }).waitFor();

  await page.getByLabel('Sort by').selectOption('residents');
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByLabel('Lowest score').fill('101');
  await page.getByText('No sites to show.').waitFor();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await items.first().waitFor();

  const fullRegion = page.getByRole('region', { name: 'Map, full screen' });
  await page.getByRole('button', { name: 'View the map full screen' }).click();
  await fullRegion.waitFor();
  await page.keyboard.press('Escape');
  await fullRegion.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'View the map full screen' }).click();
  await fullRegion.waitFor();
  await page.getByRole('button', { name: /^Exit full screen/ }).first().click();
  await fullRegion.waitFor({ state: 'detached' });

  const finder = page.getByRole('combobox', { name: 'Find a district, sangkat or place on the map' });
  await finder.fill('ទួលគោក');
  await page.getByRole('option', { name: /Toul Kork/ }).first().waitFor();
  await page.keyboard.press('Enter');
  const districtPicker = page.getByLabel('Show a district on the map');
  if ((await districtPicker.inputValue()) !== 'toul_kork') throw new Error('Khmer district search did not pick Toul Kork');
  await districtPicker.selectOption('chamkar_mon');
  await finder.fill('thorm');
  await page.getByRole('option', { name: /Thorm/i }).first().waitFor();
  await page.keyboard.press('Enter');
  await page.locator('.leaflet-tooltip').filter({ hasText: /thorm/i }).waitFor();
  await page.getByRole('button', { name: 'Clear the search' }).click();
  await districtPicker.selectOption('');
  await page.getByRole('button', { name: 'Switch to dark mode' }).first().waitFor();

  const runId = page.url().match(/\/analyses\/([0-9a-f-]{36})/)[1];
  await page.getByRole('button', { name: /More actions/ }).click();
  await page.getByRole('menuitem', { name: 'Compare at another radius' }).click();
  await page.getByRole('dialog').getByLabel('Radius for the copy').waitFor();
  await page.keyboard.press('Escape');
  await page.goto(`${WEB_URL}/analyses/compare?a=${runId}&b=${runId}`);
  await page.getByRole('heading', { name: 'Compare radii' }).waitFor();
  await page.getByText('The best place is the same at both radii.').waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: 'Analysis finished' }).waitFor();
  await page.locator('.leaflet-container').waitFor();

  await page.getByRole('list', { name: 'Ranked sites' }).getByRole('listitem').filter({ has: page.getByRole('checkbox') }).first().getByRole('button', { name: /^Show #/ }).click();
  await page.getByRole('link', { name: /^View details/ }).first().click();
  await page.waitForURL(/\/sites\/[0-9a-f-]+$/);
  for (const name of ['Competition', 'Population', 'Roads and access', 'Catchments at 500 m and 1 km', 'Strengths, weak points and risks', 'Save this site'])
    await page.getByRole('heading', { name }).waitFor({ timeout: 30000 });
  await page.getByRole('rowheader', { name: 'Similar places per 10,000 residents' }).waitFor({ timeout: 30000 });
  for (const name of ['How the score adds up', 'Roads and area']) await page.getByRole('heading', { name }).waitFor({ timeout: 30000 });
  await page.getByRole('row', { name: /^Total/ }).waitFor();
  await page.getByText('The sangkat around this site').waitFor({ timeout: 30000 });
  const references = await browser.newPage({ storageState: await page.context().storageState() });
  await references.goto(new URL('/references', page.url()).href);
  await references.getByText(/OCHA COD-AB Cambodia \(CC BY-IGO\)/).waitFor({ timeout: 30000 });
  await references.close();
  await page.getByText('Context only, not scored').waitFor();

  await page.getByLabel('Your note (private)').fill('E2E note: near the school');
  await page.getByRole('button', { name: 'Save site' }).click();
  await page.getByText('Saved.', { exact: true }).waitFor();
  await page.reload();
  await page.getByLabel('Your note (private)').waitFor();
  await page.waitForFunction(() => document.querySelector('textarea')?.value === 'E2E note: near the school');
  await page.getByRole('button', { name: 'Remove from saved' }).click();
  await page.getByText('Removed.', { exact: true }).waitFor();
});

await step('compare, advisor and favorites: compare picked sites, save a choice, ask the advisor, save a note, find it in favorites', async () => {
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('link', { name: /Dashboard/ }).click();
  await page.getByRole('listitem').filter({ hasText: 'E2E Run' }).getByRole('link', { name: 'Open' }).first().click();
  await page.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 30000 });
  await page.getByRole('list', { name: 'Ranked sites' }).getByRole('listitem').first().waitFor();

  const boxes = page.getByRole('checkbox', { name: /^Compare #/ });
  if ((await boxes.count()) < 2) throw new Error('need at least two stored sites to compare');
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  const tray = page.getByRole('complementary', { name: 'Sites picked for comparison' });
  await tray.getByText('2 of 5 sites picked to compare').waitFor();

  await page.getByRole('button', { name: 'Open the advisor' }).click();
  await page.getByRole('heading', { name: 'Ask the advisor' }).waitFor();
  await page.getByRole('button', { name: 'How many sites were checked?' }).click();
  await page.getByText(/usable sites/).waitFor({ timeout: 30000 });
  await page.getByText(/Numbers it used \(\d+\)/).waitFor();
  await page.getByLabel('Your question').fill('What rent should I expect?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await page.getByText(/This information is not available in the current dataset\./).waitFor({ timeout: 30000 });
  await page.keyboard.press('Escape');

  await tray.getByRole('link', { name: 'Compare sites' }).click();
  await page.waitForURL(/\/compare$/);
  for (const name of ['Side by side', 'Score by factor', 'Where they are', 'Your choice']) await page.getByRole('heading', { name }).waitFor({ timeout: 30000 });
  await page.getByRole('rowheader', { name: 'Total score' }).waitFor();
  await page.getByRole('figure', { name: 'Scores by factor for each site' }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.w2o-pin').length >= 2);
  await page.getByRole('radio').first().check();
  await page.getByLabel('Name this comparison').fill('E2E shortlist');
  await page.getByRole('button', { name: 'Save comparison' }).click();
  await page.waitForURL(/\/compare\/[0-9a-f-]+$/);
  await page.getByRole('heading', { name: 'E2E shortlist' }).waitFor();
  if (!(await page.getByRole('radio').first().isChecked())) throw new Error('the preferred site was not kept');
  await page.getByRole('radio').nth(1).check();
  await page.getByText('Saved.', { exact: true }).waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'E2E shortlist' }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('input[type=radio]')[1]?.checked === true);
  await tray.getByRole('button', { name: 'Clear' }).click();

  await nav.getByRole('link', { name: /Dashboard/ }).click();
  await page.getByRole('listitem').filter({ hasText: 'E2E Run' }).getByRole('link', { name: 'Open' }).first().click();
  await page.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 30000 });
  await page.getByRole('list', { name: 'Ranked sites' }).getByRole('listitem').filter({ has: page.getByRole('checkbox') }).first().getByRole('button', { name: /^Show #/ }).click();
  await page.getByRole('link', { name: /^View details/ }).first().click();
  await page.waitForURL(/\/sites\/[0-9a-f-]+$/);
  await page.getByRole('heading', { name: 'Save this site' }).waitFor({ timeout: 30000 });
  await page.getByLabel('Your note (private)').fill('E2E favorite note');
  await page.getByRole('button', { name: 'Save site' }).click();
  await page.getByText('Saved.', { exact: true }).waitFor();

  await nav.getByRole('link', { name: 'Favorites' }).click();
  await page.getByRole('heading', { name: 'Favorites' }).waitFor();
  await page.getByText('E2E favorite note').waitFor({ timeout: 30000 });
  await page.getByText('E2E shortlist').waitFor();
  await page.getByRole('link', { name: 'Open Comparison', exact: true }).first().click();
  await page.getByRole('heading', { name: 'E2E shortlist' }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Delete comparison' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await page.waitForURL(/\/favorites$/);
  await page.getByText('No saved comparisons yet.').waitFor();
  await page.getByRole('button', { name: 'Remove', exact: true }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByText('No saved sites yet').waitFor();
});

await step('reports: create versions, preview, download PDF and CSV, see the paid-plan notice, list and delete', async () => {
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const openRun = async () => {
    await nav.getByRole('link', { name: /Dashboard/ }).click();
    await page.getByRole('listitem').filter({ hasText: 'E2E Run' }).getByRole('link', { name: 'Open' }).first().click();
    await page.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 30000 });
  };
  await openRun();
  await page.getByRole('button', { name: 'Create report' }).click();
  await page.waitForURL(/\/reports\/[0-9a-f-]+$/, { timeout: 60000 });
  await page.getByRole('heading', { name: /E2E Run: report v1/ }).waitFor();
  await page.getByText('Version 1', { exact: true }).waitFor();
  for (const name of ['About this analysis', 'Key results', 'Site by site', 'Data sources, dates and limitations', 'Share a read-only link'])
    await page.getByRole('heading', { name }).waitFor({ timeout: 30000 });
  await page.getByText(/This is a frozen copy/).waitFor();

  const fetchFile = async (linkName) => {
    const href = await page.getByRole('link', { name: linkName }).getAttribute('href');
    return page.request.get(new URL(href, page.url()).toString());
  };
  const pdf = await fetchFile('Download PDF');
  if (pdf.status() !== 200 || !String(pdf.headers()['content-type']).includes('application/pdf')) throw new Error('the PDF did not download');
  if ((await pdf.body()).subarray(0, 5).toString() !== '%PDF-') throw new Error('the download is not a PDF');
  const csv = await fetchFile('Download CSV');
  const csvText = await csv.text();
  if (csv.status() !== 200 || !String(csv.headers()['content-type']).includes('text/csv')) throw new Error('the CSV did not download');
  if (csvText.trim().split(/\r?\n/).length < 2) throw new Error('the CSV has no rows');

  await page.getByText('Sharing needs a paid plan').waitFor({ timeout: 30000 });
  await page.getByRole('link', { name: 'Go to Subscription' }).waitFor();

  await page.getByRole('link', { name: 'Back to the analysis' }).click();
  await page.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Create report' }).click();
  await page.waitForURL(/\/reports\/[0-9a-f-]+$/, { timeout: 60000 });
  await page.getByRole('heading', { name: /E2E Run: report v2/ }).waitFor();
  await page.getByText('Other versions:').waitFor();

  await nav.getByRole('link', { name: 'Reports' }).click();
  await page.getByRole('heading', { name: 'Reports', exact: true }).waitFor();
  await page.getByText('E2E Run: report v1').waitFor();
  await page.getByText('E2E Run: report v2').waitFor();
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
  }
  await page.getByText('No reports created yet').waitFor();
});

await step('help: FAQ, send a question and an incorrect-data report, see them in your messages; the roadmap page is gone', async () => {
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('link', { name: 'Help' }).click();
  await page.getByRole('heading', { name: 'Help', exact: true }).waitFor();
  await page.getByText(/not a forecast of sales/).waitFor();
  await page.getByRole('button', { name: /Plans & quota/ }).click();
  await page.getByText('How do I get a bigger plan?').waitFor();
  await page.getByRole('button', { name: /^All \(7\)/ }).click();
  await page.getByText('You have not sent any messages.').waitFor();

  await page.getByLabel('Subject').fill('Hi');
  await page.getByLabel('Message').fill('short');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByText('Write a subject of at least 3 characters.').waitFor();

  await page.getByLabel('Subject').fill('How do I change my plan?');
  await page.getByLabel('Message').fill('I would like more analyses each month, what do I do?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByText(/The team has your message/).waitFor();
  await page.getByText('How do I change my plan?').waitFor();

  await page.goto(`${WEB_URL}/help?kind=data_error&place=Central%20Market`);
  await page.getByLabel('What is this about?').waitFor();
  if ((await page.getByLabel('What is this about?').inputValue()) !== 'data_error') throw new Error('the report form did not open as incorrect data');
  if ((await page.getByLabel('Place or business (optional)').inputValue()) !== 'Central Market') throw new Error('the place was not prefilled');
  await page.getByLabel('Subject').fill('Cafe near the market closed');
  await page.getByLabel('Message').fill('The cafe on the north side of the market closed last month.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByText(/The team has your message/).waitFor();
  await page.getByText('Cafe near the market closed').waitFor();
  await page.getByRole('listitem').getByText('Incorrect data', { exact: true }).first().waitFor();

  if ((await nav.getByRole('link', { name: 'Coming next' }).count()) !== 0) throw new Error('the roadmap link must be gone from the navigation');
  const gone = await page.goto(`${WEB_URL}/roadmap`);
  if (gone && gone.status() !== 404) throw new Error(`/roadmap should answer 404, got ${gone.status()}`);
});

await step('settings: change the email by the dev inbox, sign in with it, and download your data', async () => {
  const oldEmail = account.email;
  const newEmail = `e2e-moved-${Date.now()}@where2open.test`;
  await page.goto(`${WEB_URL}/settings`);
  await page.getByRole('heading', { name: 'Email address' }).waitFor();
  await page.getByLabel('New email address').fill(newEmail);
  await page.getByLabel('Password to confirm the change').fill('wrong-password-123');
  await page.getByRole('button', { name: 'Send confirmation link' }).click();
  await page.getByText('The password is not correct.').first().waitFor();
  await page.getByLabel('Password to confirm the change').fill(account.password);
  await page.getByRole('button', { name: 'Send confirmation link' }).click();
  await page.getByText(/Check the new address for a confirmation link/).waitFor();

  const inbox = await (await fetch(`${WEB_URL}/api/dev/inbox?email=${encodeURIComponent(newEmail)}`)).json();
  const link = new URL(inbox.items[0].link);
  await page.goto(`${WEB_URL}${link.pathname}${link.search}`);
  await page.getByRole('heading', { name: 'Email changed' }).waitFor({ timeout: 30000 });
  await page.getByRole('link', { name: 'Go to sign in' }).click();
  await page.waitForURL(/\/login/);
  await page.getByLabel('Email').fill(oldEmail);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('alert').waitFor();
  await page.getByLabel('Email').fill(newEmail);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/dashboard$/);
  account.email = newEmail;

  await page.goto(`${WEB_URL}/settings`);
  const href = await page.getByRole('link', { name: 'Download my data' }).getAttribute('href');
  const res = await page.request.get(new URL(href, page.url()).toString());
  if (res.status() !== 200 || !String(res.headers()['content-disposition']).includes('where2open-my-data.json')) throw new Error('the data download did not work');
  const text = await res.text();
  const data = JSON.parse(text);
  if (data.profile.email !== newEmail) throw new Error('the export has the wrong profile');
  if (!data.runs.some((r) => r.name === 'E2E Run')) throw new Error('the export is missing the analysis');
  if (data.supportMessages.length !== 2) throw new Error('the export is missing the messages');
  if (/passwordHash|password_hash|tokenHash|scrypt/i.test(text)) throw new Error('the export has secrets in it');
});

await step('area explorer: 105 sangkats, filters, ranking by what matters, the area card, the type gap and the khan view', async () => {
  await page.goto(`${WEB_URL}/areas`);
  await page.getByRole('heading', { name: 'Area explorer', level: 1 }).waitFor({ timeout: 30000 });
  await page.getByText('Showing 105 of 105').waitFor({ timeout: 30000 });
  await page.getByRole('checkbox', { name: 'High', exact: true }).check();
  await page.getByText('Showing 18 of 105').waitFor();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByText('Showing 105 of 105').waitFor();

  await page.getByRole('checkbox', { name: 'Many people live here' }).check();
  await page.getByRole('columnheader', { name: /Match/ }).waitFor();
  const first = await page.getByRole('table').locator('tbody tr').first().locator('th button').innerText();
  if (first !== 'Stueng Mean Chey Ti Pir') throw new Error(`the most populated sangkat should come first, got ${first}`);

  await page.getByRole('button', { name: first }).click();
  await page.getByRole('heading', { name: 'About this area' }).waitFor({ timeout: 30000 });
  await page.getByText(/OCHA COD-AB Cambodia \(CC BY-IGO\)/).first().waitFor({ timeout: 30000 });
  await page.getByText('Mapped places by category').waitFor();

  await page.getByRole('combobox', { name: /Compare with a business type/ }).selectOption({ label: 'Specialty Café' });
  await page.getByRole('columnheader', { name: /Gap to the city rate/ }).waitFor({ timeout: 30000 });
  await page.getByText(/not proof of unmet demand/).first().waitFor({ timeout: 30000 });

  await page.getByRole('radio', { name: 'Khans' }).check();
  await page.getByText('Showing 14 of 14').waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Boeng Keng Kang' }).click();
  await page.getByRole('button', { name: 'Show its sangkats' }).click();
  await page.getByRole('radio', { name: 'Sangkats' }).waitFor();
});

await step('logging out returns to sign-in and protects the app', async () => {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await page.waitForURL(`${WEB_URL}/`);
  await page.getByRole('heading', { name: 'Find the right place. Make smarter decisions.' }).waitFor();
  await page.goto(`${WEB_URL}/dashboard`);
  await page.waitForURL(/\/login\?next=/);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/dashboard$/);
});

await step('loads with a map, the business type and the empty state', async () => {
  await openWorkbench();
  await page.getByRole('heading', { name: 'Site analysis' }).waitFor();
  await page.locator('.leaflet-container').waitFor();
  await page.getByLabel('Business type').waitFor();
  await page.getByText('Nothing scored yet').waitFor();
  const chosen = await page.locator('#type').evaluate((el) => el.selectedOptions[0]?.textContent);
  if (chosen !== 'Specialty Café') throw new Error(`business type is ${chosen}`);
});

await step('offers the ten radii, defaults to 1 km and warns outside the reliable range', async () => {
  const options = await page.locator('#radius option').allTextContents();
  const expected = ['50 m (a few steps)', '100 m (very small)', '300 m (a few minutes on foot)', '500 m (a short walk)', '1 km (recommended for cafés)', '1.5 km', '2 km', '3 km', '5 km (very wide)', '10 km (very wide)'];
  if (JSON.stringify(options) !== JSON.stringify(expected)) throw new Error(`radius options were ${JSON.stringify(options)}`);
  if ((await page.locator('#radius').inputValue()) !== '1000') throw new Error('the default radius is not 1 km');
  if (await page.getByRole('note').count()) throw new Error('a radius warning is shown at 1 km');
  await page.locator('#radius').selectOption('50');
  await page.getByRole('note').filter({ hasText: 'Below the population data resolution' }).waitFor();
  await page.locator('#radius').selectOption('100');
  await page.getByRole('note').filter({ hasText: 'Below the population data resolution' }).waitFor();
  await page.locator('#radius').selectOption('10000');
  await page.getByRole('note').filter({ hasText: 'Larger than a typical walking or short-ride catchment' }).waitFor();
  await page.locator('#radius').selectOption('1000');
  await page.getByRole('note').waitFor({ state: 'detached' });
});

await step('scores at 10 km and shows the wide-catchment warning', async () => {
  await page.locator('#radius').selectOption('10000');
  await scoreCoords(sites['bkk1-st282'].lat, sites['bkk1-st282'].lng);
  await page.getByRole('heading', { name: 'Pin A' }).waitFor({ timeout: 60000 });
  await page.getByLabel(/Suitability \d+ out of 100/).waitFor({ timeout: 60000 });
  await page.getByText('scores across the city become similar').first().waitFor();
  await page.getByRole('button', { name: 'Remove' }).first().click();
  await page.locator('#radius').selectOption('1000');
});

await step('opens the data and limitations panel with all datasets, licences and limits, and closes it', async () => {
  await page.getByRole('button', { name: 'Data and limitations' }).click();
  const dialog = page.getByRole('dialog', { name: 'Data and limitations' });
  await dialog.waitFor();
  await dialog.getByRole('cell', { name: /OpenStreetMap contributors, ODbL 1\.0/ }).first().waitFor({ timeout: 15000 });
  const rows = await dialog.getByRole('table').locator('tbody tr').count();
  if (rows !== 7) throw new Error(`expected 7 datasets, got ${rows}`);
  for (const name of ['places', 'khan_boundaries', 'major_roads', 'street_network', 'population_grid_2020', 'osm_water']) await dialog.getByRole('rowheader', { name: new RegExp(name) }).waitFor();
  await dialog.getByText(/CC BY 4\.0/).first().waitFor();
  await dialog.getByText(/not a forecast of sales, profit or success/).waitFor();
  await dialog.getByText(/never counted as zero/).waitFor();
  await shot(page, '00-data-panel');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
});

await step('shows OpenStreetMap attribution and competitor and khan layers', async () => {
  await page.locator('.leaflet-control-attribution', { hasText: 'OpenStreetMap' }).waitFor();
  await page.getByText(/\d+ shown/).first().waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll('.leaflet-overlay-pane path, .leaflet-overlay-pane canvas').length > 0);
});

await step('clicking the map drops a pin and scores it with five factor bars', async () => {
  const box = await page.locator('.leaflet-container').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.getByRole('heading', { name: 'Pin A' }).waitFor({ timeout: 20000 });
  await page.getByLabel(/Suitability \d+ out of 100/).waitFor({ timeout: 20000 });
  const meters = await page.getByRole('meter').count();
  if (meters !== 5) throw new Error(`expected 5 factor meters, got ${meters}`);
  await page.getByText('Why this score').waitFor();
  await page.getByText('Open data used').waitFor();
  await page.getByText('Read before relying on this').waitFor();
  await page.locator('.w2o-pin', { hasText: 'A' }).waitFor();
  await shot(page, '01-scored');
});

await step('scores Sen Sok by coordinates and matches the known score', async () => {
  await scoreCoords(sites['sensok-st1003'].lat, sites['sensok-st1003'].lng);
  await page.getByRole('heading', { name: 'Pin B' }).waitFor({ timeout: 20000 });
  await page.getByLabel('Suitability 35 out of 100').waitFor({ timeout: 20000 });
  await page.getByText('Sen Sok khan').waitFor();
  await shot(page, '02-sensok');
});

await step('reports an error clearly for a point outside Phnom Penh', async () => {
  await scoreCoords(48.85, 2.35);
  await page.getByRole('heading', { name: 'Pin C' }).waitFor({ timeout: 20000 });
  await page.getByRole('alert').filter({ hasText: 'outside the mapped Phnom Penh area' }).waitFor();
  await page.getByRole('button', { name: 'Remove this pin' }).click();
  await page.getByRole('button', { name: /^Pin C/ }).waitFor({ state: 'detached' });
});

await step('rejects nonsense coordinates in the form', async () => {
  await scoreCoords(500, 104);
  await page.getByText(/Latitude must be between -90 and 90/).waitFor();
});

await step('compares the selected sites and re-ranks with what-if sliders without changing stored scores', async () => {
  await page.getByRole('button', { name: /^Pin A/ }).click();
  await page.getByLabel(/Include in comparison/).check();
  await page.getByRole('button', { name: /^Pin B/ }).click();
  await page.getByLabel(/Include in comparison/).check();
  await page.getByRole('tab', { name: /Compare/ }).click();
  await page.getByRole('button', { name: 'Compare 2 sites' }).click();
  await page.getByRole('table').waitFor();
  const rows = await page.getByRole('table').locator('tbody tr').count();
  if (rows !== 2) throw new Error(`expected 2 comparison rows, got ${rows}`);
  const firstTotal = await page.getByRole('table').locator('tbody tr').first().locator('td').nth(2).innerText();
  await page.getByLabel('Population', { exact: false }).first().waitFor();
  const before = await page.getByRole('list', { name: 'What-if ranking' }).innerText();
  for (const name of ['Population', 'Target customers', 'Accessibility', 'Commercial facilities']) {
    await page.locator(`input[type=range]`).nth(['Population', 'Target customers', 'Competition', 'Accessibility', 'Commercial facilities'].indexOf(name)).fill('0');
  }
  const after = await page.getByRole('list', { name: 'What-if ranking' }).innerText();
  if (before === after) throw new Error('what-if ranking did not react to the sliders');
  const storedAfter = await page.getByRole('table').locator('tbody tr').first().locator('td').nth(2).innerText();
  if (storedAfter !== firstTotal) throw new Error('stored totals changed while moving sliders');
  await page.getByRole('button', { name: 'Reset to preset weights' }).click();
  await shot(page, '03-compare');
});

await step('answers "why is A better than B" with cited fields and caveats', async () => {
  await page.getByRole('tab', { name: 'Ask why' }).click();
  await page.getByText(/Site A = pin A, Site B = pin B/).waitFor();
  await page.getByRole('button', { name: 'Why is Site A better than Site B?' }).click();
  await page.getByText(/points ahead of Site B/).waitFor({ timeout: 15000 });
  await page.getByText('Rule-based, no language model').waitFor();
  await page.getByText(/Fields this answer cites \(\d+\)/).click();
  await page.locator('code', { hasText: 'comparison.gapToSecond' }).waitFor();
  await page.getByText(/not a prediction of sales, profit or success/).first().waitFor();
  await shot(page, '04-ask');
});

await step('refuses questions the data cannot answer', async () => {
  await page.getByLabel('Your question').fill('How much rent can I afford?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await page.getByText(/no rent, price, sales or profit data/).waitFor();
});

await step('population grid asks for zoom, then shows the WorldPop attribution', async () => {
  await page.getByLabel('Population grid (WorldPop)').check();
  await page.getByText(/Zoom in to level 14/).waitFor();
  await page.locator('.leaflet-control-attribution', { hasText: 'WorldPop' }).waitFor();
  const box = await page.locator('.leaflet-container').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -400);
  await page.getByText('Residents per cell').waitFor();
  await page.getByText(/\d[\d,]* shown/).nth(1).waitFor({ timeout: 20000 });
  await shot(page, '05-popgrid');
});

await step('streets layer is display only: it asks for zoom or shows a count, and can be switched off', async () => {
  await page.getByLabel('Streets (display only)').check();
  const row = page.locator('li', { has: page.getByLabel('Streets (display only)') });
  await row.getByText(/Zoom in to level 15 to see the streets|\d[\d,]* shown/).waitFor({ timeout: 20000 });
  await page.getByLabel('Streets (display only)').uncheck();
  await row.getByText(/Zoom in to level 15 to see the streets|\d[\d,]* shown/).waitFor({ state: 'detached' });
});

await step('demo flow: loads the three labelled demo candidates, compares them, flips the what-if, asks why', async () => {
  await openWorkbench();
  await page.getByRole('button', { name: /Load demo sites/ }).click();
  await page.getByText(/Loaded 3 demo candidates/).waitFor({ timeout: 15000 });
  const expected = [['A', 88, 'Chamkar Mon'], ['B', 35, 'Sen Sok'], ['C', 79, 'Toul Kork']];
  for (const [letter, total, khan] of expected) {
    await page.getByRole('button', { name: `Pin ${letter} · ${total}` }).click();
    await page.getByLabel(`Suitability ${total} out of 100`).waitFor();
    await page.getByText('Demo candidate', { exact: true }).waitFor();
    await page.getByText(khan, { exact: true }).first().waitFor();
    await page.getByLabel(/Include in comparison/).check();
  }
  await page.getByRole('tab', { name: /Compare/ }).click();
  await page.getByRole('button', { name: 'Compare 3 sites' }).click();
  await page.getByRole('table').waitFor();
  const order = await page.getByRole('table').locator('tbody tr').evaluateAll((rows) => rows.map((r) => r.querySelectorAll('td')[2].textContent?.trim().slice(0, 2)));
  if (order.join(',') !== '88,79,35') throw new Error(`stored ranking was ${order.join(',')}`);
  const sliders = page.locator('input[type=range]');
  await sliders.nth(0).fill('0');
  await sliders.nth(4).fill('0');
  const top = await page.getByRole('list', { name: 'What-if ranking' }).locator('li').first().innerText();
  if (!/Pin C/.test(top)) throw new Error(`what-if leader was "${top}", expected Pin C (Toul Kork)`);
  await page.getByRole('button', { name: 'Reset to preset weights' }).click();
  await page.getByRole('tab', { name: 'Ask why' }).click();
  await page.getByRole('button', { name: 'Why is Site A better than Site B?' }).click();
  await page.getByText(/points ahead of Site C/).waitFor({ timeout: 15000 });
  await shot(page, '07-demo');
});

await step('works on a phone-sized screen without horizontal scroll', async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) throw new Error(`page scrolls sideways by ${overflow}px`);
  await shot(page, '06-mobile');
});

await step('delete account: needs the password and the word DELETE, removes the account and signs out', async () => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await page.goto(`${WEB_URL}/settings`);
  await page.getByRole('heading', { name: 'Delete account' }).waitFor();
  const button = page.getByRole('button', { name: 'Delete my account' });
  if (!(await button.isDisabled())) throw new Error('delete is enabled before confirming');
  await page.getByLabel('Password to confirm the deletion').fill('wrong-password-123');
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await button.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click();
  await page.getByText('The password is not correct.').last().waitFor();
  await page.getByLabel('Password to confirm the deletion').fill(account.password);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click();
  await page.waitForURL(/\/login|\/$/, { timeout: 30000 });
  const login = await fetch(`${WEB_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: account.email, password: account.password }),
  });
  if (login.status !== 401) throw new Error(`the deleted account could still sign in (${login.status})`);
});

const realErrors = consoleErrors.filter((e) => !/tile\.openstreetmap|favicon|ERR_BLOCKED|Failed to load resource/.test(e));
if (realErrors.length) {
  failures++;
  log.push(`FAIL browser console errors:\n     ${realErrors.slice(0, 5).join('\n     ')}`);
} else log.push('ok   no browser console errors');

await browser.close();
console.log(log.join('\n'));
process.exit(failures ? 1 : 0);
