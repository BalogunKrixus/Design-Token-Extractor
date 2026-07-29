# Design Token Extractor

A Chrome extension that reads the design system a page actually shipped — colour,
type scale, spacing, corner radius and shadows — and exports it as CSS variables,
W3C design tokens, or Figma styles.

Everything is measured from computed styles in the browser. There are no network
calls anywhere in the source, and the build fails if one appears.

```
npm install
npm test          # lint + 100 behaviour checks + 21 end-to-end checks
npm run package   # validate and build dist/…zip
npm run shots     # regenerate test/shots/
```

Load it with **chrome://extensions → Developer mode → Load unpacked**, then click
the toolbar icon or press **Alt+Shift+D** on any page.

---

## How it is put together

```
manifest.json              MV3. activeTab + scripting + storage. No host permissions.
src/background/            Service worker: injection handshake and the badge.
src/core/util.js           DOM walk, formatting, CSS value list splitting.
src/core/color.js          Parsing, Lab, ΔE, chroma, palette ordering.
src/extract/colors.js      Colour, kept separate by the job each value does.
src/extract/type.js        Families, sizes, weights, leading, scale detection.
src/extract/spacing.js     Padding, margin, gap; base grid inference.
src/extract/shape.js       Corner radius and box-shadow.
src/export/formats.js      CSS, W3C JSON, Figma. Pure functions.
src/ui/styles.js           The design system, as an adopted stylesheet.
src/ui/panel.js            The panel.
src/content/main.js        Shadow host, scan lifecycle, export plumbing.
```

**One DOM pass, five collectors.** Reading computed styles is the expensive part,
so it happens once per element and every extractor is handed the same style
object. The analysis afterwards is cheap and genuinely separable, which is what
lets each section appear on its own rather than all at once.

**Nothing runs until you ask.** No host permissions and no static content scripts,
so there is no code of ours on any page until the toolbar button is clicked. It is
also the narrowest possible store review.

**Built for the Firefox port.** Every extension API goes through
`globalThis.browser ?? globalThis.chrome`, and `npm run package` fails on a bare
`chrome.` call. Firefox's `chrome.*` is callback-based, so awaiting it there
resolves to `undefined` without throwing — the kind of bug that costs a day.
`DTE_API=firefox npm run test:unit` runs the whole suite against Firefox's API
shape inside Chromium.

## The interface

One governing idea: **the only colour in this interface comes from the page being
scanned.** A tool that shows you colours cannot also compete with them, so the
chrome is graphite and paper and the single warm accent is reserved for the mark,
focus rings and the export confirmation — three places where it carries meaning
and never sits beside a swatch.

Every value is rendered as the thing it is. Colours are swatches at a size you can
judge. Each type step is set in its own family, size, weight and tracking, with
its name as the specimen. Spacing bars are drawn at true relative scale, so the
rhythm is visible without reading a single number. Radii show a real corner.
Shadows are painted on the scanned page's own background colour, because a shadow
tuned for a white page is invisible on a dark panel and showing it there would
misrepresent it.

The panel's own palette is contrast-tested in both themes as part of the suite —
it caught two of its own tokens failing 4.5:1 during the build.

## Judgment calls

The PRD left three questions open. Here is what I did and why, so you can overrule
any of them.

### 1. How aggressively to group near-duplicate colours

**Nothing is ever merged.** Every distinct value is listed. Colours within ΔE 2.3
of each other — the practical just-noticeable difference — are reported as a
near-identical group, with a one-click *Keep one from each* that deselects the
others.

Silent merging would destroy the most valuable thing on the screen: "four greys
where you meant one" is a finding, and a tool that quietly tidies it away has
hidden the bug it was best placed to find. Making it an observation with a
one-click fix keeps the finding and still costs one click to act on.

ΔE is CIE76 rather than CIEDE2000. The only threshold that matters is "can a
person tell these apart", and the extra complexity buys nothing at that question.

### 2. One Figma export or several

**One file.** Figma has exactly one shape for a colour style, a text style and an
effect style; `/` in a style name is already how Figma groups; and offering a
choice would ask the user to make a decision that has one right answer. The PRD
asks for minimal decisions before a usable result, and this is where that applies.

The file also carries spacing and corner radius, which are not Figma styles
concepts, because a designer rebuilding the system needs them beside the styles
rather than in a second file.

### 3. How much manual override of the detected type scale

**Per-step include/exclude, and no forced mathematical scale.** Sizes are reported
exactly as found, largest first. The ratio between steps is *reported* with a
consistency figure, and when the steps do not hold to one ratio it says so:

> These sizes do not hold to a single ratio (about 1.19×, 62% consistent), so
> treat the scale as observed rather than intended.

I did not build a scale editor. Snapping real sizes onto an idealised scale would
mean exporting numbers the page does not use, which defeats the purpose of reading
the page. The honest thing is to show what is there, say how regular it is, and
let the user drop the steps they do not want.

### Four more worth flagging

**Spacing has three states, not two.** On an 8px grid, 4px and 12px are half-steps
that every designer counts as part of the system. Calling them one-off outliers
alongside a stray 13px would be plainly wrong, so on-grid, half-step and off-grid
are drawn and named differently.

**Centring margins are excluded.** Chrome resolves `margin: 0 auto` to used pixels,
so a centred 880px wrapper in a 1440px window reports a 280px margin — a number
that is a function of the viewport, appears nowhere in the stylesheet, and lands in
the scale as the largest value on the page, flattening every real one against it.
Centring has an exact geometric signature and is detected and skipped.

**Spacing is named by pixel value, not grid step.** `--space-1: 8px` reads
beautifully until a page uses both 4px and 32px on an 8px grid: the half-step has
no step number, falls back to its value, and collides with the fourth step.
Duplicate custom properties do not error — they silently win. `--space-16` cannot
collide and needs no lookup table.

**No automatic rescan.** A scan is a deliberate act. Re-running it when the page
mutates would discard a selection the user had curated, so reopening shows the last
result and *Scan again* is one click away.

## Known limits

- **Closed shadow roots are invisible.** Open ones are traversed; closed ones
  cannot be read by anything, by design.
- **Cross-origin iframes are not scanned.** Each frame would need its own
  injection, and `activeTab` does not extend to them.
- **One page at a time**, per the PRD. Values are what that page rendered at that
  viewport width — a responsive site will report different spacing at a different
  size.
- **`currentColor` shadows** are recorded by name rather than resolved, since the
  colour belongs to the element and the palette has already captured it.
- **Font availability is measured, not asked.** `document.fonts.check()` returns
  true for a family the browser does not have, because the text still renders via
  fallback — which is exactly the case being tested for. Two fallback measurements
  are compared instead.

## Tests

`test/harness.mjs` runs the real runtime against `fixture-system.html`, a page
whose design system is known exactly — a 1.25 type scale, an 8px grid with one
deliberate 13px outlier, two greys a JND apart, a webfont that will not load — so
extraction is asserted rather than eyeballed. `fixture-bare.html` covers the
almost-nothing-to-extract state.

`test/extension.mjs` loads the packaged extension into a real browser and drives
it through the service worker: injection order, the ping handshake, the badge, a
genuine file download, and the storage round-trip.

`tools/check-syntax.mjs` runs first and parses every file, including a separate
check on the stylesheet's template literal — a stray backtick there ends the
string early, and the extension then loads and renders completely unstyled while a
DOM-level suite goes on passing.
