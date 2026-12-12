// Role journeys in a real browser: a free user who reaches the quota wall, an admin who upgrades them and handles
// their message, and a suspension. Also a basic accessibility sweep of the signed-in pages.
// Needs the API, web app and the local Docker database (the script promotes one test user to admin through psql).
// Never run it against a shared or hosted database.
//   WEB_URL=http://localhost:3100 pnpm --filter @where2open/web e2e:journeys
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';

const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3000';
const DB_CONTAINER = process.env.E2E_DB_CONTAINER ?? 'demo-db-1';
const PASSWORD = 'journey-password-123';
const stamp = Date.now();
const people = {
  free: { email: `e2e-free-${stamp}@where2open.test`, name: 'Journey Free' },
  admin: { email: `e2e-admin-${stamp}@where2open.test`, name: 'Journey Admin' },
};

function sql(statement) {
  execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'where2open', '-d', 'where2open', '-v', 'ON_ERROR_STOP=1', '-c', statement], { stdio: 'pipe' });
}

let failures = 0;
const log = [];
async function step(name, fn) {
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
async function newPerson() {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  const page = await context.newPage();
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
  await user.getByText('5 of 5 analyses used this month').waitFor();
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
  await user.getByLabel('Plan you want').selectOption('business');
  await user.getByLabel('Anything we should know? (optional)').fill('I compare many sites each month.');
  await user.getByRole('button', { name: 'Send upgrade request' }).click();
  await user.getByText(/Your request for Business is waiting for a decision/).waitFor();
});

await step('admin: finds the request, approves it with an end date, and the audit log records it', async () => {
  await admin.goto(`${WEB_URL}/admin`);
  await admin.getByRole('tab', { name: 'Upgrade requests' }).click();
  const card = admin.getByRole('listitem').filter({ hasText: people.free.email });
  await card.getByText(/Wants Business/).waitFor();
  await card.getByRole('button', { name: 'Approve and activate' }).click();
  await card.waitFor({ state: 'detached' });
  await admin.getByRole('tab', { name: 'Audit log' }).click();
  await admin.getByRole('listitem').filter({ hasText: 'Approved an upgrade' }).first().waitFor();
});

await step('business user: sees the new plan, a bigger quota, and the wall is gone', async () => {
  await user.goto(`${WEB_URL}/subscription`);
  await user.getByRole('heading', { name: 'Current plan: Business' }).waitFor();
  await user.getByText(/of 100 analyses used this month/).waitFor();
  const dash = await api(user, '/analysis-runs');
  const draft = dash.body.items.find((r) => r.name === 'Quota wall');
  const queued = await api(user, `/analysis-runs/${draft.id}/generate`, { method: 'POST' });
  if (queued.status !== 202) throw new Error(`generate answered ${queued.status}`);
  await api(user, `/analysis-runs/${draft.id}/cancel`, { method: 'POST' });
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
  const pages = ['/dashboard', '/analyze', '/favorites', '/reports', '/notifications', '/subscription', '/settings', '/help', '/roadmap'];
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

const realErrors = consoleErrors.filter((e) => !/tile\.openstreetmap|favicon|ERR_BLOCKED|Failed to load resource/.test(e));
if (realErrors.length) {
  failures++;
  log.push(`FAIL browser console errors:\n     ${realErrors.slice(0, 5).join('\n     ')}`);
} else log.push('ok   no browser console errors');

await browser.close();
console.log(log.join('\n'));
process.exit(failures ? 1 : 0);
