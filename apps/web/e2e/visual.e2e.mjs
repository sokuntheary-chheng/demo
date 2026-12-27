// Screenshots of the subscription, help and admin pages at desktop and phone width, plus a check that no page
// scrolls sideways. Looks at real pages through the real API; temporary Business prices are set and restored.
// Needs the local Docker database. Never run it against a shared or hosted database.
//   WEB_URL=http://localhost:3100 SHOTS=/tmp/w2o-shots node e2e/visual.e2e.mjs
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3000';
const SHOTS = process.env.SHOTS ?? '/tmp/w2o-shots';
const DB_CONTAINER = process.env.E2E_DB_CONTAINER ?? 'demo-db-1';
const DB_NAME = process.env.E2E_DB_NAME ?? 'where2open_test';
const PASSWORD = 'visual-password-123';
const stamp = Date.now();
const people = {
  user: { email: `e2e-visual-user-${stamp}@where2open.test`, name: 'Visual User' },
  admin: { email: `e2e-visual-admin-${stamp}@where2open.test`, name: 'Visual Admin' },
};
mkdirSync(SHOTS, { recursive: true });

const sql = (statement) =>
  execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'where2open', '-d', DB_NAME, '-v', 'ON_ERROR_STOP=1', '-c', statement], { stdio: 'pipe' });

const post = (path, body, cookie) =>
  fetch(`${WEB_URL}/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

async function register(person) {
  await post('/auth/register', { fullName: person.name, email: person.email, password: PASSWORD, acceptTerms: true });
  const inbox = await (await fetch(`${WEB_URL}/api/dev/inbox?email=${encodeURIComponent(person.email)}`)).json();
  await post('/auth/verify-email', { token: new URL(inbox.items[0].link).searchParams.get('token') });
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

const problems = [];
const browser = await chromium.launch({ headless: true, ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) });
const sizes = { desktop: { width: 1360, height: 900 }, phone: { width: 390, height: 844 } };

async function capture(person, label, steps) {
  for (const [size, viewport] of Object.entries(sizes)) {
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() => window.localStorage.setItem('w2o.quickGuideDismissed', '1'));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await signIn(page, person);
    if (process.env.DARK) {
      await page.evaluate(() =>
        fetch('/api/me/preferences', { method: 'PUT', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify({ theme: 'dark' }) }),
      );
    }
    for (const [name, path, before] of steps) {
      await page.goto(`${WEB_URL}${path}`);
      await page.waitForLoadState('networkidle');
      if (before) await before(page);
      await page.waitForTimeout(400);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) {
        const wide = await page.evaluate(() =>
          [...document.querySelectorAll('body *')]
            .filter((el) => {
              if (el.getBoundingClientRect().right <= window.innerWidth + 1) return false;
              for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
                const x = getComputedStyle(p).overflowX;
                if (x !== 'visible' && p.getBoundingClientRect().right <= window.innerWidth + 1) return false;
              }
              return true;
            })
            .slice(0, 6)
            .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 3).join('.')} right=${Math.round(el.getBoundingClientRect().right)}`),
        );
        problems.push(`${label} ${name} ${size}: page scrolls sideways by ${overflow}px; wide elements: ${wide.join(' | ')}`);
      }
      const content = await page.evaluate(() => document.querySelector('main')?.scrollHeight ?? 0);
      if (content > viewport.height) await page.setViewportSize({ width: viewport.width, height: Math.min(content + 90, 7000) });
      await page.waitForTimeout(200);
      await page.screenshot({ path: `${SHOTS}/${name}-${size}.png` });
      await page.setViewportSize(viewport);
    }
    if (errors.length) problems.push(`${label} ${size}: ${errors.join(' ; ')}`);
    await context.close();
  }
}

const priced = sql.bind(null);
try {
  await register(people.user);
  await register(people.admin);
  sql(`UPDATE users SET role = 'admin' WHERE email = '${people.admin.email}'`);
  priced(`UPDATE plans SET monthly_price = 10, yearly_price = 96, currency = 'USD' WHERE code = 'business'`);
  await capture(people.user, 'user', [
    ['subscription', '/subscription'],
    ['subscription-yearly', '/subscription', (p) => p.getByRole('group', { name: 'Billing period' }).getByRole('button', { name: /^Yearly/ }).click()],
    ['subscription-form', '/subscription', async (p) => {
      await p.getByRole('button', { name: 'Request Enterprise quotation' }).click();
      await p.getByRole('heading', { name: 'New request' }).waitFor();
    }],
    ['help', '/help'],
    ['settings', '/settings'],
    ['dashboard', '/dashboard'],
  ]);
  for (const [size, viewport] of Object.entries(sizes)) {
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() => window.localStorage.setItem('w2o.quickGuideDismissed', '1'));
    const page = await context.newPage();
    await signIn(page, people.user);
    await page.goto(`${WEB_URL}/subscription`);
    await page.getByRole('navigation', { name: 'Sections on this page' }).waitFor();
    const main = page.locator('main');
    if (await page.getByRole('button', { name: 'Back to top' }).count()) problems.push(`${size}: back-to-top shows at the top of the page`);
    await main.evaluate((el) => el.scrollTo({ top: 1800 }));
    await page.getByRole('button', { name: 'Back to top' }).waitFor();
    const navTop = await page.getByRole('navigation', { name: 'Sections on this page' }).evaluate((el) => el.getBoundingClientRect().top);
    const mainTop = await main.evaluate((el) => el.getBoundingClientRect().top);
    const expectedGap = size === 'desktop' ? 16 : 0;
    if (Math.abs(navTop - mainTop - expectedGap) > 2) problems.push(`${size}: tabs did not stay at the top (nav ${navTop}, main ${mainTop})`);
    const current = await page.locator('nav[aria-label="Sections on this page"] a[aria-current="true"]').innerText();
    if (!current) problems.push(`${size}: no active tab while scrolled`);
    await page.screenshot({ path: `${SHOTS}/subscription-scrolled-${size}.png` });
    await page.getByRole('button', { name: 'Back to top' }).click();
    await page.waitForFunction(() => document.querySelector('main').scrollTop < 5);
    await page.getByRole('link', { name: 'Compare Features' }).click();
    await page.waitForTimeout(900);
    if (!(await page.getByRole('link', { name: 'Compare Features' }).getAttribute('aria-current'))) problems.push(`${size}: Compare Features tab is not marked active`);
    await context.close();
  }
  {
    const context = await browser.newContext({ viewport: sizes.phone });
    await context.addInitScript(() => window.localStorage.setItem('w2o.quickGuideDismissed', '1'));
    const page = await context.newPage();
    await signIn(page, people.user);
    await page.goto(`${WEB_URL}/subscription`);
    await page.getByRole('navigation', { name: 'Sections on this page' }).waitFor();
    await page.screenshot({ path: `${SHOTS}/phone-0-top.png` });
    for (const id of ['plans', 'compare', 'requests', 'faq']) {
      await page.getByRole('navigation', { name: 'Sections on this page' }).getByRole('link').nth(['current', 'plans', 'compare', 'requests', 'faq'].indexOf(id)).click();
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${SHOTS}/phone-${id}.png` });
    }
    await context.close();
  }
  {
    const context = await browser.newContext({ viewport: sizes.phone });
    await context.addInitScript(() => window.localStorage.setItem('w2o.quickGuideDismissed', '1'));
    const page = await context.newPage();
    await signIn(page, people.admin);
    for (const [slug, tab] of [['requests', 'Requests'], ['subscriptions', 'Subscriptions'], ['pricing', 'Plan pricing']]) {
      await page.goto(`${WEB_URL}/admin`);
      await page.getByRole('tab', { name: tab }).click();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${SHOTS}/phone-admin-${slug}.png` });
    }
    await context.close();
  }
  await capture(people.admin, 'admin', [
    ['admin-requests', '/admin', (p) => p.getByRole('tab', { name: 'Requests' }).click()],
    ['admin-subscriptions', '/admin', (p) => p.getByRole('tab', { name: 'Subscriptions' }).click()],
    ['admin-pricing', '/admin', (p) => p.getByRole('tab', { name: 'Plan pricing' }).click()],
  ]);
} finally {
  priced(`UPDATE plans SET monthly_price = NULL, yearly_price = NULL, currency = NULL WHERE code = 'business'`);
  for (const person of Object.values(people)) {
    const login = await post('/auth/login', { email: person.email, password: PASSWORD });
    const cookie = (login.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
    if (cookie) await post('/me/delete', { password: PASSWORD, confirm: 'DELETE' }, cookie);
  }
  await browser.close();
}
console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'ok   no sideways scrolling, no page errors');
console.log(`screenshots in ${SHOTS}`);
process.exit(problems.length ? 1 : 0);
