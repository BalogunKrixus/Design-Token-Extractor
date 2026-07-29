# Chrome Web Store submission

Everything the Developer Dashboard asks for, ready to paste.

```
npm test                      # must pass first
npm run package               # builds dist/design-token-extractor-chrome-v1.0.0.zip
npm run store-assets          # builds dist/store/
```

Upload: `dist/design-token-extractor-chrome-v1.0.0.zip`
Images: `dist/store/`

---

## Store listing tab

**Item name**
```
Design Token Extractor
```

**Short description** (132 character limit — this is 125, and matches the manifest)
```
Read any site's real design system: colour, type scale, spacing, radius and shadows. Export CSS, JSON tokens or Figma styles.
```

**Category** — `Developer Tools`

`Workflow & Planning` is the alternative if you would rather reach designers than
engineers. Developer Tools has far more traffic; Workflow has less competition. The
audience for this is designers, but they look in Developer Tools for extensions.

**Language** — English (United Kingdom)

**Detailed description**

The store prompts for "what the item does and why users should install it", so this
leads with the job it replaces rather than with the feature list.

```
Find a site with an interface you admire, and getting anything usable out of it means opening dev tools, clicking elements one at a time, squinting at hex codes and copying numbers into a notes file. Twenty minutes later you have a rough approximation and no idea what you missed.

Design Token Extractor does it in about a second, and hands you a file at the end.

Open any page, click the icon, and you get that site's actual design system: the full colour palette, the type scale, the spacing rhythm, every corner radius and every shadow — read from the page as it really renders, not from what a stylesheet claims. Then export it as CSS variables, a JSON design tokens file, or Figma styles.

WHY YOU MIGHT WANT IT

• Competitive audits that end in something reusable, not a screenshot
• Matching or rebuilding an existing site's visual language without guessing
• Documenting a design system nobody ever wrote down — including your own
• Learning how a site you admire is actually put together

WHAT IT READS

• Colour — every value the page paints, separated by the job it does. Text, background, border, icon and shadow colours are told apart, each with a count of where it is used
• Typography — every family, size, weight, line height and letter spacing, arranged as a type scale rather than a flat list, with the ratio between steps worked out
• Spacing — padding, margin and gap values, with the underlying grid inferred and anything sitting off it flagged
• Corner radius — every distinct radius, drawn as a real corner
• Shadows — every distinct shadow with its offset, blur, spread and colour, beside a live preview

EVERYTHING IS SHOWN, NOT LISTED

Colours are swatches at a size you can actually judge, not hex codes in a table. Each type step is set in its own font, size and weight, so you see the hierarchy instead of reading about it. Spacing bars are drawn at true relative scale, so the rhythm is visible without reading a single number. Shadows are previewed on the scanned page's own background colour — a shadow tuned for a white page is invisible on a dark one, and showing it there would tell you nothing.

THREE EXPORTS, AND IT EXPLAINS WHICH ONE YOU WANT

• CSS variables — custom properties ready to drop into a stylesheet and use with var(). Nothing to install
• JSON design tokens — the W3C Design Tokens format, so a tool like Style Dictionary can generate CSS, iOS, Android and Tailwind from one file
• Figma styles — colour, text and effect styles in Figma's own shape, for import through the Tokens Studio plugin

Untick anything that is not really part of the system before you export. If you have never used a token pipeline, the panel tells you plainly which format is for you and what to do with it.

IT TELLS YOU WHEN IT ISN'T SURE

Colours too close together to tell apart are reported as a near-identical group — the four greys that were meant to be one grey — rather than quietly merged, because that is usually the most useful thing on the screen. The spacing grid comes with the share of values that genuinely fit it. When a type scale doesn't hold to one ratio, it says so instead of inventing one. And a webfont that failed to load is flagged, because the sizes you are looking at are then the fallback, not the design.

BUILT TO BE USED

Light and dark, following your system. Full keyboard navigation, including arrow keys across the colour grid. Respects reduced-motion settings. The panel's own palette is contrast-tested in both themes on every build.

PRIVACY

Nothing is uploaded, ever. No analytics, no accounts, and no network requests of any kind — the build fails if one so much as appears in the source. The extension holds no standing permission to read any site: it is injected into a tab only when you click the icon, only for that tab, and it cannot see a page you have not opened it on. Every value is measured in your browser and every export is written there.

One page at a time, at the width you scanned it — a responsive site will report different spacing at a different window size.
```

---

## Privacy practices tab

**Single purpose** (required, one sentence)
```
Reads the design values of the page the user is viewing — colour, typography, spacing, corner radius and shadows — and lets the user export them as a design token file.
```

**Permission justifications** — each is required and reviewers read them.

`activeTab`
```
Used to read the DOM and computed styles of the page the user explicitly invokes the
extension on, in order to collect the colour, typography, spacing, corner radius and
shadow values it displays. Access is granted only by the user clicking the toolbar
icon or pressing the keyboard shortcut, and only for that tab.
```

`scripting`
```
Used to inject the extension's analysis and interface code into the active tab when
the user clicks the toolbar icon. The extension deliberately declares no static
content scripts, so no code runs on any page until the user asks for it.
```

`storage`
```
Used to remember two interface preferences locally: the panel's colour theme (system,
light or dark) and which side of the window it is docked to. No page content, scan
results or personal data is stored.
```

**Are you using remote code?** — **No.** All code is contained in the package.

**Data usage** — tick **nothing**, then confirm all three certifications:
- Not being sold to third parties
- Not being used for purposes unrelated to the item's single purpose
- Not being used to determine creditworthiness or for lending purposes

A privacy policy URL is only required if you declare a data type. Nothing is
collected, so it can be left blank.

---

## Images

| Asset | Size | File |
|---|---|---|
| Store icon | 128×128 | `icons/icon-128.png` |
| Screenshot 1 | 1280×800 | `dist/store/screenshot-1-colour.png` |
| Screenshot 2 | 1280×800 | `dist/store/screenshot-2-type.png` |
| Screenshot 3 | 1280×800 | `dist/store/screenshot-3-spacing.png` |
| Screenshot 4 | 1280×800 | `dist/store/screenshot-4-shadows.png` |
| Screenshot 5 | 1280×800 | `dist/store/screenshot-5-export.png` |
| Small promo tile | 440×280 | `dist/store/promo-tile-440x280.png` |

Five screenshots is the maximum. A sixth, `screenshot-6-dark.png`, is generated in
case you would rather show dark mode than one of the others.

The screenshots are captured from the real extension scanning `test/fixture-system.html`,
a fictional demo page. Its host name is displayed as `northbound.design` so the panel
does not show a `file://` placeholder; nothing else about the capture is staged.

---

## Before you submit

- [ ] `npm test` passes (113 behaviour checks + 21 end-to-end checks)
- [ ] `npm run package` reports no problems
- [ ] Loaded unpacked and clicked through it yourself on a few real sites
- [ ] Developer account registered and the one-off $5 USD fee paid
- [ ] Visibility set — **Unlisted** for a first submission is worth considering: it
      still goes through the full review, so any problem surfaces before the listing
      is public

Review is typically a few hours to a few days. An extension with no host permissions
and no data collection — which is this one — is on the fastest path.

## If it gets rejected

The two most common causes do not apply here (remote code, and permissions broader
than the stated purpose). If it happens anyway, the rejection email names the specific
policy. Fix it, bump `version` in `manifest.json`, re-run `npm run package`, and
upload again — a rejected version number cannot be reused.
