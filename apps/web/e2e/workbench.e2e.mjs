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
  JSON.parse(readFileSync(new URL('../../../0proto/data/pop_multi.json', import.meta.url), 'utf8')).map((s) => [s.id, s]),
);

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

await step('loads with a map, the business type and the empty state', async () => {
  await page.goto(WEB_URL);
  await page.getByRole('heading', { name: 'Where2Open' }).waitFor();
  await page.locator('.leaflet-container').waitFor();
  await page.getByLabel('Business type').waitFor();
  await page.getByText('Nothing scored yet').waitFor();
  const chosen = await page.locator('#type').evaluate((el) => el.selectedOptions[0]?.textContent);
  if (chosen !== 'Specialty Café') throw new Error(`business type is ${chosen}`);
});

await step('opens the data and limitations panel with all datasets, licences and limits, and closes it', async () => {
  await page.getByRole('button', { name: 'Data and limitations' }).click();
  const dialog = page.getByRole('dialog', { name: 'Data and limitations' });
  await dialog.waitFor();
  await dialog.getByRole('cell', { name: /OpenStreetMap contributors, ODbL 1\.0/ }).first().waitFor({ timeout: 15000 });
  const rows = await dialog.getByRole('table').locator('tbody tr').count();
  if (rows !== 4) throw new Error(`expected 4 datasets, got ${rows}`);
  for (const name of ['places', 'khan_boundaries', 'major_roads', 'population_grid_2020']) await dialog.getByRole('rowheader', { name: new RegExp(name) }).waitFor();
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
  await page.getByText(/latitude between -90 and 90/).waitFor();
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

await step('works on a phone-sized screen without horizontal scroll', async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) throw new Error(`page scrolls sideways by ${overflow}px`);
  await shot(page, '06-mobile');
});

const realErrors = consoleErrors.filter((e) => !/tile\.openstreetmap|favicon|ERR_BLOCKED|Failed to load resource/.test(e));
if (realErrors.length) {
  failures++;
  log.push(`FAIL browser console errors:\n     ${realErrors.slice(0, 5).join('\n     ')}`);
} else log.push('ok   no browser console errors');

await browser.close();
console.log(log.join('\n'));
process.exit(failures ? 1 : 0);
