/**
 * Validates and packages the extension.
 *
 *   node tools/package.mjs
 *
 * Every check here is one a store reviewer or the store's own upload validator
 * would apply. Finding out at upload time costs a round trip and, on the
 * Chrome Web Store, a version bump.
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync } from 'node:fs';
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

console.log('\n── Package ──────────────────────────────────────────────────');

mkdirSync(DIST, { recursive: true });
const zipName = `design-token-extractor-chrome-v${manifest.version}.zip`;
const zipPath = join(DIST, zipName);
rmSync(zipPath, { force: true });

execFileSync('zip', ['-qr', zipPath, 'manifest.json', 'icons', 'src', '-x', '*.DS_Store'], {
  cwd: ROOT,
});

const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
  .trim().split('\n');
check('manifest.json sits at the archive root',
  entries.includes('manifest.json'), `${entries.length} entries`);
check('No stray files in the archive',
  entries.every((e) => /^(manifest\.json|icons\/|src\/)/.test(e)));

const kb = Math.round(statSync(zipPath).size / 1024);
console.log(`\n  dist/${zipName} (${kb} KB, ${entries.length} entries)`);

const failed = results.filter((r) => !r.pass);
if (failed.length) {
  console.log(`\n${failed.length} problem(s) — not ready to upload.`);
  process.exit(1);
}
console.log('\nReady to upload:');
console.log(`  Chrome Web Store       dist/${zipName}`);
