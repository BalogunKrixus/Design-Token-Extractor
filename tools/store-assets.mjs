/**
 * Generates the Chrome Web Store images.
 *
 *   node tools/store-assets.mjs
 *
 * Screenshots are captured at exactly 1280x800 — one of the two sizes the
 * store accepts — from the real extension running on the fixture page, so the
 * listing shows the product rather than a mockup of it.
 */
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist', 'store');
mkdirSync(OUT, { recursive: true });

const RUNTIME = (() => {
  const sw = readFileSync(join(ROOT, 'src/background/background.js'), 'utf8');
  return [...sw.matchAll(/'(src\/[^']+\.js)'/g)].map((m) => m[1]);
})();

const STUB = `globalThis.chrome = {
  storage: { local: { get: async () => ({}), set: async () => {} } },
  runtime: { sendMessage: async () => {}, onMessage: { addListener: () => {} } },
};`;

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

/* --------------------------------------------------------------- screenshots */

// The store renders these at a fixed size, so capture at 1x: a 2x capture
// downscaled by the store looks softer than one taken at the target size.
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
await page.addInitScript(STUB);
await page.goto(pathToFileURL(join(ROOT, 'test', 'fixture-system.html')).href);
for (const file of RUNTIME) {
  await page.addScriptTag({ content: readFileSync(join(ROOT, file), 'utf8') });
}
await page.waitForFunction(() => globalThis.__DTE__?.app?.result, null, { timeout: 20000 });

// The fixture is loaded from file://, so the panel's site label reads "page".
// Show the demo site's own name instead — it is our fictional test page, and
// a listing screenshot should not display a placeholder. Nothing else about
// the capture is staged: this is the real extension on a real scan.
await page.evaluate(() => {
  const app = globalThis.__DTE__.app;
  app.result.meta.site = 'northbound.design';
  app.panel.setSite(app.result.meta);
});
await page.waitForTimeout(700);

const scrollPanel = (y) => page.evaluate((top) => {
  document.querySelector('design-token-extractor').shadowRoot
    .querySelector('.dte-body').scrollTo(0, top);
}, y);

const shoot = async (name) => {
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  console.log(`  ${name}.png  1280x800`);
};

console.log('Screenshots (1280x800):');
await scrollPanel(0);
await page.waitForTimeout(350);
await shoot('screenshot-1-colour');

await scrollPanel(760);
await page.waitForTimeout(350);
await shoot('screenshot-2-type');

await scrollPanel(1500);
await page.waitForTimeout(350);
await shoot('screenshot-3-spacing');

await scrollPanel(2400);
await page.waitForTimeout(350);
await shoot('screenshot-4-shadows');

await scrollPanel(0);
await page.evaluate(() => globalThis.__DTE__.app.panel.openSheet());
await page.waitForTimeout(600);
await shoot('screenshot-5-export');
await page.evaluate(() => globalThis.__DTE__.app.panel.closeSheet());

await page.emulateMedia({ colorScheme: 'dark' });
await scrollPanel(0);
await page.waitForTimeout(500);
await shoot('screenshot-6-dark');
await context.close();

/* --------------------------------------------------------------- promo tile */

// 440x280 is the small promo tile, the one that appears if the item is ever
// featured. Composed here rather than cropped from a screenshot: at that size
// a cropped UI is unreadable, and a mark plus a palette is not.
const tileHtml = `<!doctype html><meta charset="utf-8"><style>
  html, body { margin: 0; width: 440px; height: 280px; overflow: hidden; }
  body {
    background: #FCFCFD;
    font-family: ui-sans-serif, -apple-system, "Segoe UI", Roboto, sans-serif;
    display: flex; flex-direction: column; justify-content: center;
    padding: 0 34px; box-sizing: border-box;
    color: #14161A;
  }
  .mark { display: flex; gap: 6px; margin-bottom: 22px; }
  .chip { width: 30px; height: 30px; border-radius: 8px; border: 1px solid rgba(20,22,26,.10); }
  h1 { font-size: 27px; line-height: 1.15; letter-spacing: -0.028em; margin: 0 0 9px; font-weight: 650; }
  p { font-size: 13.5px; line-height: 1.5; color: #5A6070; margin: 0; max-width: 33ch; }
  .rule { height: 1px; background: #E6E8EC; margin: 20px 0 16px; }
  .foot { display: flex; align-items: center; gap: 8px; font-size: 11px; color: #686E7C; }
  .foot b { color: #14161A; font-weight: 600; }
  .dot { width: 3px; height: 3px; border-radius: 50%; background: #D3D7DE; }
</style>
<div class="mark">
  <span class="chip" style="background:#101317"></span>
  <span class="chip" style="background:#4A5261"></span>
  <span class="chip" style="background:#2F6BFF"></span>
  <span class="chip" style="background:#12B886"></span>
  <span class="chip" style="background:#E4E7EC"></span>
  <span class="chip" style="background:#FFFFFF"></span>
</div>
<h1>Design Token Extractor</h1>
<p>Read any site's real design system, and take it with you.</p>
<div class="rule"></div>
<div class="foot">
  <b>Colour</b><span class="dot"></span><b>Type</b><span class="dot"></span>
  <b>Spacing</b><span class="dot"></span><b>Radius</b><span class="dot"></span><b>Shadows</b>
</div>`;

const tileCtx = await browser.newContext({ viewport: { width: 440, height: 280 } });
const tile = await tileCtx.newPage();
await tile.setContent(tileHtml);
await tile.waitForTimeout(250);
await tile.screenshot({ path: join(OUT, 'promo-tile-440x280.png') });
console.log('\nPromo tile:\n  promo-tile-440x280.png  440x280');
await tileCtx.close();

await browser.close();
console.log(`\nWritten to dist/store`);
