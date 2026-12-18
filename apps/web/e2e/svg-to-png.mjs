// Renders an SVG file to a PNG with Playwright's Chromium.
//   pnpm --filter @where2open/web exec node e2e/svg-to-png.mjs <in.svg> <out.png>
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: svg-to-png.mjs <in.svg> <out.png>');
  process.exit(2);
}
const svg = readFileSync(input, 'utf8');
const size = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
const width = Number(size?.[1] ?? 1600);
const height = Number(size?.[2] ?? 900);

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
await page.screenshot({ path: output, clip: { x: 0, y: 0, width, height } });
await browser.close();
console.log(`wrote ${output} (${width}x${height})`);
