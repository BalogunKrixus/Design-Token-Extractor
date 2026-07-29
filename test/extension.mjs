/**
 * End-to-end against the real extension.
 *
 * The unit suite injects the runtime by hand, which proves the code works but
 * not that the packaged extension does. This loads the actual build into a
 * real browser and drives it through the service worker, so the manifest,
 * injection order, messaging and badge are all exercised as they ship.
 *
 *   node test/extension.mjs
 *   DTE_EXT_DIR=/path/to/unpacked node test/extension.mjs   (test a built zip)
 */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, cpSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
};

/* The fixtures have to be served over http: an extension's content script sees
   a file:// page only when "allow access to file URLs" is on, which is not the
   default and not what users will have. */
const server = createServer((req, res) => {
  try {
    const name = (req.url || '/').split('?')[0].replace(/^\//, '') || 'fixture-system.html';
    const body = readFileSync(join(ROOT, 'test', name));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

/* ------------------------------------------ stage the extension in a temp dir */

const dir = mkdtempSync(join(tmpdir(), 'dte-ext-'));
if (process.env.DTE_EXT_DIR) {
  cpSync(process.env.DTE_EXT_DIR, dir, { recursive: true });
  console.log(`  (testing the built package at ${process.env.DTE_EXT_DIR})`);
} else {
  cpSync(join(ROOT, 'manifest.json'), join(dir, 'manifest.json'));
  cpSync(join(ROOT, 'src'), join(dir, 'src'), { recursive: true });
  cpSync(join(ROOT, 'icons'), join(dir, 'icons'), { recursive: true });
}

const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
check('manifest: is Manifest V3', manifest.manifest_version === 3);
check('manifest: requests no host permissions',
  !manifest.host_permissions, 'activeTab only');
check('manifest: declares no static content scripts',
  !manifest.content_scripts, 'nothing runs until invoked');

// Host permissions are granted in the temp copy only, so injection can be
// triggered without a real toolbar click. The shipped manifest keeps none.
manifest.host_permissions = ['<all_urls>'];
writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));

/* -------------------------------------------------------------------- run */

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'dte-prof-')), {
  executablePath: '/opt/pw-browsers/chromium',
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  viewport: { width: 1440, height: 940 },
});

let [worker] = context.serviceWorkers();
if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15000 });
check('service worker: starts', !!worker);

const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
await page.goto(`${BASE}/fixture-system.html`);
await page.waitForLoadState('domcontentloaded');

// Drive the exact injection sequence the toolbar click performs.
const injected = await worker.evaluate(async () => {
  const sw = globalThis;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const RUNTIME = [
    'src/core/util.js', 'src/core/color.js',
    'src/extract/colors.js', 'src/extract/type.js',
    'src/extract/spacing.js', 'src/extract/shape.js',
    'src/export/formats.js',
    'src/ui/styles.js', 'src/ui/icons.js', 'src/ui/panel.js',
    'src/content/main.js',
  ];
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: RUNTIME });
  const res = await chrome.tabs.sendMessage(tab.id, { type: 'dte:ping' });
  void sw;
  return { tabId: tab.id, pong: res?.type };
});
check('injection: the full runtime executes in order', !!injected.tabId);
check('messaging: the content script answers the ping handshake',
  injected.pong === 'dte:pong');

// The panel opens first and fills in as it scans, so wait for the work to
// finish rather than for the panel to appear.
await page.waitForFunction(() => {
  const sr = document.querySelector('design-token-extractor')?.shadowRoot;
  return sr?.querySelector('.dte-panel[data-state="open"]') && !sr.querySelector('.dte-scan');
}, null, { timeout: 20000 });

const live = await page.evaluate(() => {
  const host = document.querySelector('design-token-extractor');
  const sr = host.shadowRoot;
  return {
    mounted: !!sr.querySelector('.dte-panel'),
    ruleCount: sr.adoptedStyleSheets?.[0]?.cssRules.length ?? 0,
    width: Math.round(sr.querySelector('.dte-panel').getBoundingClientRect().width),
    sections: sr.querySelectorAll('.dte-section').length,
    swatches: sr.querySelectorAll('.dte-swatch').length,
    foot: sr.querySelector('.dte-foot-count')?.textContent,
    // Proof of isolation: the content script's world must not reach the page.
    leaks: Object.keys(globalThis).filter((k) => k.startsWith('__DTE')),
    // And the page must be untouched apart from our single host element.
    strayNodes: document.body.children.length,
  };
});
check('runtime: panel mounted in a shadow root', live.mounted);
check('runtime: stylesheet adopted and applied',
  live.ruleCount > 80 && live.width === 400, `${live.ruleCount} rules, ${live.width}px`);
check('runtime: all five sections rendered', live.sections === 5);
check('runtime: colours rendered as swatches', live.swatches > 0, `${live.swatches}`);
check('isolation: nothing leaks into the page world', live.leaks.length === 0);
check('runtime: no uncaught page errors', pageErrors.length === 0, pageErrors.join('; '));

/* --- the badge --- */

const badge = await worker.evaluate(async (tabId) => {
  // The count travels page → worker by message, so it lands a beat after the
  // panel has rendered it.
  let text = '';
  for (let i = 0; i < 40 && !text; i++) {
    text = await chrome.action.getBadgeText({ tabId });
    if (!text) await new Promise((r) => setTimeout(r, 50));
  }
  const other = await chrome.tabs.create({ url: 'about:blank', active: false });
  const otherText = await chrome.action.getBadgeText({ tabId: other.id });
  await chrome.tabs.remove(other.id);
  return { text, otherText };
}, injected.tabId);

const panelTotal = await page.evaluate(() => {
  const sr = document.querySelector('design-token-extractor').shadowRoot;
  return (sr.querySelector('.dte-foot-count')?.textContent || '').match(/of ([\d,]+)/)?.[1];
});
check('badge: shows a token count', /^\d+$/.test(badge.text), `"${badge.text}"`);
check('badge: matches the number the panel reports',
  badge.text === panelTotal, `badge ${badge.text} vs panel ${panelTotal}`);
check('badge: is scoped to this tab only', badge.otherText === '', `other: "${badge.otherText}"`);

/* --- a real download --- */

const download = await (async () => {
  const wait = page.waitForEvent('download', { timeout: 10000 });
  await page.evaluate(() => {
    const sr = document.querySelector('design-token-extractor').shadowRoot;
    sr.querySelector('.dte-btn--primary').click();
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const sr = document.querySelector('design-token-extractor').shadowRoot;
    sr.querySelectorAll('.dte-format')[1].click(); // JSON
  });
  try {
    const d = await wait;
    const stream = await d.createReadStream();
    const chunks = [];
    for await (const c of stream) chunks.push(c);
    return { name: d.suggestedFilename(), body: Buffer.concat(chunks).toString('utf8') };
  } catch (err) {
    return { error: err.message };
  }
})();

check('export: the browser actually receives a download',
  !download.error && /-tokens\.json$/.test(download.name || ''),
  download.error || download.name);

if (!download.error) {
  let parsed = null;
  try { parsed = JSON.parse(download.body); } catch { /* reported below */ }
  check('export: the downloaded file is valid JSON', !!parsed);
  check('export: it is a design tokens document',
    !!parsed?.color && Object.values(parsed.color)[0]?.$type === 'color',
    parsed ? `${Object.keys(parsed).length} groups` : '');
}

const confirmed = await page.evaluate(() => {
  const sr = document.querySelector('design-token-extractor').shadowRoot;
  return sr.querySelector('.dte-done-title')?.textContent;
});
check('export: confirmation shown after a real download', confirmed === 'Saved', confirmed);

/* --- storage round-trip through the real API --- */

await page.locator('design-token-extractor .dte-head-actions button').first().click();
await page.waitForTimeout(300);
const saved = await worker.evaluate(async () => {
  const s = await chrome.storage.local.get('dte:prefs');
  return s['dte:prefs'];
});
const applied = await page.evaluate(() =>
  document.querySelector('design-token-extractor').dataset.theme);
check('storage: the theme choice persists via chrome.storage.local',
  saved?.theme === 'light' && applied === 'light', `stored=${saved?.theme}, applied=${applied}`);

/* --- toggle closes cleanly --- */

await worker.evaluate((tabId) => chrome.tabs.sendMessage(tabId, { type: 'dte:toggle' }),
  injected.tabId);
await page.waitForTimeout(600);
const closed = await page.evaluate(() => {
  const sr = document.querySelector('design-token-extractor').shadowRoot;
  return {
    state: sr.querySelector('.dte-panel').dataset.state,
    // The download anchor is appended to the document and removed on the very
    // next line. This is the thing worth guarding: the page's own children are
    // not our business, a leftover anchor of ours is.
    strayAnchors: document.querySelectorAll('a[download]').length,
  };
});
check('toggle: closes the panel', closed.state === 'closed');
check('runtime: the download anchor does not litter the page',
  closed.strayAnchors === 0, `${closed.strayAnchors} left behind`);

await context.close();
server.close();

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} extension checks passed`);
if (failed.length) {
  console.log('\nFailures:');
  for (const f of failed) console.log(`  · ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
  process.exit(1);
}
