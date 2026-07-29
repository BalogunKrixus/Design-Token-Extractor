# addons.mozilla.org submission

```
npm test                # must pass first
npm run package         # builds both zips and runs the AMO linter
```

Upload `dist/design-token-extractor-firefox-v1.0.0.zip` at
[addons.mozilla.org/developers/addon/submit/distribution](https://addons.mozilla.org/developers/addon/submit/distribution).

AMO differs from the Chrome Web Store in three ways worth knowing before you start:

- **No registration fee.** Sign in with a Firefox Account and submit.
- **Signing is mandatory.** Every add-on is signed by Mozilla; an unsigned build will
  not install in release Firefox. Submitting is what signs it.
- **Source code may be requested.** Only for obfuscated or build-tool output. This
  ships readable, unbundled JavaScript, so it does not apply.

`npm run package` runs `web-ext lint` — the same linter AMO runs on submission — and
fails the build on errors. It currently reports **zero errors and zero warnings**.

---

## What the Firefox build changes

Nothing in `src/`. Every JavaScript file is byte-identical to the Chrome package.
Only `manifest.json` is regenerated, by `firefoxManifest()` in `tools/package.mjs`:

| Chrome | Firefox | Why |
|---|---|---|
| `background.service_worker` | `background.scripts` | Firefox MV3 uses an event page |
| `minimum_chrome_version: 111` | *removed* | Meaningless in Gecko, and the linter flags it |
| — | `browser_specific_settings.gecko` | AMO needs an id and a version floor |
| — | `data_collection_permissions: none` | Machine-readable "collects nothing" |

The code was written for both engines from the start. Every extension API goes
through `globalThis.browser ?? globalThis.chrome`, and the packager fails the build
on a bare `chrome.` call — Firefox's `chrome.*` is callback-based, so awaiting it
resolves to `undefined` without throwing, which is a silent failure that costs a day
to find.

---

## Submission form

**Distribution:** *On this site* (listed publicly on AMO).

**Name**
```
Design Token Extractor
```

**Summary** (250 character limit on AMO — this is 246; more room than Chrome's 132)
```
Read any site's real design system: colour, type scale, spacing, corner radius and shadows, shown as swatches and specimens rather than a table of numbers. Export CSS variables, W3C design tokens or Figma styles. Measured locally, never uploaded.
```

**Description** — the same body as the Chrome listing in `STORE-LISTING.md`. AMO
renders limited HTML; plain paragraphs and `<b>` work, and bullet characters are fine
as literal text.

**Categories:** **Web Development**. That is AMO's nearest equivalent to Chrome's
Developer Tools — AMO has no category by that name. Do not add a second: "Privacy &
Security" is for add-ons that *protect* privacy, not ones that happen to be private,
and miscategorisation is something reviewers push back on.

**Tags:** `design`, `design-system`, `design-tokens`, `css`, `colors`, `typography`,
`figma`, `developer`, `web-development`, `css-variables`

**Support email / site:** optional. Link the GitHub repo if it is public.

**License:** **MIT** is the simplest and most permissive. **MPL 2.0** is Mozilla's own
default and the alternative if you want changes to your files published back. Whichever
you pick, add the matching `LICENSE` file to the repo so the two agree.

---

## Privacy

AMO asks one question rather than Chrome's permission-by-permission form.

**Does your add-on collect or transmit user data?** — **No.**

The manifest declares the same thing in machine-readable form, so this should be
pre-filled:

```json
"data_collection_permissions": { "required": ["none"] }
```

**Privacy policy:** not required when nothing is collected.

**Notes for reviewers** (optional, but it speeds things up):
```
No build step is involved. The source is readable, unbundled JavaScript exactly as it
appears in the package — no minification, no bundler, no remote code. The only file
that differs from the Chrome build is manifest.json, which swaps the background key
and adds browser_specific_settings.

Permissions: activeTab, scripting and storage. There are no host permissions and no
static content scripts, so nothing runs on any page until the user clicks the toolbar
icon or presses Alt+Shift+D. The extension then injects its analysis and interface
into that one tab only.

There are no network requests of any kind and no analytics. Every value is measured
locally from the DOM and computed styles of the page being viewed, and every export is
generated in the page and saved with a Blob URL. The only data written to storage.local
is two interface preferences: colour theme and which side the panel sits on.

The interface renders inside a shadow root, and page-derived strings are only ever
inserted with textContent.

To test: open any content-heavy website and click the toolbar icon. A panel opens on
the right and fills in as it scans. Export offers CSS, JSON and Figma formats; each
downloads a file. Esc closes the panel.
```

---

## Images

Reuse the Chrome assets in `dist/store/` — AMO accepts the same screenshots and has no
required dimensions, unlike Chrome's strict 1280×800.

| Asset | File |
|---|---|
| Icon | `icons/icon-128.png` |
| Screenshots | `dist/store/screenshot-*.png` |

AMO has no promo-tile equivalent, so `promo-tile-440x280.png` is Chrome-only.

---

## Version compatibility

The generated manifest sets:

```json
"strict_min_version": "140.0"           // desktop
"gecko_android": { "strict_min_version": "142.0" }
```

**This is a judgment call worth reviewing.** The code itself only needs Firefox **113**
— MV3 and the `action` API arrived in 109, `adoptedStyleSheets` in 101, and the panel
stylesheet's newest feature landed in 113. The floor is higher only because
`data_collection_permissions` needs 140 on desktop and 142 on Android.

The trade:

- **Keep 140/142** — the "collects nothing" declaration is machine-readable, and the
  linter is silent. Firefox 140 is the current ESR, so anyone below it is on an
  unsupported build.
- **Drop to 113** — reaches older installs, at the cost of one informational lint
  warning (`MISSING_DATA_COLLECTION_PERMISSIONS`) and losing the declaration.

Change `strict_min_version` in `firefoxManifest()` in `tools/package.mjs` if you want
the wider reach.

---

## Before you submit

- [ ] `npm test` passes — 113 behaviour checks, run under both API shapes, plus 22
      end-to-end checks against the packaged extension
- [ ] `npm run package` reports no errors and no AMO-linter warnings
- [ ] **Load it in real Firefox once**: `about:debugging` → This Firefox → Load
      Temporary Add-on → pick `dist/firefox/manifest.json`. This is the one step no
      automated check here can replace
- [ ] Firefox Account ready

Review is usually faster than Chrome's — often hours for a listed add-on with no data
collection and no host permissions.
