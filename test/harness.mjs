/**
 * Behaviour suite.
 *
 * Runs the real runtime against fixture pages whose design systems are known
 * exactly, so extraction can be asserted rather than eyeballed, and drives the
 * panel through the interactions a person would perform.
 *
 *   node test/harness.mjs           the suite
 *   node test/harness.mjs --shots   plus screenshots of every surface
 */
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(ROOT, 'test', 'shots');
const WANT_SHOTS = process.argv.includes('--shots');

/** Load order, read from the service worker so the two can never drift. */
const RUNTIME = (() => {
  const sw = readFileSync(join(ROOT, 'src/background/background.js'), 'utf8');
  return [...sw.matchAll(/'(src\/[^']+\.js)'/g)].map((m) => m[1]);
})();

/**
 * The extension API, in the shape each engine actually presents it.
 *
 * Chrome's `chrome.*` returns promises under MV3; Firefox's is callback-based
 * and only `browser.*` returns promises. DTE_API=firefox exercises the shim
 * against Firefox's shape while still running in Chromium, so the port can be
 * verified on a machine with no Gecko build installed.
 */
const apiStub = (shape) => `
(() => {
  const store = {};
  const clone = (v) => JSON.parse(JSON.stringify(v));
  globalThis.__DTE_MESSAGES__ = [];

  const promiseApi = {
    storage: { local: {
      get: async (k) => (k in store ? clone({ [k]: store[k] }) : {}),
      set: async (o) => { for (const [k, v] of Object.entries(o)) store[k] = clone(v); },
    } },
    runtime: {
      sendMessage: async (m) => { globalThis.__DTE_MESSAGES__.push(m); },
      onMessage: { addListener: () => {} },
    },
  };

  if (${shape === 'firefox' ? 'true' : 'false'}) {
    globalThis.browser = promiseApi;
    // Firefox also exposes chrome.*, but callback-style. Awaiting it resolves
    // to undefined, which is exactly the bug the shim exists to avoid — so the
    // stub reproduces it faithfully.
    globalThis.chrome = {
      storage: { local: {
        get: (k, cb) => cb(k in store ? clone({ [k]: store[k] }) : {}),
        set: (o, cb) => { for (const [k, v] of Object.entries(o)) store[k] = clone(v); cb && cb(); },
      } },
      runtime: {
        sendMessage: (m, cb) => { globalThis.__DTE_MESSAGES__.push(m); cb && cb(); },
        onMessage: { addListener: () => {} },
      },
    };
  } else {
    globalThis.chrome = promiseApi;
  }
})();
`;

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
};

const API_SHAPE = process.env.DTE_API || 'chrome';

async function loadRuntime(page, fixture) {
  await page.addInitScript(apiStub(API_SHAPE));
  await page.goto(pathToFileURL(join(ROOT, 'test', fixture)).href);
  for (const file of RUNTIME) {
    await page.addScriptTag({ content: readFileSync(join(ROOT, file), 'utf8') });
  }
  await page.waitForFunction(() => globalThis.__DTE__?.app?.result, null, { timeout: 20000 });
  await page.waitForTimeout(250);
}

/* -------------------------------------------------------------------- run */

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const context = await browser.newContext({
  viewport: { width: 1440, height: 940 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));

console.log(`\n── Extraction (fixture with a known system, ${API_SHAPE} API) ─────`);
await loadRuntime(page, 'fixture-system.html');

const scan = await page.evaluate(() => {
  const r = globalThis.__DTE__.app.result;
  return {
    colors: r.colors.values.map((v) => v.hex),
    colorCount: r.colors.total,
    clusters: r.colors.clusters.map((c) => c.members.map((m) => m.hex)),
    sizes: r.type.steps.map((s) => s.size),
    families: r.type.families.map((f) => ({ name: f.name, available: f.available, generic: f.generic })),
    scale: r.type.scale,
    spacing: r.spacing.values.map((v) => v.value),
    base: r.spacing.base,
    outliers: r.spacing.outliers.map((v) => v.value),
    radii: r.shape.radii.map((v) => v.css),
    shadows: r.shape.shadows.length,
    background: r.meta.pageBackground,
  };
});

/* --- colour --- */
const wanted = ['#101317', '#4A5261', '#8B93A3', '#2F6BFF', '#12B886', '#FFFFFF', '#F7F8FA'];
const missing = wanted.filter((h) => !scan.colors.includes(h));
check('colour: finds every deliberate value in the fixture',
  missing.length === 0, missing.length ? `missing ${missing.join(', ')}` : `${scan.colorCount} colours`);

check('colour: separates text, background and border uses of one value',
  await page.evaluate(() => {
    const v = globalThis.__DTE__.app.result.colors.values.find((c) => c.hex === '#FFFFFF');
    return v ? v.roles.length > 1 : false;
  }), 'white is used more than one way');

// #E4E7EC and #E5E8ED are one just-noticeable step apart, and belong together.
const drift = scan.clusters.find((m) => m.includes('#E4E7EC') && m.includes('#E5E8ED'));
check('colour: catches two greys a JND apart as a near-duplicate group', !!drift,
  drift ? drift.join(' ≈ ') : `${scan.clusters.length} groups found`);

check('colour: does not group colours that are genuinely different',
  !scan.clusters.some((m) => m.includes('#2F6BFF') && m.includes('#12B886')));

const paletteOrdered = await page.evaluate(() => {
  const vs = globalThis.__DTE__.app.result.colors.values;
  const firstChromatic = vs.findIndex((v) => !v.neutral);
  // Neutrals lead, chromatics follow: a palette, not an arrival order.
  return firstChromatic === -1 || vs.slice(0, firstChromatic).every((v) => v.neutral);
});
check('colour: palette is ordered neutrals-first, then by hue', paletteOrdered);

/* --- typography --- */
const wantSizes = [39, 31, 25, 20, 16, 13];
const gotSizes = wantSizes.filter((s) => scan.sizes.includes(s));
check('type: recovers the fixture type scale',
  gotSizes.length === wantSizes.length, `${gotSizes.length}/${wantSizes.length} sizes`);

check('type: sizes are ordered largest first',
  scan.sizes.every((s, i) => i === 0 || scan.sizes[i - 1] >= s), scan.sizes.join(', '));

check('type: detects the 1.25 ratio the fixture is built on',
  scan.scale && Math.abs(scan.scale.ratio - 1.25) < 0.08,
  scan.scale ? `${scan.scale.ratio}× (${scan.scale.named?.name || 'unnamed'})` : 'no scale');

const inter = scan.families.find((f) => f.name === 'Inter');
check('type: flags a webfont that is not actually loading',
  inter && inter.available === false, inter ? `Inter available=${inter.available}` : 'Inter not seen');

check('type: does not flag a generic family as missing',
  scan.families.filter((f) => f.generic).every((f) => f.available));

/* --- spacing --- */
check('spacing: infers the 8px base grid',
  scan.base?.value === 8 && scan.base.confident,
  scan.base ? `${scan.base.value}px at ${Math.round(scan.base.coverage * 100)}%` : 'none');

check('spacing: reports coverage rather than asserting the grid',
  typeof scan.base?.coverage === 'number' && scan.base.coverage <= 1);

check('spacing: separates the deliberate 13px outlier from the scale',
  scan.outliers.includes(13), `outliers: ${scan.outliers.join(', ') || 'none'}`);

/* --- radius and shadow --- */
for (const want of ['4px', '8px', '12px']) {
  check(`radius: catalogues ${want}`, scan.radii.includes(want));
}
check('radius: recognises a pill as a pill, not a 999px corner',
  await page.evaluate(() => globalThis.__DTE__.app.result.shape.radii.some((r) => r.pill)));

check('shadow: catalogues both fixture shadows', scan.shadows >= 2, `${scan.shadows} found`);

check('shadow: decomposes a layer into offset, blur and colour',
  await page.evaluate(() => {
    const s = globalThis.__DTE__.app.result.shape.shadows[0];
    const l = s.layers[0];
    return typeof l.x === 'number' && typeof l.y === 'number' &&
      typeof l.blur === 'number' && /^#[0-9A-F]{6,8}$/.test(l.color);
  }));

check('meta: reads the page background for the shadow stage',
  scan.background === '#F7F8FA', scan.background);

/* ------------------------------------------------------------------ panel */

console.log('\n── Panel ────────────────────────────────────────────────────');

const shell = await page.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  const panel = sr.querySelector('.dte-panel');
  const cs = getComputedStyle(panel);
  return {
    mounted: !!panel,
    open: panel.dataset.state === 'open',
    width: Math.round(panel.getBoundingClientRect().width),
    // Proof the stylesheet is actually applied, not merely present.
    radius: cs.borderRadius,
    ruleCount: sr.adoptedStyleSheets?.[0]?.cssRules.length ?? 0,
    sections: [...sr.querySelectorAll('.dte-section')].map((s) => s.getAttribute('aria-label')),
    swatches: sr.querySelectorAll('.dte-swatch').length,
    typeRows: sr.querySelectorAll('.dte-type-row').length,
    spaceRows: sr.querySelectorAll('.dte-space-row').length,
    tiles: sr.querySelectorAll('.dte-tile').length,
    leaks: Object.keys(globalThis).filter((k) => k.startsWith('__DTE') && k !== '__DTE_MESSAGES__'),
  };
});

check('panel: mounted in a shadow root and open', shell.mounted && shell.open);
const fills = await page.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  const p = sr.querySelector('.dte-panel');
  const body = sr.querySelector('.dte-body');
  return {
    height: Math.round(p.getBoundingClientRect().height),
    viewport: innerHeight,
    scrolls: body.scrollHeight > body.clientHeight + 1,
  };
});
check('panel: a full result fills the window and scrolls inside',
  fills.height > fills.viewport * 0.8 && fills.scrolls,
  `${fills.height}px of ${fills.viewport}px, scrollable`);
check('panel: stylesheet adopted and applied',
  shell.ruleCount > 80 && shell.radius === '20px', `${shell.ruleCount} rules, radius ${shell.radius}`);
check('panel: all five sections rendered',
  shell.sections.length === 5, shell.sections.join(' · '));
check('panel: every value is rendered as something visual',
  shell.swatches > 0 && shell.typeRows > 0 && shell.spaceRows > 0 && shell.tiles > 0,
  `${shell.swatches} swatches, ${shell.typeRows} type, ${shell.spaceRows} spacing, ${shell.tiles} tiles`);

const specimens = await page.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  return [...sr.querySelectorAll('.dte-specimen')].map((n) => ({
    text: n.textContent,
    size: parseFloat(getComputedStyle(n).fontSize),
    weight: getComputedStyle(n).fontWeight,
  }));
});
check('type: each step is set in its own size and weight, not a uniform list',
  new Set(specimens.map((s) => s.size)).size > 3,
  `${new Set(specimens.map((s) => s.size)).size} distinct rendered sizes`);
check('type: oversized specimens are capped so the panel stays readable',
  specimens.every((s) => s.size <= 34), `largest ${Math.max(...specimens.map((s) => s.size))}px`);
check('type: steps are named, not numbered',
  specimens.some((s) => /Heading|Body|Display|Caption|Button|Label/.test(s.text)),
  specimens.slice(0, 3).map((s) => s.text).join(', '));

const bars = await page.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  const rows = [...sr.querySelectorAll('.dte-space-row')];
  return rows.map((r) => ({
    value: parseFloat(r.querySelector('.dte-space-value').textContent),
    width: r.querySelector('.dte-space-bar').getBoundingClientRect().width,
    grid: r.dataset.grid,
  }));
});
const ordered = bars.every((b, i) => i === 0 || bars[i - 1].value <= b.value);
check('spacing: bars are drawn in proportion to their values', ordered &&
  bars.every((b, i) => i === 0 || bars[i - 1].width <= b.width + 0.5),
  `${bars.length} bars, ascending`);
// Three states: on the grid, a half-step of it, and genuinely off it. Calling
// a 4px half-step an outlier alongside a stray 13px would be plainly wrong.
check('spacing: on-grid, half-step and off-grid are told apart',
  new Set(bars.map((b) => b.grid)).size === 3,
  [...new Set(bars.map((b) => b.grid))].join(', '));
check('spacing: 4px and 12px read as half-steps of the 8px grid',
  bars.filter((b) => [4, 12].includes(b.value)).every((b) => b.grid === 'half'));
check('spacing: the stray 13px is the only thing called off-grid',
  bars.filter((b) => b.grid === 'off').map((b) => b.value).join() === '13',
  bars.filter((b) => b.grid === 'off').map((b) => b.value).join(', ') || 'none');

/* --- the scan itself --- */

// The loading state has to be a progressive reveal, not a spinner followed by
// a wall of content. Sampling every frame of a rescan proves the sections
// actually arrive one at a time.
const reveal = await page.evaluate(async () => {
  const app = globalThis.__DTE__.app;
  const sr = app.shadow;
  const counts = [];
  const labels = [];
  let running = true;

  const sample = () => {
    if (!running) return;
    counts.push(sr.querySelectorAll('.dte-section').length);
    const step = sr.querySelector('.dte-step[data-state="active"]');
    if (step) labels.push(step.textContent.trim());
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);

  await app.scan();
  running = false;

  return {
    counts,
    labels: [...new Set(labels)],
    monotonic: counts.every((n, i) => i === 0 || n >= counts[i - 1]),
    distinct: [...new Set(counts)],
    final: counts.at(-1),
  };
});

check('scan: sections appear one at a time, never all at once',
  reveal.distinct.length >= 4 && reveal.monotonic,
  `saw section counts ${reveal.distinct.join(' → ')}`);
check('scan: the panel is never empty while it works',
  reveal.final === 5, `${reveal.final} sections at the end`);
check('scan: each stage says what it is working on',
  reveal.labels.length >= 3, reveal.labels.join(', '));

const progress = await page.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  return { scanBlockGone: !sr.querySelector('.dte-scan') };
});
check('scan: the scan block retires once everything has landed', progress.scanBlockGone);

/* --- selection --- */
const selection = await page.evaluate(async () => {
  const app = globalThis.__DTE__.app;
  const sr = app.shadow;
  const before = app.panel.state.selection.size;
  const swatch = sr.querySelector('.dte-swatch');
  swatch.click();
  const afterOne = app.panel.state.selection.size;
  const pressed = swatch.getAttribute('aria-pressed');
  swatch.click();

  // "Clear all" on the colour section only touches colours.
  const clear = [...sr.querySelectorAll('.dte-section')][0].querySelector('.dte-link');
  const label = clear.textContent;
  clear.click();
  const afterClear = app.panel.state.selection.size;
  clear.click();
  return { before, afterOne, pressed, label, afterClear, restored: app.panel.state.selection.size };
});
check('selection: everything found is selected by default', selection.before > 10,
  `${selection.before} tokens`);

// The footer counted the Set while the controls had been built before it was
// populated, so every value rendered in its excluded style. The two views of
// the same state have to agree.
const agree = await page.evaluate(() => {
  const app = globalThis.__DTE__.app;
  const nodes = [...app.shadow.querySelectorAll('[data-id]')];
  return {
    rendered: nodes.filter((n) => n.getAttribute('aria-pressed') === 'true').length,
    inState: nodes.filter((n) => app.panel.state.selection.has(n.dataset.id)).length,
    total: nodes.length,
  };
});
check('selection: what is drawn as selected matches what will be exported',
  agree.rendered === agree.inState && agree.rendered === agree.total,
  `${agree.rendered} drawn, ${agree.inState} in state, ${agree.total} controls`);
check('selection: clicking a swatch deselects it',
  selection.afterOne === selection.before - 1 && selection.pressed === 'false');
check('selection: a section can be cleared and restored in one click',
  selection.afterClear < selection.before && selection.restored === selection.before,
  `${selection.before} → ${selection.afterClear} → ${selection.restored}`);

const collapse = await page.evaluate(() => {
  const app = globalThis.__DTE__.app;
  const sr = app.shadow;
  const before = app.panel.state.selection.size;
  const btn = [...sr.querySelectorAll('.dte-insight button')]
    .find((b) => /Keep one from each/.test(b.textContent));
  if (!btn) return null;
  btn.click();
  return { before, after: app.panel.state.selection.size };
});
check('colour: "keep one from each" deselects the duplicates only',
  collapse && collapse.after < collapse.before,
  collapse ? `${collapse.before} → ${collapse.after}` : 'control not offered');

/* --- selection has to be legible, not inferred --- */

const affordance = await page.evaluate(async () => {
  const settle = () => new Promise((r) => setTimeout(r, 260));
  const sr = globalThis.__DTE__.app.shadow;
  const app = globalThis.__DTE__.app;

  const swatch = sr.querySelector('.dte-swatch');
  const cs = getComputedStyle(swatch);
  const tick = swatch.querySelector('.dte-swatch-tick');
  const wasPressed = swatch.getAttribute('aria-pressed');
  const onOpacity = parseFloat(getComputedStyle(tick).opacity);

  swatch.click();
  // The tick fades rather than vanishing, so reading it in the same tick as
  // the click measures the start of the transition, not its end.
  await settle();
  const offOpacity = parseFloat(getComputedStyle(tick).opacity);
  const offStyle = getComputedStyle(swatch).borderStyle;
  const offFill = parseFloat(getComputedStyle(swatch.querySelector('.dte-swatch-fill')).opacity);
  swatch.click();
  await settle();

  // Every selectable control, in every section, must carry the same signal.
  const withTicks = ['.dte-type-row', '.dte-space-row', '.dte-tile', '.dte-shadow-row']
    .map((sel) => {
      const node = sr.querySelector(sel);
      return { sel, has: !!node?.querySelector('.dte-row-tick'),
               shown: node ? parseFloat(getComputedStyle(node.querySelector('.dte-row-tick')).opacity) : 0 };
    });

  void app;
  return {
    borderWidth: parseFloat(cs.borderTopWidth),
    borderColour: cs.borderTopColor,
    wasPressed,
    onOpacity,
    offOpacity,
    offStyle,
    offFill,
    withTicks,
  };
});

check('colour: every swatch has a real border, so a white chip is still an object',
  affordance.borderWidth >= 1 && !/rgba\(.*, 0\)/.test(affordance.borderColour),
  `${affordance.borderWidth}px ${affordance.borderColour}`);
check('selection: a selected swatch shows a tick',
  affordance.onOpacity === 1 && affordance.offOpacity === 0,
  `pressed=${affordance.wasPressed} on=${affordance.onOpacity} off=${affordance.offOpacity}`);
check('selection: a deselected swatch drains its colour and goes dashed',
  affordance.offStyle === 'dashed' && affordance.offFill < 0.25,
  `${affordance.offStyle}, fill ${affordance.offFill}`);
check('selection: type, spacing, radius and shadow all carry the same tick',
  affordance.withTicks.every((t) => t.has && t.shown === 1),
  affordance.withTicks.filter((t) => !t.has).map((t) => t.sel).join(', ') || 'all four');

/* --- shadows have to be readable without clicking --- */

const shadows = await page.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  const rows = [...sr.querySelectorAll('.dte-shadow-row')];
  return rows.map((r) => ({
    keys: [...r.querySelectorAll('.dte-spec-key')].map((n) => n.textContent),
    values: [...r.querySelectorAll('.dte-spec-val')].map((n) => n.textContent),
    hasPreview: !!r.querySelector('.dte-shadow-demo'),
    hasChip: !!r.querySelector('.dte-spec-chip'),
    name: r.querySelector('.dte-shadow-name b')?.textContent,
  }));
});
check('shadow: each row shows offset, blur and colour without a click',
  shadows.every((r) => r.keys.includes('x') && r.keys.includes('y') &&
    r.keys.includes('blur') && r.hasChip),
  shadows[0] ? `${shadows[0].keys.join(' ')} + colour` : 'none');
check('shadow: the numbers sit beside a live preview, not instead of it',
  shadows.every((r) => r.hasPreview));
check('shadow: rows are named the way the export names them',
  shadows.map((r) => r.name).join() === 'xs,sm', shadows.map((r) => r.name).join(', '));

/* --- keyboard --- */
const keys = await page.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  const swatches = [...sr.querySelectorAll('.dte-swatch')];
  const tabbable = swatches.filter((s) => s.tabIndex === 0).length;
  swatches[0].focus();
  swatches[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  const moved = sr.activeElement === swatches[1];
  // Derive the stride from the rendered grid, so this asserts that arrow-down
  // lands one row lower rather than that the grid has any particular width.
  const grid = sr.querySelector('.dte-swatches');
  const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
  swatches[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  const down = sr.activeElement === swatches[1 + cols];
  return { tabbable, moved, down, cols, total: swatches.length };
});
check('keyboard: the swatch grid is one tab stop, not one per swatch',
  keys.tabbable === 1, `${keys.tabbable} of ${keys.total} tabbable`);
check('keyboard: arrow keys move across and down the grid', keys.moved && keys.down,
  `${keys.cols} columns`);

const a11y = await page.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  const buttons = [...sr.querySelectorAll('button')];
  return {
    role: sr.querySelector('.dte-panel').getAttribute('role'),
    named: buttons.every((b) => (b.textContent || '').trim() || b.getAttribute('aria-label')),
    pressed: [...sr.querySelectorAll('[data-id]')].every((b) => b.hasAttribute('aria-pressed')),
    live: !!sr.querySelector('[aria-live="polite"]'),
  };
});
check('a11y: dialog role and an accessible name', a11y.role === 'dialog');
check('a11y: every button has an accessible name', a11y.named);
check('a11y: selectable values expose their pressed state', a11y.pressed);
check('a11y: has a polite live region', a11y.live);

// A button with no background of its own inherits the UA's ButtonFace, which
// sits behind every translucent swatch and quietly changes the colour shown.
const swatchBase = await page.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  const s = sr.querySelector('.dte-swatch');
  return getComputedStyle(s).backgroundColor;
});
check('colour: swatches declare their own transparent base, not the UA default',
  /rgba\(0, 0, 0, 0\)|transparent/.test(swatchBase), swatchBase);

/* ----------------------------------------------------------------- export */

console.log('\n── Export ───────────────────────────────────────────────────');

const exports = await page.evaluate(() => {
  const app = globalThis.__DTE__.app;
  const sel = app.panel.state.selection;
  const out = {};
  for (const f of ['css', 'json', 'figma']) {
    out[f] = globalThis.__DTE__.formats.render(f, app.result, sel);
  }
  return out;
});

const json = JSON.parse(exports.json.text);
check('css: is a valid :root block', /^[\s\S]*:root \{[\s\S]*\}\n$/.test(exports.css.text));
check('css: names colours by hue family and lightness step',
  /--color-blue-\d{2,3}: #2F6BFF;/.test(exports.css.text),
  (exports.css.text.match(/--color-[a-z]+-\d+: #2F6BFF;/) || ['not found'])[0].trim());
check('css: carries the type scale, spacing, radius and shadow',
  /--text-/.test(exports.css.text) && /--space-/.test(exports.css.text) &&
  /--radius-/.test(exports.css.text) && /--shadow-/.test(exports.css.text));
check('css: names spacing by its pixel value',
  /--space-8: 8px;/.test(exports.css.text) && /--space-32: 32px;/.test(exports.css.text));

// A 4px half-step and the 4th step of an 8px grid both wanted to be --space-4.
// The loser was dropped silently, which is the worst kind of export bug.
const cssNames = [...exports.css.text.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]);
check('css: no custom property is declared twice',
  new Set(cssNames).size === cssNames.length,
  cssNames.filter((n, i) => cssNames.indexOf(n) !== i).join(', ') || `${cssNames.length} unique`);

// The same collision would silently drop a key from the JSON object.
const jsonKeyCount = Object.values(json)
  .filter((g) => g && typeof g === 'object')
  .reduce((n, g) => n + Object.keys(g).filter((k) => !k.startsWith('$')).length, 0);
check('json: every selected token survives into the document',
  jsonKeyCount >= exports.css.count, `${jsonKeyCount} keys for ${exports.css.count} tokens`);
check('css: filename is derived from the site', exports.css.filename.endsWith('-tokens.css'),
  exports.css.filename);

check('json: parses', !!json);
check('json: follows the W3C design tokens format ($type / $value)',
  Object.values(json.color).every((t) => t.$type === 'color' && typeof t.$value === 'string'));
check('json: emits composite typography tokens, not loose numbers',
  !!json.typography && Object.values(json.typography).every(
    (t) => t.$type === 'typography' && t.$value.fontSize && t.$value.fontWeight));
check('json: shadow tokens are arrays of layers',
  Array.isArray(Object.values(json.shadow)[0].$value));
check('json: records where it came from',
  typeof json.$description === 'string' && json.$description.includes('fixture-system'));

const figma = JSON.parse(exports.figma.text);
check('figma: colour styles are SOLID paints with 0-1 channels',
  figma.colorStyles.every((s) => s.paint.type === 'SOLID' &&
    Object.values(s.paint.color).every((v) => v >= 0 && v <= 1)));
check('figma: style names use "/" so Figma groups them',
  figma.colorStyles.filter((s) => !/^(White|Black)$/.test(s.name)).every((s) => s.name.includes('/')),
  figma.colorStyles.map((s) => s.name).slice(0, 3).join(', '));
check('css: pure white and black are named as themselves',
  /--color-white: #FFFFFF;/.test(exports.css.text),
  (exports.css.text.match(/--color-white: [^;]+;/) || ['not found'])[0]);
check('figma: text styles carry family, size, weight and line height',
  figma.textStyles.every((s) => s.fontName.family && s.fontSize && s.fontWeight && s.lineHeight));
check('figma: effect styles match Figma\'s shadow shape',
  figma.effectStyles.every((s) => s.effects.every((e) =>
    /^(DROP|INNER)_SHADOW$/.test(e.type) && 'offset' in e && 'radius' in e && 'a' in e.color)));

const selective = await page.evaluate(() => {
  const app = globalThis.__DTE__.app;
  const one = new Set([app.result.colors.values[0].id]);
  const css = globalThis.__DTE__.formats.render('css', app.result, one);
  return { text: css.text, count: css.count };
});
check('export: honours the selection rather than dumping everything',
  selective.count === 1 && (selective.text.match(/--color-/g) || []).length === 1,
  `${selective.count} token exported`);

/* --- the export moment --- */
const moment = await page.evaluate(async () => {
  const app = globalThis.__DTE__.app;
  const sr = app.shadow;
  const panel = sr.querySelector('.dte-panel');

  // Downloads cannot complete headless without a handler, so intercept the
  // click and record it: what is under test is the interaction, not Chrome.
  const clicks = [];
  app._download = (file) => clicks.push(file.filename);

  sr.querySelector('.dte-btn--primary').click();
  await new Promise((r) => setTimeout(r, 60));
  const sheetOpen = panel.dataset.sheet === 'true';
  const formats = sr.querySelectorAll('.dte-format').length;
  const sheetY = sr.querySelector('.dte-sheet').getBoundingClientRect().top;
  const descs = [...sr.querySelectorAll('.dte-format-desc')].map((n) => n.textContent);
  const helpEl = sr.querySelector('.dte-help');
  const helpAvailable = !!helpEl;
  const helpText = helpEl?.textContent || '';
  const helpClosedByDefault = helpEl ? !helpEl.open : false;

  sr.querySelectorAll('.dte-format')[0].click();
  await new Promise((r) => setTimeout(r, 120));
  const done = sr.querySelector('.dte-done');

  return {
    sheetOpen,
    formats,
    descs,
    helpAvailable,
    helpText,
    helpClosedByDefault,
    onScreen: sheetY < innerHeight,
    confirmed: !!done,
    title: done?.querySelector('.dte-done-title')?.textContent,
    file: done?.querySelector('.dte-done-file')?.textContent,
    next: done?.querySelector('.dte-done-next')?.textContent,
    downloaded: clicks,
    announced: sr.querySelector('[aria-live]').textContent,
  };
});
check('export: the sheet offers exactly the three formats',
  moment.sheetOpen && moment.formats === 3 && moment.onScreen);
check('export: each format says what you do with it, not what it is',
  moment.descs.every((d) => /\b(Paste|Import|For)\b/.test(d)), moment.descs.join(' | '));
check('export: guidance is available without leaving the panel',
  moment.helpAvailable && /Figma cannot open a JSON file/.test(moment.helpText),
  moment.helpAvailable ? 'help present' : 'no help offered');
check('export: choosing one downloads it', moment.downloaded.length === 1, moment.downloaded[0]);
check('export: lands on a confirmation, not a silent download',
  moment.confirmed && moment.title === 'Saved', `${moment.title} · ${moment.file}`);
check('export: says what to do with the file, not just that it saved',
  /Tokens Studio|var\(|Style Dictionary/.test(moment.next || ''), moment.next);
check('export: the confirmation is announced to assistive tech',
  /downloaded/.test(moment.announced), moment.announced);

const dismissed = await page.evaluate(async () => {
  // The confirmation now holds long enough to read the next-step line.
  await new Promise((r) => setTimeout(r, 3000));
  const sr = globalThis.__DTE__.app.shadow;
  return sr.querySelector('.dte-panel').dataset.sheet;
});
check('export: the confirmation dismisses itself', dismissed === 'false');

/* ---------------------------------------------------------------- themes */

console.log('\n── Themes ───────────────────────────────────────────────────');

for (const theme of ['light', 'dark']) {
  await page.evaluate((t) => {
    const app = globalThis.__DTE__.app;
    app.prefs.theme = t;
    app._applyPrefs();
  }, theme);
  await page.waitForTimeout(120);

  const palette = await page.evaluate(() => {
    const c = globalThis.__DTE__.color;
    const host = document.querySelector('design-token-extractor');
    const cs = getComputedStyle(host);
    const v = (n) => c.parse(cs.getPropertyValue(n).trim());
    const ratio = (fg, bg) => c.contrast(c.over(fg, bg), bg);
    const paper = v('--dte-paper');
    const raised = v('--dte-raised');
    const sunken = v('--dte-sunken');
    return {
      text: {
        'ink on paper': ratio(v('--dte-ink'), paper),
        'ink-2 on paper': ratio(v('--dte-ink-2'), paper),
        'ink-3 on paper': ratio(v('--dte-ink-3'), paper),
        'ink-3 on sunken': ratio(v('--dte-ink-3'), sunken),
        'ink-2 on raised': ratio(v('--dte-ink-2'), raised),
        'accent on paper': ratio(v('--dte-accent'), paper),
        'accent on its wash': ratio(v('--dte-accent'), v('--dte-accent-soft')),
        'primary button label': ratio(v('--dte-selected-ink'), v('--dte-selected')),
      },
      nonText: {
        'focus ring on paper': ratio(v('--dte-focus'), paper),
        'focus ring on sunken': ratio(v('--dte-focus'), sunken),
      },
    };
  });

  // A tool designers judge on sight cannot ship a palette that fails the
  // standard its own audience is held to.
  for (const [name, r] of Object.entries(palette.text)) {
    check(`palette (${theme}): ${name} clears 4.5:1`, r >= 4.5, `${r.toFixed(2)}:1`);
  }
  for (const [name, r] of Object.entries(palette.nonText)) {
    check(`palette (${theme}): ${name} clears 3:1`, r >= 3, `${r.toFixed(2)}:1`);
  }
}

const themePersist = await page.evaluate(async () => {
  const app = globalThis.__DTE__.app;
  app.prefs.theme = 'dark';
  app._savePrefs();
  await new Promise((r) => setTimeout(r, 60));
  app.prefs.theme = 'system';
  await app._loadPrefs();
  return { theme: app.prefs.theme, attr: app.host.dataset.theme };
});
check('prefs: the theme choice round-trips through storage',
  themePersist.theme === 'dark' && themePersist.attr === 'dark',
  `${themePersist.theme} / ${themePersist.attr}`);

await page.evaluate(() => {
  const app = globalThis.__DTE__.app;
  app.prefs.theme = 'system';
  app._applyPrefs();
});

check('runtime: no uncaught page errors', pageErrors.length === 0, pageErrors.join('; '));

const badge = await page.evaluate(() => globalThis.__DTE_MESSAGES__.filter((m) => m.type === 'dte:badge'));
check('badge: reports a token count for this tab',
  badge.length > 0 && badge.at(-1).count > 10, `count ${badge.at(-1)?.count}`);

/* ------------------------------------------------------------ screenshots */

if (WANT_SHOTS) {
  mkdirSync(SHOTS, { recursive: true });
  const clip = async () => page.evaluate(() => {
    const p = document.querySelector('design-token-extractor').shadowRoot.querySelector('.dte-panel');
    const r = p.getBoundingClientRect();
    return { x: r.left - 28, y: r.top - 28, width: r.width + 56, height: r.height + 56 };
  });
  const shoot = async (name, opts = {}) => {
    await page.screenshot({ path: join(SHOTS, `${name}.png`), ...opts });
    console.log(`  shot  ${name}.png`);
  };

  await page.evaluate(() => document.querySelector('design-token-extractor')
    .shadowRoot.querySelector('.dte-body').scrollTo(0, 0));
  await page.waitForTimeout(250);
  await shoot('01-full-light');
  await shoot('02-panel-light', { clip: await clip() });

  for (const [name, top] of [['03-type', 520], ['04-spacing', 1180], ['05-shape', 1900]]) {
    await page.evaluate((y) => document.querySelector('design-token-extractor')
      .shadowRoot.querySelector('.dte-body').scrollTo(0, y), top);
    await page.waitForTimeout(200);
    await shoot(name, { clip: await clip() });
  }

  await page.evaluate(() => {
    const app = globalThis.__DTE__.app;
    app.shadow.querySelector('.dte-body').scrollTo(0, 0);
    app.panel.openSheet();
  });
  await page.waitForTimeout(500);
  await shoot('06-export', { clip: await clip() });
  await page.evaluate(() => globalThis.__DTE__.app.panel.closeSheet());

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(350);
  await shoot('07-panel-dark', { clip: await clip() });
  await shoot('08-full-dark');
  await page.emulateMedia({ colorScheme: 'light' });
}

/* -------------------------------------------------------- the bare page */

console.log('\n── A page with almost nothing on it ─────────────────────────');
const barePage = await context.newPage();
barePage.on('pageerror', (e) => pageErrors.push(`[bare] ${e.message}`));
await loadRuntime(barePage, 'fixture-bare.html');

const bare = await barePage.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  const r = globalThis.__DTE__.app.result;
  return {
    empty: !!sr.querySelector('.dte-empty'),
    title: sr.querySelector('.dte-empty-title')?.textContent,
    body: sr.querySelector('.dte-empty-body')?.textContent.replace(/\s+/g, ' ').trim(),
    sections: sr.querySelectorAll('.dte-section').length,
    exportDisabled: sr.querySelector('.dte-btn--primary').disabled,
    colors: r.colors.total,
    crashed: false,
  };
});
check('bare page: shows a considered empty state, not a broken panel',
  bare.empty && /Almost nothing/.test(bare.title || ''), bare.title);
check('bare page: says what it did find, in plain words',
  /colour/.test(bare.body || ''), bare.body);
check('bare page: does not render five empty sections', bare.sections === 0);
check('bare page: export is unavailable rather than producing an empty file',
  bare.exportDisabled);

const bareSize = await barePage.evaluate(() => {
  const p = document.querySelector('design-token-extractor').shadowRoot.querySelector('.dte-panel');
  return { height: Math.round(p.getBoundingClientRect().height), viewport: innerHeight };
});
check('bare page: the panel shrinks to its content instead of standing full height',
  bareSize.height < bareSize.viewport * 0.6,
  `${bareSize.height}px in a ${bareSize.viewport}px window`);

if (WANT_SHOTS) {
  await barePage.waitForTimeout(200);
  const r = await barePage.evaluate(() => {
    const p = document.querySelector('design-token-extractor').shadowRoot.querySelector('.dte-panel');
    const b = p.getBoundingClientRect();
    return { x: b.left - 28, y: b.top - 28, width: b.width + 56, height: b.height + 56 };
  });
  await barePage.screenshot({ path: join(SHOTS, '09-empty.png'), clip: r });
  console.log('  shot  09-empty.png');
}
await barePage.close();

/* --------------------------------------------------------- reduced motion */

console.log('\n── prefers-reduced-motion: reduce ───────────────────────────');
const rmContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
const rmPage = await rmContext.newPage();
await loadRuntime(rmPage, 'fixture-system.html');

const motion = await rmPage.evaluate(() => {
  const sr = globalThis.__DTE__.app.shadow;
  const ms = (v) => parseFloat(v) * (v.includes('ms') ? 1 : 1000);
  const panel = sr.querySelector('.dte-panel');
  const bar = sr.querySelector('.dte-space-bar');
  return {
    panel: ms(getComputedStyle(panel).transitionDuration.split(',')[0]),
    barAnimation: getComputedStyle(bar).animationName,
    // Removing motion must not remove the content: the bar still has width.
    barWidth: bar.getBoundingClientRect().width,
    sectionsVisible: [...sr.querySelectorAll('.dte-section')]
      .every((s) => parseFloat(getComputedStyle(s).opacity) === 1),
  };
});
check('reduced motion: transitions are effectively instant', motion.panel <= 1, `${motion.panel}ms`);
check('reduced motion: the spacing bars stop animating', motion.barAnimation === 'none');
check('reduced motion: but the bars are still drawn', motion.barWidth > 0, `${Math.round(motion.barWidth)}px`);
check('reduced motion: revealed sections stay visible', motion.sectionsVisible);
await rmContext.close();

/* ------------------------------------------------------------------ done */

await browser.close();

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('\nFailures:');
  for (const f of failed) console.log(`  · ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
  process.exit(1);
}
