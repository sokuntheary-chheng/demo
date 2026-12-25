// Captures the landing-page product screenshots from the LOCAL stack (never a hosted one).
// It signs up a throwaway account through the dev inbox, runs one analysis on the open data in the local database,
// and saves 16:10 WebP images. Account, analysis, comparison and note names are labelled "Demo" so nothing passes for real use.
//   WEB_URL=http://localhost:3100 pnpm --filter @where2open/web exec node e2e/landing-shots.mjs
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3100';
const OUT = path.resolve('public/images/product');
const PASSWORD = 'shots-password-123';
const person = { email: `e2e-shots-${Date.now()}@where2open.test`, name: 'Demo Visitor' };

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await context.addInitScript(() => window.localStorage.setItem('w2o.quickGuideDismissed', '1'));
const page = await context.newPage();

const post = (p, body) => fetch(`${WEB_URL}/api${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function shot(name) {
  const png = await page.screenshot({ type: 'png' });
  const webp = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return canvas.toDataURL('image/webp', 0.82).split(',')[1];
  }, png.toString('base64'));
  writeFileSync(path.join(OUT, name), Buffer.from(webp, 'base64'));
  console.log(`saved ${name} (${Math.round(Buffer.from(webp, 'base64').length / 1024)} KB)`);
}

if ((await post('/auth/register', { fullName: person.name, email: person.email, password: PASSWORD, acceptTerms: true })).status !== 202) throw new Error('register failed');
const inbox = await (await fetch(`${WEB_URL}/api/dev/inbox?email=${encodeURIComponent(person.email)}`)).json();
await post('/auth/verify-email', { token: new URL(inbox.items[0].link).searchParams.get('token') });

await page.goto(`${WEB_URL}/login`);
await page.getByLabel('Email').fill(person.email);
await page.getByLabel('Password').fill(PASSWORD);
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForURL(/\/(onboarding|dashboard)$/);
if (/onboarding$/.test(page.url())) {
  await page.getByRole('button', { name: 'Continue to dashboard' }).click();
  await page.waitForURL(/\/dashboard$/);
}

await page.goto(`${WEB_URL}/analyses/new`);
await page.getByRole('button', { name: /I am starting a business/ }).click();
await page.getByLabel('Business name').fill('Demo analysis');
await page.getByRole('button', { name: 'Create draft and continue' }).click();
await page.getByRole('heading', { name: 'Who are your target customers?' }).waitFor();
await page.getByText('Students', { exact: true }).click();
await page.getByRole('button', { name: 'Next' }).click();
await page.getByRole('heading', { name: 'What is your budget?' }).waitFor();
await page.getByRole('button', { name: 'Next' }).click();
await page.getByRole('heading', { name: 'Where do you want to look?' }).waitFor();
await page.getByRole('radio', { name: /Specific Khans/ }).check();
await page.getByRole('checkbox', { name: 'Daun Penh', exact: true }).check();
await page.getByRole('button', { name: 'Next' }).click();
await page.getByRole('heading', { name: 'Optional preferences' }).waitFor();
await page.getByRole('button', { name: 'Review' }).last().click();
await page.getByRole('heading', { name: 'Review your draft' }).waitFor();
await page.getByRole('button', { name: 'Generate analysis' }).click();
await page.waitForURL(/\/analyses\/[0-9a-f-]+$/);
await page.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 90000 });
const resultsUrl = page.url();

await page.getByRole('button', { name: 'Open the advisor' }).click();
await page.getByRole('button', { name: 'How many sites were checked?' }).click();
await page.getByText(/Numbers it used \(\d+\)/).waitFor({ timeout: 30000 });
await page.waitForTimeout(500);
await shot('advisor.webp');
await page.keyboard.press('Escape');

const boxes = page.getByRole('checkbox', { name: /^Compare #/ });
await boxes.nth(0).check();
await boxes.nth(1).check();
await boxes.nth(2).check();
await page.getByRole('complementary', { name: 'Sites picked for comparison' }).getByRole('link', { name: 'Compare sites' }).click();
await page.waitForURL(/\/compare$/);
await page.getByRole('heading', { name: 'Score by factor' }).waitFor({ timeout: 30000 });
await page.waitForFunction(() => document.querySelectorAll('.w2o-pin').length >= 2);
await page.getByRole('radio').first().check();
await page.getByLabel('Name this comparison').fill('Demo shortlist');
await page.getByRole('button', { name: 'Save comparison' }).click();
await page.waitForURL(/\/compare\/[0-9a-f-]+$/);
await page.getByRole('heading', { name: 'Demo shortlist' }).waitFor();
await page.getByRole('complementary', { name: 'Sites picked for comparison' }).getByRole('button', { name: 'Clear' }).click();
await page.waitForTimeout(1500);
await shot('compare.webp');

await page.goto(resultsUrl);
await page.getByRole('heading', { name: 'Analysis finished' }).waitFor({ timeout: 30000 });
await page.getByRole('list', { name: 'Ranked sites' }).getByRole('listitem').filter({ has: page.getByRole('checkbox') }).first().getByRole('button', { name: /^Show #/ }).click();
await page.getByRole('link', { name: /^View details/ }).first().click();
await page.waitForURL(/\/sites\/[0-9a-f-]+$/);
await page.getByRole('heading', { name: 'Save this site' }).waitFor({ timeout: 30000 });
await page.getByLabel('Your note (private)').fill('Demo note: visit on a weekday morning.');
await page.getByRole('button', { name: 'Save site' }).click();
await page.getByText('Saved.', { exact: true }).waitFor();
await page.goto(`${WEB_URL}/favorites`);
await page.getByText('Demo note: visit on a weekday morning.').waitFor({ timeout: 30000 });
await page.waitForTimeout(500);
await shot('favorites.webp');

await page.goto(resultsUrl);
await page.getByRole('button', { name: 'Create report' }).click();
await page.waitForURL(/\/reports\/[0-9a-f-]+$/, { timeout: 60000 });
await page.getByRole('heading', { name: 'Key results' }).waitFor({ timeout: 30000 });
await page.waitForTimeout(800);
await shot('reports.webp');

await browser.close();
