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
```
Open any website and get its design system as a set of tokens you can actually use.
Colour, type scale, spacing, corner radius and shadows, read straight from the page
as it renders, with exports for the tools you already work in.

It replaces the thing designers currently do by hand: opening dev tools, clicking
elements one at a time, eyeballing colours, and guessing at spacing.

WHAT IT READS

• Colour — every value the page paints, kept separate by the job it does. Text,
  background, border, icon and shadow colours are distinguished, with a count of
  where each one is used
• Typography — every family, size, weight, line height and letter spacing, arranged
  as a type scale rather than a list, with the ratio between steps reported
• Spacing — padding, margin and gap values, with the underlying grid inferred and
  the values that sit off it flagged
• Corner radius — every distinct radius, shown as a real corner
• Shadows — every distinct shadow, with offset, blur, spread and colour beside a
  live preview

EVERYTHING IS SHOWN, NOT LISTED

Colours are swatches at a size you can judge, not hex codes in a table. Each type
step is set in its own font, size and weight, so the hierarchy is visible. Spacing
bars are drawn at true relative scale, so you can see the rhythm without reading a
number. Shadows are previewed on the scanned page's own background colour, because
a shadow tuned for a white page is invisible on a dark one.

THREE EXPORTS

• CSS variables — custom properties ready to drop into a stylesheet and use with
  var(). Nothing to install
• JSON design tokens — the W3C Design Tokens format, so a tool like Style Dictionary
  can generate CSS, iOS, Android and Tailwind from one file
• Figma styles — colour, text and effect styles in Figma's own shape, for import
  through the Tokens Studio plugin

Deselect anything that is not part of the intentional system before exporting. The
panel explains what each format is for, so you do not have to guess which one you
want.

IT TELLS YOU WHEN IT IS UNSURE

Colours within a just-noticeable difference of each other are reported as a
near-identical group — the four greys that were meant to be one grey — rather than
silently merged. The spacing grid is reported with the share of values that actually
fit it. When a type scale does not hold to a single ratio, it says so instead of
inventing one. A webfont that has failed to load is flagged, because the sizes you
are looking at are then the fallback.

BUILT TO BE PLEASANT TO USE

Light and dark, following your system. Full keyboard navigation with arrow keys
across the colour grid. Respects prefers-reduced-motion. The panel's own palette is
contrast-tested in both themes as part of the build.

PRIVACY

Nothing is uploaded, ever. There are no analytics, no accounts, and no network
requests of any kind — the build fails if one appears in the source. The extension
holds no permission to read any site: it is injected only into the tab you invoke it
on, only when you click the icon, and it cannot see a page you have not opened it on.
Every value is measured in your browser and every export is written there.

Values reflect the page at the width you scanned it, so a responsive site will report
different spacing at a different window size. One page at a time.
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
