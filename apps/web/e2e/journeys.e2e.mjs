// Role journeys in a real browser: a free user who reaches the quota wall, an admin who upgrades them and handles
// their message, and a suspension. Also a basic accessibility sweep of the signed-in pages.
// Needs the API, web app and the local Docker database (the script promotes one test user to admin through psql).
// Never run it against a shared or hosted database.
//   WEB_URL=http://localhost:3100 pnpm --filter @where2open/web e2e:journeys
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';

const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3000';
const DB_CONTAINER = process.env.E2E_DB_CONTAINER ?? 'demo-db-1';
const DB_NAME = process.env.E2E_DB_NAME ?? 'where2open_test';
const PASSWORD = 'journey-password-123';
const stamp = Date.now();
const people = {
  free: { email: `e2e-free-${stamp}@where2open.test`, name: 'Journey Free' },
  admin: { email: `e2e-admin-${stamp}@where2open.test`, name: 'Journey Admin' },
};

function sql(statement) {
  execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'where2open', '-d', DB_NAME, '-v', 'ON_ERROR_STOP=1', '-c', statement], { stdio: 'pipe' });
}

let failures = 0;
const log = [];
async function step(name, fn) {
  process.stderr.write(`start ${name}\n`);
  try {
    await fn();
    log.push(`ok   ${name}`);
  } catch (e) {
    failures++;
    log.push(`FAIL ${name}\n     ${String(e.message).split('\n').slice(0, 4).join(' | ')}`);
  }
}

const browser = await chromium.launch({ headless: true, ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) });
const consoleErrors = [];
const cspViolations = [];
let runId;
async function newPerson() {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  await context.addInitScript(() => window.localStorage.setItem('w2o.quickGuideDismissed', '1'));
  const page = await context.newPage();
  await page.exposeFunction('__reportCsp', (text) => cspViolations.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => window.__reportCsp(`${e.violatedDirective} ${e.blockedURI} on ${location.pathname}`));
  });
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  return page;
}

async function register(person) {
  const post = (path, body) => fetch(`${WEB_URL}/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const registered = await post('/auth/register', { fullName: person.name, email: person.email, password: PASSWORD, acceptTerms: true });
  if (registered.status !== 202) throw new Error(`register answered ${registered.status}`);
  const inbox = await (await fetch(`${WEB_URL}/api/dev/inbox?email=${encodeURIComponent(person.email)}`)).json();
  const token = new URL(inbox.items[0].link).searchParams.get('token');
  if ((await post('/auth/verify-email', { token })).status !== 200) throw new Error('verify failed');
}

async function signIn(page, person) {
  await page.goto(`${WEB_URL}/login`);
  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/(onboarding|dashboard)$/);
  if (/onboarding$/.test(page.url())) {
    await page.getByRole('button', { name: 'Continue to dashboard' }).click();
    await page.waitForURL(/\/dashboard$/);
  }
}

const api = (page, path, init = {}) =>
  page.evaluate(
    async ([p, i]) => {
      const res = await fetch(`/api${p}`, { ...i, credentials: 'include', headers: { 'content-type': 'application/json' }, body: i.body ? JSON.stringify(i.body) : undefined });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null };
    },
    [path, init],
  );

const user = await newPerson();
const admin = await newPerson();

await step('both people register and sign in; one is made an admin', async () => {
  await register(people.free);
  await register(people.admin);
  sql(`UPDATE users SET role = 'admin' WHERE email = '${people.admin.email}'`);
  await signIn(user, people.free);
  await signIn(admin, people.admin);
  const nav = admin.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('link', { name: 'Admin' }).waitFor();
  if ((await user.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Admin' }).count()) !== 0)
    throw new Error('an ordinary user sees the Admin link');
});

await step('free user: uses the whole monthly quota and hits the wall with a clear message', async () => {
  sql(
    `INSERT INTO usage_records (user_id, kind, status, period_start) SELECT u.id, 'analysis_run', 'committed', date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' FROM users u, generate_series(1, 5) WHERE u.email = '${people.free.email}'`,
  );
  await user.goto(`${WEB_URL}/subscription`);
  await user.getByRole('heading', { name: 'Current plan: Free' }).waitFor();
  await user.getByText('5 of 5 analyses used (100%)').waitFor();
  await user.getByText('0 remaining').waitFor();
  await user.getByText(/You have used all analyses this month/).first().waitFor();
  const areas = (await api(user, '/areas')).body;
  const districtId = areas.districts[0].id;
  const created = await api(user, '/analysis-runs', { method: 'POST', body: { name: 'Quota wall', businessTypeId: 'specialty-cafe' } });
  await api(user, `/analysis-runs/${created.body.id}`, {
    method: 'PATCH',
    body: { step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId }, preferences: { radiusM: 1000 } } },
  });
  const blocked = await api(user, `/analysis-runs/${created.body.id}/generate`, { method: 'POST' });
  if (blocked.status !== 403 || blocked.body.error.code !== 'quota_exceeded') throw new Error(`expected the quota wall, got ${blocked.status}`);
  await user.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Dashboard' }).click();
  await user.getByText('Quota wall').first().waitFor();
});

await step('free user: asks for the Business plan and sees the request waiting', async () => {
  await user.goto(`${WEB_URL}/subscription`);
  await user.getByRole('button', { name: 'Request Business plan' }).click();
  await user.getByLabel('Reason for the request (optional)').fill('I compare many sites each month.');
  await user.getByRole('button', { name: 'Send request' }).click();
  await user.getByText(/Your request for Business is Pending/).waitFor();
  await user.getByText('Your request was sent. You can follow it below.').waitFor();
  const still = (await api(user, '/me/subscription')).body;
  if (still.plan.code !== 'free') throw new Error('a request must not change the plan');
});

await step('admin: finds the request, approves it with an end date, and the audit log records it', async () => {
  await admin.goto(`${WEB_URL}/admin`);
  await admin.getByRole('tab', { name: 'Requests' }).click();
  await admin.getByLabel('Status', { exact: true }).selectOption('all');
  await admin.getByLabel('Sort', { exact: true }).selectOption('newest');
  const card = admin.getByRole('listitem').filter({ hasText: people.free.email }).first();
  await card.getByRole('button', { name: 'Details' }).click();
  await card.getByLabel('Agreed amount').fill('20');
  await card.getByLabel('Message to the customer (shown to them)').fill('Paid by bank transfer');
  await card.getByRole('button', { name: 'Approve terms' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Approve terms' }).click();
  await card.getByText('Activate the subscription').waitFor();
  await card.getByLabel('Activate without a verified payment (needs a message)').check();
  await card.getByRole('button', { name: 'Activate', exact: true }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Activate', exact: true }).click();
  await card.getByText('Activated').first().waitFor();
  await admin.getByRole('tab', { name: 'Business types' }).click();
  await admin.getByText('Hand-tuned', { exact: true }).first().waitFor();
  await admin.getByRole('button', { name: /Switch on Pharmacy|Switch off Pharmacy/ }).waitFor();
  await admin.getByRole('tab', { name: 'Audit log' }).click();
  await admin.getByRole('listitem').filter({ hasText: 'Activated a subscription' }).first().waitFor();
});

await step('business user: sees the new plan, a bigger quota, and the wall is gone', async () => {
  await user.goto(`${WEB_URL}/subscription`);
  await user.getByRole('heading', { name: 'Current plan: Business' }).waitFor();
  await user.getByText(/of 100 analyses used/).waitFor();
  const dash = await api(user, '/analysis-runs');
  const draft = dash.body.items.find((r) => r.name === 'Quota wall');
  const queued = await api(user, `/analysis-runs/${draft.id}/generate`, { method: 'POST' });
  if (queued.status !== 202) throw new Error(`generate answered ${queued.status}`);
  let status = 'queued';
  for (let i = 0; i < 180 && !['done', 'failed', 'cancelled'].includes(status); i++) {
    await user.waitForTimeout(1000);
    status = (await api(user, `/analysis-runs/${draft.id}`)).body.status;
  }
  if (status !== 'done') throw new Error(`the analysis ended as ${status}`);
  runId = draft.id;
});

await step('support: the user writes a message, the admin answers it, the user reads the reply', async () => {
  await user.goto(`${WEB_URL}/help`);
  await user.getByLabel('Subject').fill('Journey question');
  await user.getByLabel('Message').fill('How long does an analysis take for the whole city?');
  await user.getByRole('button', { name: 'Send', exact: true }).click();
  await user.getByText(/The team has your message/).waitFor();

  await admin.goto(`${WEB_URL}/admin`);
  await admin.getByRole('tab', { name: 'Support inbox' }).click();
  const card = admin.getByRole('listitem').filter({ hasText: 'Journey question' });
  await card.getByLabel('Status').selectOption('resolved');
  await card.getByLabel('Reply note (the user sees it)').fill('About two minutes for the whole city.');
  await card.getByRole('button', { name: 'Save' }).click();
  await card.getByText('Saved.').waitFor();

  await user.reload();
  await user.getByText('About two minutes for the whole city.').waitFor();
  await user.getByRole('listitem').filter({ hasText: 'Journey question' }).getByText('Resolved').waitFor();
});

await step('admin: suspends the user, who is signed out at once and cannot sign in, then reactivates', async () => {
  await admin.goto(`${WEB_URL}/admin`);
  await admin.getByRole('tab', { name: 'Users' }).click();
  await admin.getByLabel('Search by name or email').fill(people.free.email);
  const row = admin.getByRole('listitem').filter({ hasText: people.free.email });
  await row.getByRole('button', { name: 'Details' }).click();
  await row.getByRole('button', { name: 'Suspend', exact: true }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Suspend', exact: true }).click();
  await row.getByText('Suspended', { exact: true }).waitFor();

  if ((await api(user, '/me')).status !== 401) throw new Error('the suspended user still has a session');
  const attempt = await fetch(`${WEB_URL}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: people.free.email, password: PASSWORD }) });
  if (attempt.status !== 401) throw new Error(`a suspended user could sign in (${attempt.status})`);

  await row.getByRole('button', { name: 'Reactivate' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Reactivate' }).click();
  await row.getByText('Suspended', { exact: true }).waitFor({ state: 'detached' });
  await signIn(user, people.free);
});

await step('an ordinary user cannot open the admin console', async () => {
  await user.goto(`${WEB_URL}/admin`);
  await user.getByText('You do not have access to this page.').waitFor();
});

await step('accessibility basics hold on every signed-in page: language, one h1, names on controls, landmarks', async () => {
  const pages = ['/dashboard', '/analyze', '/areas', '/favorites', '/reports', '/notifications', '/trash', '/subscription', '/settings', '/help'];
  const problems = [];
  for (const path of pages) {
    await user.goto(`${WEB_URL}${path}`);
    await user.locator('main, [role=main], h1').first().waitFor({ timeout: 30000 });
    await user.waitForTimeout(500);
    const found = await user.evaluate(() => {
      const out = [];
      const name = (el) =>
        (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim() ||
        (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent?.trim()) ||
        el.closest('label')?.textContent?.trim() ||
        (el.getAttribute('aria-labelledby') && document.getElementById(el.getAttribute('aria-labelledby'))?.textContent?.trim()) ||
        '';
      if (!document.documentElement.lang) out.push('html has no lang');
      if (document.querySelectorAll('h1').length !== 1) out.push(`${document.querySelectorAll('h1').length} h1 headings`);
      if (!document.querySelector('main, [role=main]')) out.push('no main landmark');
      if (!document.querySelector('nav, [role=navigation]')) out.push('no navigation landmark');
      for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea')) {
        if (el.closest('.leaflet-container')) continue;
        if (!name(el)) out.push(`${el.tagName.toLowerCase()} without a name: ${el.outerHTML.slice(0, 80)}`);
      }
      for (const img of document.querySelectorAll('img')) if (!img.hasAttribute('alt')) out.push('img without alt');
      return out;
    });
    for (const f of found) problems.push(`${path}: ${f}`);
  }
  if (problems.length) throw new Error(problems.slice(0, 6).join(' ; '));
});

async function axeIssues(page, label) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(200);
  let result;
  try {
    result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  } finally {
    await page.emulateMedia({ reducedMotion: null });
  }
  return result.violations
    .filter((v) => ['serious', 'critical'].includes(v.impact))
    .map((v) => `${label}: ${v.id} (${v.impact}), ${v.nodes.length} place(s), for example ${v.nodes[0].target.join(' ')}`);
}

await step('settings: preferences and notification choices persist, other devices are signed out, the page passes axe', async () => {
  await user.goto(`${WEB_URL}/settings`);
  await user.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  for (const name of ['Profile', 'Email', 'Password', 'Security', 'Sessions', 'Notifications', 'Preferences', 'Privacy & data', 'Delete account']) {
    await user.getByRole('navigation', { name: 'Settings sections' }).getByRole('link', { name, exact: true }).waitFor();
  }

  const saveProfile = user.getByRole('button', { name: 'Save profile' });
  if (!(await saveProfile.isDisabled())) throw new Error('Save profile is enabled although nothing changed');
  await user.getByLabel('Time zone', { exact: true }).selectOption('Asia/Tokyo');
  await saveProfile.click();
  await user.getByText('Profile saved.').waitFor();

  await user.getByLabel('Date format', { exact: true }).selectOption('ymd');
  await user.getByRole('button', { name: 'Save preferences' }).click();
  await user.getByText('Preferences saved.').waitFor();

  const analysisDone = user.getByRole('switch', { name: /^Analysis completed/ });
  await analysisDone.uncheck();
  await user.getByRole('button', { name: 'Save notification settings' }).click();
  await user.getByText('Notification settings saved.').waitFor();

  await user.getByLabel('Current password', { exact: true }).fill('whatever-123456');
  await user.getByLabel('New password', { exact: true }).fill('another-password-123');
  await user.getByLabel('Confirm new password', { exact: true }).fill('does-not-match');
  await user.getByRole('button', { name: 'Change password' }).click();
  await user.getByText('The two passwords do not match.').waitFor();

  await user.reload();
  await user.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  if ((await user.getByLabel('Time zone', { exact: true }).inputValue()) !== 'Asia/Tokyo') throw new Error('the time zone did not persist');
  if ((await user.getByLabel('Date format', { exact: true }).inputValue()) !== 'ymd') throw new Error('the date format did not persist');
  await user.getByRole('switch', { name: /^Analysis completed/ }).waitFor();
  if (await user.getByRole('switch', { name: /^Analysis completed/ }).isChecked()) throw new Error('the notification choice did not persist');
  if (!(await user.getByRole('switch', { name: /^Analysis failed or cancelled/ }).isChecked())) throw new Error('an untouched notification choice changed');

  const login = await fetch(`${WEB_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: people.free.email, password: PASSWORD }),
  });
  if (login.status !== 200) throw new Error(`second sign-in answered ${login.status}`);
  const otherCookie = login.headers.getSetCookie()[0].split(';')[0];
  const asOther = () => fetch(`${WEB_URL}/api/me`, { headers: { cookie: otherCookie } });
  if ((await asOther()).status !== 200) throw new Error('the second session does not work');

  await user.reload();
  await user.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  await user.getByText('This device', { exact: true }).waitFor();
  await user.getByRole('button', { name: 'Sign out all other devices' }).click();
  await user.getByRole('dialog').getByRole('button', { name: 'Sign out all other devices' }).click();
  await user.getByText(/other devices? w(as|ere) signed out/).first().waitFor();
  if ((await asOther()).status !== 401) throw new Error('the other device is still signed in');
  if ((await api(user, '/me')).status !== 200) throw new Error('this device was signed out');

  await user.getByText('Signed in', { exact: true }).first().waitFor();
  const issues = await axeIssues(user, 'settings');
  if (issues.length) throw new Error(issues.join(' ; '));

  const frame = () =>
    user.evaluate(() => {
      const aside = document.querySelector('aside');
      return {
        windowY: window.scrollY,
        extra: document.documentElement.scrollHeight - window.innerHeight,
        asideSideways: aside ? aside.scrollWidth - aside.clientWidth : 0,
      };
    });
  await user.getByRole('navigation', { name: 'Settings sections' }).getByRole('link', { name: 'Delete account', exact: true }).click();
  await user.waitForTimeout(700);
  await user.evaluate(() => document.querySelector('main').scrollTo(0, 1e6));
  await user.waitForTimeout(400);
  const bottom = await frame();
  if (bottom.windowY !== 0 || bottom.extra > 1) throw new Error(`the window scrolled at the bottom of settings: ${JSON.stringify(bottom)}`);
  if (await user.evaluate(() => getComputedStyle(document.querySelector('aside')).overflowX) !== 'hidden') throw new Error('the sidebar can scroll sideways');
  if ((await user.getByRole('navigation', { name: 'Settings sections' }).locator('a[aria-current]').innerText()) !== 'Delete account') throw new Error('the section list does not follow the bottom of the page');

  await user.setViewportSize({ width: 390, height: 800 });
  await user.waitForTimeout(400);
  const overflow = await user.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) throw new Error(`settings scrolls sideways by ${overflow}px on a phone`);
  await user.evaluate(() => document.querySelector('main').scrollTo(0, 900));
  await user.waitForTimeout(400);
  const gap = await user.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Settings sections"]').getBoundingClientRect();
    return nav.top - document.querySelector('main').getBoundingClientRect().top;
  });
  await user.setViewportSize({ width: 1360, height: 860 });
  if (Math.abs(gap) > 2) throw new Error(`the section tabs are not frozen at the top on a phone (gap ${gap}px)`);
});

await step('subscription: wide screens get the section list on the left, phones keep frozen tabs', async () => {
  await user.goto(`${WEB_URL}/subscription`);
  const nav = user.getByRole('navigation', { name: 'Sections on this page' });
  await nav.waitFor();
  await user.getByRole('heading', { name: 'Current Plan & Usage Summary' }).waitFor({ timeout: 30000 });
  const wide = await user.evaluate(() => {
    const n = document.querySelector('nav[aria-label="Sections on this page"]').getBoundingClientRect();
    const h = [...document.querySelectorAll('h2')].find((e) => /Current Plan/.test(e.textContent)).getBoundingClientRect();
    return { navRight: n.right, contentLeft: h.left, navWidth: n.width };
  });
  if (!(wide.navRight <= wide.contentLeft && wide.navWidth < 260)) throw new Error(`the section list is not a left column: ${JSON.stringify(wide)}`);
  await user.evaluate(() => document.querySelector('main').scrollTo(0, 1e6));
  await user.waitForTimeout(400);
  const win = await user.evaluate(() => ({ y: window.scrollY, extra: document.documentElement.scrollHeight - window.innerHeight }));
  if (win.y !== 0 || win.extra > 1) throw new Error(`the window scrolled on subscription: ${JSON.stringify(win)}`);

  await user.setViewportSize({ width: 390, height: 800 });
  await user.waitForTimeout(400);
  await user.evaluate(() => document.querySelector('main').scrollTo(0, 900));
  await user.waitForTimeout(400);
  const gap = await user.evaluate(
    () => document.querySelector('nav[aria-label="Sections on this page"]').getBoundingClientRect().top - document.querySelector('main').getBoundingClientRect().top,
  );
  await user.setViewportSize({ width: 1360, height: 860 });
  if (Math.abs(gap) > 2) throw new Error(`the tabs are not frozen on a phone (gap ${gap}px)`);
});

await step('appearance: dark theme and number format save, persist across a reload, and pass axe', async () => {
  await user.goto(`${WEB_URL}/settings`);
  await user.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  await user.getByLabel('Appearance', { exact: true }).selectOption('dark');
  await user.getByLabel('Number format', { exact: true }).selectOption('dot_comma');
  await user.getByText('Example: 1.234.567,8').waitFor();
  await user.getByRole('button', { name: 'Save preferences' }).click();
  await user.getByText('Preferences saved.').waitFor();
  const theme = () => user.evaluate(() => document.documentElement.dataset.theme);
  if ((await theme()) !== 'dark') throw new Error('the page did not switch to dark after saving');
  await user.reload();
  await user.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  if ((await theme()) !== 'dark') throw new Error('dark did not persist across a reload');
  const bg = await user.evaluate(() => getComputedStyle(document.body).backgroundColor);
  if (bg === 'rgb(241, 245, 249)') throw new Error('the body is still light in dark mode');

  const problems = [];
  for (const path of ['/settings', '/dashboard', '/subscription', '/areas', '/favorites', '/notifications', '/help', '/reports']) {
    await user.goto(`${WEB_URL}${path}`);
    await user.locator('main h1').first().waitFor({ timeout: 30000 });
    await user.waitForTimeout(500);
    problems.push(...(await axeIssues(user, `dark ${path}`)));
  }
  await user.goto(`${WEB_URL}/analyses/${runId}`);
  await user.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 30000 });
  await user.waitForTimeout(800);
  problems.push(...(await axeIssues(user, 'dark results')));

  await api(user, '/me/preferences', { method: 'PUT', body: { theme: 'system', numberFormat: 'comma_dot' } });
  await user.goto(`${WEB_URL}/settings`);
  await user.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  if ((await user.evaluate(() => document.documentElement.dataset.theme)) !== 'light') throw new Error('System did not resolve to light in a light browser');
  if (problems.length) throw new Error(`${problems.length} issue(s): ${problems.slice(0, 8).join(' ; ')}`);
});

await step('axe: no serious or critical issues on landing, dashboard, wizard, results, details, compare and admin', async () => {
  const problems = [];
  const check = async (page, label) => problems.push(...(await axeIssues(page, label)));

  await user.goto(`${WEB_URL}/`);
  await user.getByRole('heading').first().waitFor();
  await check(user, 'landing');

  await user.goto(`${WEB_URL}/dashboard`);
  await user.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await user.getByText('Quota wall').first().waitFor();
  await check(user, 'dashboard');

  await user.goto(`${WEB_URL}/areas`);
  await user.getByRole('heading', { name: 'Area explorer', level: 1 }).waitFor();
  await user.getByText('Showing 105 of 105').waitFor({ timeout: 30000 });
  await user.getByRole('button', { name: 'Stueng Mean Chey Ti Pir' }).click();
  await user.getByRole('heading', { name: 'About this area' }).waitFor({ timeout: 30000 });
  await check(user, 'area explorer');

  const draft = await api(user, '/analysis-runs', { method: 'POST', body: { name: 'Axe draft', businessTypeId: 'specialty-cafe' } });
  await user.goto(`${WEB_URL}/analyses/${draft.body.id}`);
  await user.getByRole('heading', { name: 'Your business' }).waitFor({ timeout: 30000 });
  await check(user, 'wizard');
  await api(user, `/analysis-runs/${draft.body.id}`, { method: 'DELETE' });

  await user.goto(`${WEB_URL}/analyses/${runId}`);
  await user.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 30000 });
  await user.getByRole('list', { name: 'Ranked sites' }).getByRole('listitem').first().waitFor();
  await user.waitForTimeout(1000);
  await check(user, 'results');

  const results = (await api(user, `/analysis-runs/${runId}/results`)).body;
  await user.goto(`${WEB_URL}/analyses/${runId}/sites/${results.sites[0].analysisId}`);
  await user.getByRole('heading', { name: 'Save this site' }).waitFor({ timeout: 30000 });
  await user.getByRole('link', { name: 'Data sources, licences and reporting a mistake' }).waitFor();
  await user.waitForTimeout(1000);
  await check(user, 'details');

  await user.goto(`${WEB_URL}/analyses/${runId}`);
  await user.getByRole('list', { name: 'Ranked sites' }).getByRole('listitem').first().waitFor({ timeout: 30000 });
  const boxes = user.getByRole('checkbox', { name: /^Compare #/ });
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await user.getByRole('complementary', { name: 'Sites picked for comparison' }).getByRole('link', { name: 'Compare sites' }).click();
  await user.getByRole('heading', { name: 'Side by side' }).waitFor({ timeout: 30000 });
  await user.waitForTimeout(1000);
  await check(user, 'compare');
  await user.getByRole('complementary', { name: 'Sites picked for comparison' }).getByRole('button', { name: 'Clear' }).click();

  await admin.goto(`${WEB_URL}/admin`);
  for (const tab of ['Overview', 'Users', 'Requests', 'Subscriptions', 'Plan pricing', 'Plans and usage', 'Jobs', 'Support inbox', 'Audit log']) {
    await admin.getByRole('tab', { name: tab }).click();
    await admin.waitForTimeout(700);
    await check(admin, `admin ${tab}`);
  }
  if (problems.length) throw new Error(`${problems.length} issue(s): ${problems.slice(0, 8).join(' ; ')}`);
});

await step('content security policy: report, shared report and downloads raise no violations', async () => {
  await user.goto(`${WEB_URL}/analyses/${runId}`);
  await user.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 30000 });
  await user.getByRole('button', { name: 'Create report' }).click();
  await user.waitForURL(/\/reports\/[0-9a-f-]+$/, { timeout: 60000 });
  await user.getByRole('heading', { name: 'Key results' }).waitFor({ timeout: 30000 });
  const reportId = user.url().split('/').pop();

  const [pdf] = await Promise.all([user.waitForEvent('download'), user.getByRole('link', { name: 'Download PDF' }).click()]);
  if (!pdf.suggestedFilename().endsWith('.pdf')) throw new Error('the PDF download has the wrong name');
  const [csv] = await Promise.all([user.waitForEvent('download'), user.getByRole('link', { name: 'Download CSV' }).click()]);
  if (!csv.suggestedFilename().endsWith('.csv')) throw new Error('the CSV download has the wrong name');

  const share = await api(user, `/reports/${reportId}/shares`, { method: 'POST' });
  if (share.status !== 201) throw new Error(`share answered ${share.status}`);
  await user.goto(`${WEB_URL}${share.body.path}`);
  await user.getByRole('heading', { name: 'Key results' }).waitFor({ timeout: 30000 });
  const sharedAxe = await axeIssues(user, 'shared report');

  await user.goto(`${WEB_URL}/reports`);
  await user.getByRole('heading', { name: 'Reports', exact: true }).waitFor();
  await user.goto(`${WEB_URL}/reports/${reportId}`);
  await user.getByRole('heading', { name: 'Key results' }).waitFor({ timeout: 30000 });
  const reportAxe = await axeIssues(user, 'report preview');

  const problems = [...sharedAxe, ...reportAxe];
  const messages = [];
  if (cspViolations.length) messages.push(`${cspViolations.length} policy violation(s): ${[...new Set(cspViolations)].slice(0, 6).join(' ; ')}`);
  if (problems.length) messages.push(`accessibility: ${problems.slice(0, 6).join(' ; ')}`);
  if (messages.length) throw new Error(messages.join(' || '));
});

const realErrors = consoleErrors.filter((e) => !/tile\.openstreetmap|favicon|ERR_BLOCKED|Failed to load resource/.test(e));
if (realErrors.length) {
  failures++;
  log.push(`FAIL browser console errors:\n     ${realErrors.slice(0, 5).join('\n     ')}`);
} else log.push('ok   no browser console errors');

await browser.close();
console.log(log.join('\n'));
process.exit(failures ? 1 : 0);
