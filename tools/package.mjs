/**
 * Validates and packages the extension.
 *
 *   node tools/package.mjs
 *
 * Every check here is one a store reviewer or the store's own upload validator
 * would apply. Finding out at upload time costs a round trip and, on the
 * Chrome Web Store, a version bump.
 */
import {
  readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync, cpSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { glob } from 'node:fs/promises';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`  ${pass ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));

/* ------------------------------------------------------------------ manifest */

console.log('\n── Manifest ─────────────────────────────────────────────────');
check('Manifest V3', manifest.manifest_version === 3);
check('Name within 75 characters', manifest.name.length <= 75, `${manifest.name.length}`);
// 132 is the Chrome Web Store limit and it is enforced at upload, not review.
check('Description within 132 characters',
  manifest.description.length <= 132, `${manifest.description.length}`);
check('Version is a valid dotted integer',
  /^\d+(\.\d+){0,3}$/.test(manifest.version), manifest.version);
check('No host permissions — activeTab only',
  !manifest.host_permissions, 'narrowest possible review');
check('No static content scripts',
  !manifest.content_scripts, 'nothing runs until invoked');
check('Permissions are minimal',
  JSON.stringify(manifest.permissions) === JSON.stringify(['activeTab', 'scripting', 'storage']),
  manifest.permissions.join(', '));

/* --------------------------------------------------------------------- icons */

console.log('\n── Icons ────────────────────────────────────────────────────');
for (const size of [16, 32, 48, 128]) {
  const file = manifest.icons[size];
  const path = join(ROOT, file);
  let ok = false;
  let detail = 'missing';
  if (existsSync(path)) {
    const buf = readFileSync(path);
    // PNG IHDR carries the real dimensions; a mislabelled file is rejected at
    // upload with a message that does not say which icon is wrong.
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    ok = buf.slice(1, 4).toString() === 'PNG' && w === size && h === size;
    detail = `${w}x${h}`;
  }
  check(`${size}x${size} PNG`, ok, `${file} ${detail}`);
}

/* ---------------------------------------------------------------------- code */

console.log('\n── Code ─────────────────────────────────────────────────────');

const sources = [];
for await (const f of glob('src/**/*.js', { cwd: ROOT })) sources.push(f);
const allCode = sources.map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n');

check('No eval, Function() or importScripts',
  !/\beval\s*\(|new Function\s*\(|importScripts\s*\(/.test(allCode));

// The privacy claim is the product's spine, so it is enforced rather than
// asserted: any network primitive in the source fails the build.
check('No network calls anywhere in the source',
  !/\bfetch\s*\(|XMLHttpRequest|WebSocket|navigator\.sendBeacon|EventSource/.test(allCode),
  'nothing to disclose beyond "no data collected"');

check('No debug statements',
  !/console\.(log|debug|dir|table)\s*\(/.test(allCode));

const runtime = [...readFileSync(join(ROOT, 'src/background/background.js'), 'utf8')
  .matchAll(/'(src\/[^']+\.js)'/g)].map((m) => m[1]);
check('Every injected file exists',
  runtime.every((f) => existsSync(join(ROOT, f))), `${runtime.length} files`);
check('Every source file is in the injection list',
  sources.filter((f) => !f.includes('background')).every((f) => runtime.includes(f)),
  sources.filter((f) => !f.includes('background') && !runtime.includes(f)).join(', ') || 'all listed');

/* -------------------------------------------------------------- portability */

console.log('\n── Cross-browser ────────────────────────────────────────────');

// Firefox's chrome.* is callback-based; awaiting it there resolves to
// undefined without throwing. Catching a bare `chrome.` now is far cheaper
// than debugging a silent failure during the port.
const bareChrome = [];
for (const file of [...sources, 'src/background/background.js']) {
  const text = readFileSync(join(ROOT, file), 'utf8');
  for (const [i, line] of text.split('\n').entries()) {
    if (/(^|[^.\w])chrome\.\w/.test(line) && !/globalThis\.chrome|\?\?\s*globalThis\.chrome/.test(line)) {
      bareChrome.push(`${file}:${i + 1}`);
    }
  }
}
check('Extension APIs go through the browser/chrome shim',
  bareChrome.length === 0, bareChrome.join(', ') || 'promise-based on both engines');

/* ------------------------------------------------------------------ package */

/**
 * The Gecko manifest, derived from the Chrome one so the two can never drift.
 *
 * Three differences matter:
 *  - Firefox MV3 has no service worker. Background code runs as an event page,
 *    declared with `background.scripts`.
 *  - `minimum_chrome_version` is meaningless there and the linter flags it.
 *  - AMO needs an add-on id and a floor, and since Firefox 140 it accepts a
 *    machine-readable declaration that the add-on collects nothing.
 */
function firefoxManifest(base) {
  const m = structuredClone(base);

  m.background = { scripts: [base.background.service_worker] };
  delete m.minimum_chrome_version;

  m.browser_specific_settings = {
    gecko: {
      id: 'design-token-extractor@balogunkrixus',
      // 140 is the floor for data_collection_permissions, not for the code:
      // everything here works from Firefox 113. See AMO-LISTING.md for the
      // trade — 140 is the current ESR, so the reach cost is small.
      strict_min_version: '140.0',
      data_collection_permissions: { required: ['none'] },
    },
    gecko_android: { strict_min_version: '142.0' },
  };

  return m;
}

console.log('\n── Packages ─────────────────────────────────────────────────');

mkdirSync(DIST, { recursive: true });

/** Zip a staged directory, and report what landed in it. */
function buildZip(name, stage) {
  const zipPath = join(DIST, name);
  rmSync(zipPath, { force: true });
  execFileSync('zip', ['-qr', zipPath, 'manifest.json', 'icons', 'src', '-x', '*.DS_Store'], {
    cwd: stage,
  });

  const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
    .trim().split('\n');
  const kb = Math.round(statSync(zipPath).size / 1024);
  return { zipPath, entries, kb };
}

// Chrome ships the repository manifest as-is.
const chromeName = `design-token-extractor-chrome-v${manifest.version}.zip`;
const chrome = buildZip(chromeName, ROOT);
check('Chrome Web Store package built',
  chrome.entries.includes('manifest.json') &&
  chrome.entries.every((e) => /^(manifest\.json|icons\/|src\/)/.test(e)),
  `dist/${chromeName} (${chrome.kb} KB, ${chrome.entries.length} entries)`);

// Firefox gets a staged copy with the Gecko manifest written over the top.
const stage = join(DIST, 'firefox');
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(join(ROOT, 'src'), join(stage, 'src'), { recursive: true });
cpSync(join(ROOT, 'icons'), join(stage, 'icons'), { recursive: true });
const geckoManifest = firefoxManifest(manifest);
writeFileSync(join(stage, 'manifest.json'), `${JSON.stringify(geckoManifest, null, 2)}\n`);

const firefoxName = `design-token-extractor-firefox-v${manifest.version}.zip`;
const firefox = buildZip(firefoxName, stage);
check('addons.mozilla.org package built',
  firefox.entries.includes('manifest.json'),
  `dist/${firefoxName} (${firefox.kb} KB, ${firefox.entries.length} entries)`);

check('Firefox manifest uses an event page, not a service worker',
  !!geckoManifest.background.scripts && !geckoManifest.background.service_worker);
check('Firefox manifest carries an add-on id and a version floor',
  !!geckoManifest.browser_specific_settings.gecko.id &&
  !!geckoManifest.browser_specific_settings.gecko.strict_min_version,
  geckoManifest.browser_specific_settings.gecko.id);
check('Firefox manifest declares that nothing is collected',
  geckoManifest.browser_specific_settings.gecko.data_collection_permissions.required[0] === 'none');
check('Chrome-only keys are stripped from the Firefox manifest',
  !geckoManifest.minimum_chrome_version);

/* --------------------------------------------------------------- AMO linter */

console.log('\n── addons.mozilla.org linter ────────────────────────────────');

// The same linter AMO runs on submission. Its exit code is not enough: it
// exits 0 with warnings, and a warning is a human reviewer having to
// adjudicate something, which is a slower review for no benefit.
let lint = { errors: [], warnings: [] };
try {
  const raw = execFileSync(
    join(ROOT, 'node_modules/.bin/web-ext'),
    ['lint', '--source-dir', stage, '--output', 'json', '--no-config-discovery'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  lint = JSON.parse(raw);
} catch (err) {
  try {
    lint = JSON.parse(String(err.stdout || '{}'));
  } catch {
    lint = { errors: [{ message: `linter failed to run: ${err.message}` }], warnings: [] };
  }
}

check('AMO linter: no errors', (lint.errors || []).length === 0,
  (lint.errors || []).map((e) => e.message).join('; ') || 'clean');
check('AMO linter: no warnings', (lint.warnings || []).length === 0,
  (lint.warnings || []).map((w) => `${w.code}: ${w.message}`).join('; ') ||
  'nothing for a reviewer to adjudicate');

const failed = results.filter((r) => !r.pass);
if (failed.length) {
  console.log(`\n${failed.length} problem(s) — not ready to upload.`);
  process.exit(1);
}
console.log('\nReady to upload:');
console.log(`  Chrome Web Store       dist/${chromeName}`);
console.log(`  addons.mozilla.org     dist/${firefoxName}`);
