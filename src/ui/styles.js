/**
 * The design system for the panel itself.
 *
 * One governing idea: the only colour in this interface comes from the page
 * being scanned. A tool that shows you colours cannot also compete with them,
 * so the chrome is graphite and paper, and the single warm accent is reserved
 * for the mark, focus and the export confirmation — three places where it
 * carries meaning and never sits beside a swatch.
 *
 * Served as a string so it can be adopted into the shadow root with
 * CSSStyleSheet.replaceSync, which the page's own stylesheets can never reach.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.styles) return;

  DTE.styles = `
/* "all: initial" resets everything the host page might have set on our tag.
   Every value below is then declared explicitly, so the panel renders the same
   on a CSS-reset-free page as on a heavily opinionated one. */
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  pointer-events: none;
  display: block;
  color-scheme: light dark;

  --dte-font: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Inter,
              Roboto, "Helvetica Neue", Arial, sans-serif;
  --dte-mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas,
              "Liberation Mono", monospace;

  /* Type scale — a minor third, tightened at the top where tracking matters. */
  --dte-t-micro: 10px;
  --dte-t-meta: 11px;
  --dte-t-small: 12px;
  --dte-t-body: 13px;
  --dte-t-title: 15px;
  --dte-t-head: 19px;
  --dte-t-display: 28px;

  /* Spacing — a 4px grid, which is what the tool goes looking for elsewhere. */
  --dte-1: 4px;
  --dte-2: 8px;
  --dte-3: 12px;
  --dte-4: 16px;
  --dte-5: 20px;
  --dte-6: 24px;
  --dte-8: 32px;
  --dte-10: 40px;

  --dte-r-sm: 6px;
  --dte-r-md: 10px;
  --dte-r-lg: 14px;
  --dte-r-xl: 20px;
  --dte-r-pill: 999px;

  --dte-ease: cubic-bezier(0.32, 0.72, 0, 1);
  --dte-ease-soft: cubic-bezier(0.4, 0, 0.2, 1);
  --dte-fast: 140ms;
  --dte-base: 240ms;
  --dte-slow: 420ms;

  /* Light — warm paper rather than pure white, so swatches sit on something
     rather than dissolving into the background. */
  --dte-paper: #FCFCFD;
  --dte-raised: #FFFFFF;
  --dte-sunken: #F4F5F7;
  --dte-ink: #14161A;
  --dte-ink-2: #5A6070;
  --dte-ink-3: #686E7C;
  --dte-line: #E6E8EC;
  --dte-line-2: #D3D7DE;
  --dte-accent: #8A5A12;
  --dte-accent-soft: #FBF3E6;
  --dte-focus: #8A5A12;
  --dte-selected: #14161A;
  --dte-selected-ink: #FFFFFF;
  --dte-shadow-panel:
    0 0 0 0.5px rgba(20, 22, 26, 0.06),
    0 12px 28px -8px rgba(20, 22, 26, 0.16),
    0 40px 80px -24px rgba(20, 22, 26, 0.18);
  --dte-checker: rgba(20, 22, 26, 0.07);
}

@media (prefers-color-scheme: dark) {
  :host {
    --dte-paper: #131519;
    --dte-raised: #1A1D23;
    --dte-sunken: #0E1013;
    --dte-ink: #F0F1F3;
    --dte-ink-2: #A0A6B4;
    --dte-ink-3: #8A91A0;
    --dte-line: #262A31;
    --dte-line-2: #363B44;
    --dte-accent: #E9B168;
    --dte-accent-soft: #2A2113;
    --dte-focus: #E9B168;
    --dte-selected: #F0F1F3;
    --dte-selected-ink: #14161A;
    --dte-shadow-panel:
      0 0 0 0.5px rgba(255, 255, 255, 0.06),
      0 12px 32px -8px rgba(0, 0, 0, 0.6),
      0 48px 96px -32px rgba(0, 0, 0, 0.7);
    --dte-checker: rgba(255, 255, 255, 0.09);
  }
}

/* An explicit choice always wins over the system one, in both directions. */
:host([data-theme="light"]) {
  --dte-paper: #FCFCFD; --dte-raised: #FFFFFF; --dte-sunken: #F4F5F7;
  --dte-ink: #14161A; --dte-ink-2: #5A6070; --dte-ink-3: #686E7C;
  --dte-line: #E6E8EC; --dte-line-2: #D3D7DE;
  --dte-accent: #8A5A12; --dte-accent-soft: #FBF3E6; --dte-focus: #8A5A12;
  --dte-selected: #14161A; --dte-selected-ink: #FFFFFF;
  --dte-shadow-panel:
    0 0 0 0.5px rgba(20, 22, 26, 0.06),
    0 12px 28px -8px rgba(20, 22, 26, 0.16),
    0 40px 80px -24px rgba(20, 22, 26, 0.18);
  --dte-checker: rgba(20, 22, 26, 0.07);
}
:host([data-theme="dark"]) {
  --dte-paper: #131519; --dte-raised: #1A1D23; --dte-sunken: #0E1013;
  --dte-ink: #F0F1F3; --dte-ink-2: #A0A6B4; --dte-ink-3: #8A91A0;
  --dte-line: #262A31; --dte-line-2: #363B44;
  --dte-accent: #E9B168; --dte-accent-soft: #2A2113; --dte-focus: #E9B168;
  --dte-selected: #F0F1F3; --dte-selected-ink: #14161A;
  --dte-shadow-panel:
    0 0 0 0.5px rgba(255, 255, 255, 0.06),
    0 12px 32px -8px rgba(0, 0, 0, 0.6),
    0 48px 96px -32px rgba(0, 0, 0, 0.7);
  --dte-checker: rgba(255, 255, 255, 0.09);
}

*, *::before, *::after { box-sizing: border-box; }

/* ============================================================ the panel */

.dte-panel {
  pointer-events: auto;
  position: absolute;
  top: var(--dte-4);
  right: var(--dte-4);
  width: 400px;
  max-width: calc(100vw - var(--dte-8));
  /* Height follows the content up to the window. A page with three colours in
     it should not get a full-height panel with 900px of nothing under the last
     swatch — and the empty state least of all. */
  max-height: calc(100vh - var(--dte-8));

  display: flex;
  flex-direction: column;
  overflow: hidden;

  background: var(--dte-paper);
  color: var(--dte-ink);
  border-radius: var(--dte-r-xl);
  box-shadow: var(--dte-shadow-panel);

  font-family: var(--dte-font);
  font-size: var(--dte-t-body);
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  text-align: left;

  /* Floating rather than edge-to-edge: a docked panel reads as browser
     furniture, and this one should read as a tool laid on top of the page. */
  transform-origin: 100% 50%;
  transition:
    transform var(--dte-slow) var(--dte-ease),
    opacity var(--dte-base) var(--dte-ease-soft);
}
.dte-panel[data-state="closed"] {
  transform: translateX(calc(100% + var(--dte-6))) scale(0.98);
  opacity: 0;
  pointer-events: none;
}
:host([data-side="left"]) .dte-panel { right: auto; left: var(--dte-4); transform-origin: 0 50%; }
:host([data-side="left"]) .dte-panel[data-state="closed"] {
  transform: translateX(calc(-100% - var(--dte-6))) scale(0.98);
}

.dte-panel:focus { outline: none; }

/* ---------------------------------------------------------------- header */

.dte-head {
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--dte-3);
  padding: var(--dte-4) var(--dte-3) var(--dte-4) var(--dte-5);
  border-bottom: 1px solid var(--dte-line);
}
.dte-brand { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
.dte-mark { flex: none; display: grid; place-items: center; color: var(--dte-accent); }
.dte-titles { min-width: 0; display: grid; gap: 1px; }
.dte-title {
  font-size: var(--dte-t-small);
  font-weight: 600;
  letter-spacing: -0.005em;
  color: var(--dte-ink);
}
.dte-site {
  font-size: var(--dte-t-meta);
  color: var(--dte-ink-3);
  font-family: var(--dte-mono);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.dte-head-actions { display: flex; align-items: center; gap: 2px; flex: none; }

/* --------------------------------------------------------------- controls */

.dte-icon-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--dte-ink-2);
  width: 30px; height: 30px;
  border-radius: var(--dte-r-sm);
  display: grid; place-items: center;
  cursor: pointer;
  transition: background var(--dte-fast) var(--dte-ease-soft),
              color var(--dte-fast) var(--dte-ease-soft);
}
.dte-icon-btn:hover { background: var(--dte-sunken); color: var(--dte-ink); }

.dte-btn {
  appearance: none;
  font: inherit;
  font-size: var(--dte-t-small);
  font-weight: 550;
  color: var(--dte-ink);
  background: var(--dte-raised);
  border: 1px solid var(--dte-line-2);
  border-radius: var(--dte-r-md);
  padding: 8px 14px;
  cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  transition: background var(--dte-fast) var(--dte-ease-soft),
              border-color var(--dte-fast) var(--dte-ease-soft),
              transform var(--dte-fast) var(--dte-ease);
}
.dte-btn:hover { background: var(--dte-sunken); border-color: var(--dte-ink-3); }
.dte-btn:active { transform: scale(0.985); }

.dte-btn--primary {
  background: var(--dte-selected);
  color: var(--dte-selected-ink);
  border-color: var(--dte-selected);
  font-weight: 600;
}
.dte-btn--primary:hover { background: var(--dte-ink); border-color: var(--dte-ink); opacity: 0.92; }
.dte-btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none; }

.dte-link {
  appearance: none; border: 0; background: none; padding: 0;
  font: inherit; font-size: var(--dte-t-meta); font-weight: 550;
  color: var(--dte-ink-2);
  cursor: pointer;
  border-radius: 3px;
  transition: color var(--dte-fast) var(--dte-ease-soft);
}
.dte-link:hover { color: var(--dte-ink); }

/* One focus treatment everywhere. Two rings so it stays visible on a swatch of
   any colour, which a single-colour ring cannot manage. */
:where(button, [tabindex], summary, a):focus-visible {
  outline: 2px solid var(--dte-focus);
  outline-offset: 2px;
  box-shadow: 0 0 0 4px var(--dte-paper);
}

/* ------------------------------------------------------------------ body */

.dte-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--dte-line-2) transparent;
}
.dte-body::-webkit-scrollbar { width: 10px; }
.dte-body::-webkit-scrollbar-thumb {
  background: var(--dte-line-2);
  border-radius: var(--dte-r-pill);
  border: 3px solid var(--dte-paper);
}
.dte-body::-webkit-scrollbar-track { background: transparent; }

/* --------------------------------------------------------------- section */

.dte-section {
  padding: var(--dte-5) var(--dte-5) var(--dte-6);
  border-bottom: 1px solid var(--dte-line);
}
.dte-section:last-child { border-bottom: 0; }

/* Sections arrive one at a time as their analysis lands. */
.dte-section[data-enter="true"] { animation: dte-rise var(--dte-slow) var(--dte-ease) both; }
@keyframes dte-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}

.dte-sec-head {
  display: flex; align-items: baseline; gap: var(--dte-2);
  margin-bottom: var(--dte-4);
}
.dte-sec-label {
  font-size: var(--dte-t-micro);
  font-weight: 650;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--dte-ink-3);
  margin: 0;
}
.dte-sec-count {
  font-size: var(--dte-t-micro);
  font-family: var(--dte-mono);
  color: var(--dte-ink-3);
  font-variant-numeric: tabular-nums;
}
.dte-sec-actions { margin-left: auto; display: flex; gap: var(--dte-3); }

.dte-note {
  font-size: var(--dte-t-meta);
  color: var(--dte-ink-2);
  line-height: 1.55;
  margin: 0 0 var(--dte-3);
}
.dte-note b { color: var(--dte-ink); font-weight: 600; }

/* A finding about the system rather than a value in it. */
.dte-insight {
  display: flex; gap: 9px; align-items: flex-start;
  margin-top: var(--dte-4);
  padding: 10px 12px;
  border-radius: var(--dte-r-md);
  background: var(--dte-sunken);
  font-size: var(--dte-t-meta);
  color: var(--dte-ink-2);
  line-height: 1.5;
}
.dte-insight svg { flex: none; margin-top: 1px; color: var(--dte-ink-3); }
.dte-insight b { color: var(--dte-ink); font-weight: 600; }

/* ================================================================ colour */

/* Six across, not four. A palette has to be readable as a palette in one
   glance; at four columns a dozen colours became a wall and the section below
   it fell off the screen. */
.dte-swatches {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 6px;
}
.dte-swatch {
  appearance: none; padding: 0;
  /* Explicitly transparent. Without this the UA's ButtonFace shows through
     every translucent chip — a light grey block behind a 6% shadow colour,
     which is both ugly in dark mode and a misrepresentation of the value in
     both, since the checkerboard is what the alpha is supposed to read against. */
  background: transparent;
  position: relative;
  aspect-ratio: 1;
  cursor: pointer;
  overflow: hidden;

  /* A real border, not an inner hairline. A white chip on near-white paper has
     to read as a bounded object with an edge you can point at; an 0.28-alpha
     inner ring left it looking like a hole in the panel. */
  border: 1px solid var(--dte-line-2);
  border-radius: var(--dte-r-md);
  transition: transform var(--dte-base) var(--dte-ease),
              border-color var(--dte-fast) var(--dte-ease-soft);
}
.dte-swatch:hover { border-color: var(--dte-ink-3); }
/* Translucent colours are shown over a checkerboard, the one convention every
   designer already reads correctly. */
.dte-swatch::before {
  content: "";
  position: absolute; inset: 0;
  background-image:
    linear-gradient(45deg, var(--dte-checker) 25%, transparent 25%),
    linear-gradient(-45deg, var(--dte-checker) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, var(--dte-checker) 75%),
    linear-gradient(-45deg, transparent 75%, var(--dte-checker) 75%);
  background-size: 10px 10px;
  background-position: 0 0, 0 5px, 5px -5px, -5px 0;
}
.dte-swatch-fill { position: absolute; inset: 0; }
.dte-swatch:hover { transform: translateY(-2px); }

/* The always-visible inspector under the grid carries the hex, so the chips
   stay clean. A 52px swatch cannot hold six legible characters anyway. */
.dte-swatch-hex { display: none; }

/* Alpha, printed on the chips that would otherwise be almost pure
   checkerboard. */
.dte-swatch-alpha {
  position: absolute; left: 0; right: 0; bottom: 0;
  padding: 2px 0 3px;
  font-family: var(--dte-mono);
  font-size: 9px; font-weight: 650;
  text-align: center;
  color: var(--dte-ink-2);
  background: var(--dte-paper);
}

/* Selection is confirmed, not merely implied.
   A tick in the corner of every included swatch, drawn in whichever of black or
   white is legible on that colour, so the state is readable at a glance instead
   of having to be inferred from what is *missing*. */
.dte-swatch-tick {
  position: absolute; top: 4px; right: 4px;
  width: 16px; height: 16px;
  border-radius: 50%;
  display: grid; place-items: center;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
  transform: scale(0.4);
  opacity: 0;
  transition: opacity var(--dte-fast) var(--dte-ease-soft),
              transform var(--dte-base) var(--dte-ease);
}
.dte-swatch[aria-pressed="true"] .dte-swatch-tick { opacity: 1; transform: none; }

/* Excluded: the colour drains away and the border goes dashed, so a skipped
   swatch is unmistakable next to a kept one. */
.dte-swatch[aria-pressed="false"] {
  border-style: dashed;
  border-color: var(--dte-ink-3);
}
.dte-swatch[aria-pressed="false"] .dte-swatch-fill { opacity: 0.16; }
.dte-swatch[aria-pressed="false"]:hover .dte-swatch-fill { opacity: 0.45; }

/* Colour detail, revealed under the grid on click. */
.dte-detail {
  margin-top: var(--dte-3);
  padding: var(--dte-3);
  border-radius: var(--dte-r-md);
  background: var(--dte-sunken);
  display: grid;
  gap: 8px;
  animation: dte-rise var(--dte-base) var(--dte-ease) both;
}
.dte-detail-top { display: flex; align-items: center; gap: 10px; }
.dte-detail-chip {
  width: 34px; height: 34px; border-radius: var(--dte-r-sm); flex: none;
  box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.28);
}
.dte-detail-values { display: grid; gap: 1px; min-width: 0; }
.dte-mono-lg {
  font-family: var(--dte-mono);
  font-size: var(--dte-t-body);
  font-weight: 600;
  letter-spacing: 0.01em;
}
.dte-detail-sub { font-size: var(--dte-t-meta); color: var(--dte-ink-3); }
.dte-tags { display: flex; flex-wrap: wrap; gap: 4px; }
.dte-tag {
  font-size: var(--dte-t-micro);
  font-weight: 550;
  padding: 3px 7px;
  border-radius: var(--dte-r-pill);
  background: var(--dte-raised);
  border: 1px solid var(--dte-line);
  color: var(--dte-ink-2);
  white-space: nowrap;
}

/* ============================================================ typography */

.dte-type-rows { display: grid; gap: 2px; }
.dte-type-row {
  appearance: none; border: 0; background: none;
  position: relative;
  width: 100%; text-align: left;
  padding: 10px 30px 10px var(--dte-2);
  border-radius: var(--dte-r-md);
  cursor: pointer;
  display: grid; gap: 3px;
  transition: background var(--dte-fast) var(--dte-ease-soft), opacity var(--dte-fast) linear;
}
.dte-type-row:hover { background: var(--dte-sunken); }
.dte-row-tick {
  position: absolute; top: 50%; right: 6px;
  transform: translateY(-50%) scale(0.4);
  width: 17px; height: 17px;
  border-radius: 50%;
  display: grid; place-items: center;
  background: var(--dte-selected);
  color: var(--dte-selected-ink);
  opacity: 0;
  transition: opacity var(--dte-fast) var(--dte-ease-soft),
              transform var(--dte-base) var(--dte-ease);
}
[aria-pressed="true"] > .dte-row-tick { opacity: 1; transform: translateY(-50%); }

/* On a tile the tick sits in the corner rather than on the edge. */
.dte-tile > .dte-row-tick { top: 6px; right: 6px; transform: scale(0.4); }
.dte-tile[aria-pressed="true"] > .dte-row-tick { transform: none; }
.dte-type-row[aria-pressed="false"] { opacity: 0.32; }
.dte-type-row[aria-pressed="false"]:hover { opacity: 0.62; }

/* The specimen is the label: the step's own name, set in the step's own
   style. A table of numbers cannot show you a type scale — this can. */
.dte-specimen {
  color: var(--dte-ink);
  display: block;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  /* Sizes are capped for the panel; the true value is always printed beside. */
  max-width: 100%;
}
.dte-type-meta {
  display: flex; align-items: center; gap: 7px;
  font-family: var(--dte-mono);
  font-size: var(--dte-t-micro);
  color: var(--dte-ink-3);
  font-variant-numeric: tabular-nums;
}
.dte-type-meta .dte-dot {
  width: 3px; height: 3px; border-radius: 50%;
  background: currentColor; flex: none; opacity: 0.7;
}
.dte-scaled { color: var(--dte-accent); }

.dte-family {
  display: flex; align-items: center; gap: var(--dte-2);
  padding: 9px 0;
  border-bottom: 1px solid var(--dte-line);
}
.dte-family:last-child { border-bottom: 0; }
.dte-family-name { font-weight: 550; font-size: var(--dte-t-small); }
.dte-family-meta { font-size: var(--dte-t-micro); color: var(--dte-ink-3); margin-left: auto; font-family: var(--dte-mono); }
.dte-warn {
  font-size: var(--dte-t-micro);
  font-weight: 600;
  color: var(--dte-accent);
  background: var(--dte-accent-soft);
  padding: 2px 7px;
  border-radius: var(--dte-r-pill);
  white-space: nowrap;
}

/* =============================================================== spacing */

.dte-space-rows { display: grid; gap: 1px; }
.dte-space-row {
  appearance: none; border: 0; background: none;
  position: relative;
  width: 100%; text-align: left;
  display: grid;
  grid-template-columns: 46px 1fr;
  align-items: center;
  gap: var(--dte-3);
  padding: 5px 30px 5px var(--dte-2);
  border-radius: var(--dte-r-sm);
  cursor: pointer;
  transition: background var(--dte-fast) var(--dte-ease-soft), opacity var(--dte-fast) linear;
}
.dte-space-row:hover { background: var(--dte-sunken); }
.dte-space-row[aria-pressed="false"] { opacity: 0.32; }
.dte-space-row[aria-pressed="false"]:hover { opacity: 0.62; }
.dte-space-value {
  font-family: var(--dte-mono);
  font-size: var(--dte-t-meta);
  font-variant-numeric: tabular-nums;
  color: var(--dte-ink-2);
  text-align: right;
}
.dte-space-track { position: relative; height: 14px; display: flex; align-items: center; }
/* The bar is the value, at true scale. Reading the rhythm off these is
   immediate in a way that reading the numbers never is. */
.dte-space-bar {
  height: 8px;
  border-radius: 2px;
  background: var(--dte-ink);
  opacity: 0.82;
  min-width: 1px;
  transform-origin: 0 50%;
  animation: dte-grow var(--dte-slow) var(--dte-ease) both;
}
@keyframes dte-grow { from { transform: scaleX(0); } to { transform: none; } }
/* Solid on the grid, lighter for a half-step, outlined when off it entirely.
   Weight rather than pattern: a dashed 4px bar was indistinguishable from a
   dotted one at the sizes these actually render. */
.dte-space-row[data-grid="half"] .dte-space-bar { opacity: 0.42; }
.dte-space-row[data-grid="off"] .dte-space-bar {
  background: transparent;
  box-shadow: inset 0 0 0 1.5px var(--dte-ink-3);
  opacity: 1;
}
.dte-space-clip {
  position: absolute; right: 0; top: 0; bottom: 0;
  width: 18px;
  background: linear-gradient(90deg, transparent, var(--dte-paper));
  pointer-events: none;
}

/* ======================================================== radius, shadow */

.dte-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--dte-2); }
.dte-tile {
  appearance: none;
  position: relative;
  background: var(--dte-raised);
  border: 1px solid var(--dte-line);
  border-radius: var(--dte-r-md);
  padding: var(--dte-3) var(--dte-2) 10px;
  cursor: pointer;
  display: grid; justify-items: center; gap: 9px;
  transition: border-color var(--dte-fast) var(--dte-ease-soft),
              transform var(--dte-base) var(--dte-ease),
              opacity var(--dte-fast) linear;
}
.dte-tile:hover { border-color: var(--dte-line-2); transform: translateY(-2px); }
.dte-tile[aria-pressed="false"] { opacity: 0.32; border-style: dashed; }
.dte-tile[aria-pressed="false"]:hover { opacity: 0.62; }

/* The radius preview shows one corner large enough to judge, rather than a
   whole rounded box shrunk to nothing. */
.dte-radius-demo {
  width: 46px; height: 34px;
  border: 2px solid var(--dte-ink);
  border-right: 0; border-bottom: 0;
  opacity: 0.85;
}
.dte-tile-label {
  font-family: var(--dte-mono);
  font-size: var(--dte-t-micro);
  color: var(--dte-ink-2);
  font-variant-numeric: tabular-nums;
}

/* Shadows get rows, not tiles: the preview says how it feels, the numbers say
   how to rebuild it, and both belong on screen at once. */
.dte-shadow-rows { display: grid; gap: 6px; }
.dte-shadow-row {
  appearance: none;
  position: relative;
  display: grid;
  grid-template-columns: 78px 1fr;
  align-items: center;
  gap: var(--dte-3);
  width: 100%; text-align: left;
  padding: 10px 30px 10px 10px;
  background: var(--dte-raised);
  border: 1px solid var(--dte-line);
  border-radius: var(--dte-r-md);
  cursor: pointer;
  transition: border-color var(--dte-fast) var(--dte-ease-soft),
              opacity var(--dte-fast) linear;
}
.dte-shadow-row:hover { border-color: var(--dte-line-2); }
.dte-shadow-row[aria-pressed="false"] { opacity: 0.32; border-style: dashed; }
.dte-shadow-row[aria-pressed="false"]:hover { opacity: 0.62; }

.dte-shadow-body { display: grid; gap: 5px; min-width: 0; }
.dte-shadow-name { display: flex; align-items: center; gap: 6px; }
.dte-shadow-name b {
  font-size: var(--dte-t-small); font-weight: 650;
  font-family: var(--dte-mono);
}
.dte-shadow-specs { display: grid; gap: 3px; }
.dte-shadow-line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }

/* Key and value together, so "y 8" cannot be misread as two numbers. */
.dte-spec { display: inline-flex; align-items: baseline; gap: 3px; white-space: nowrap; }
.dte-spec-key {
  font-size: 9px; font-weight: 650;
  letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--dte-ink-3);
}
.dte-spec-val {
  font-family: var(--dte-mono);
  font-size: var(--dte-t-micro);
  font-variant-numeric: tabular-nums;
  color: var(--dte-ink-2);
}
.dte-spec--colour { gap: 5px; align-items: center; }
.dte-spec-chip {
  width: 11px; height: 11px; border-radius: 3px;
  border: 1px solid var(--dte-line-2);
  flex: none;
}

.dte-shadow-stage {
  width: 78px;
  height: 56px;
  border-radius: var(--dte-r-sm);
  display: grid; place-items: center;
  overflow: hidden;
}
.dte-shadow-demo { width: 46px; height: 30px; border-radius: 6px; }

/* ================================================================ empty */

.dte-empty {
  padding: var(--dte-10) var(--dte-5);
  text-align: center;
  display: grid; gap: 6px; justify-items: center;
}
.dte-empty svg { color: var(--dte-ink-3); opacity: 0.7; margin-bottom: 2px; }
.dte-empty-title { font-size: var(--dte-t-small); font-weight: 600; }
.dte-empty-body { font-size: var(--dte-t-meta); color: var(--dte-ink-3); max-width: 30ch; line-height: 1.5; }

.dte-sec-empty {
  font-size: var(--dte-t-meta);
  color: var(--dte-ink-3);
  padding: 2px 0 0;
}

/* ============================================================= scanning */

.dte-scan { padding: var(--dte-6) var(--dte-5); display: grid; gap: var(--dte-5); }
.dte-scan-head { display: grid; gap: 5px; }
.dte-scan-title { font-size: var(--dte-t-head); font-weight: 600; letter-spacing: -0.02em; }
.dte-scan-sub {
  font-size: var(--dte-t-meta);
  color: var(--dte-ink-3);
  font-family: var(--dte-mono);
  font-variant-numeric: tabular-nums;
}

.dte-steps { display: grid; gap: 2px; }
.dte-step {
  display: grid;
  grid-template-columns: 18px 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 7px 0;
  font-size: var(--dte-t-small);
  color: var(--dte-ink-3);
  transition: color var(--dte-base) var(--dte-ease-soft);
}
.dte-step[data-state="active"] { color: var(--dte-ink); }
.dte-step[data-state="done"] { color: var(--dte-ink-2); }
.dte-step-icon { display: grid; place-items: center; width: 18px; height: 18px; }
.dte-step-count {
  font-family: var(--dte-mono);
  font-size: var(--dte-t-micro);
  font-variant-numeric: tabular-nums;
  opacity: 0;
  transition: opacity var(--dte-base) var(--dte-ease-soft);
}
.dte-step[data-state="done"] .dte-step-count { opacity: 1; }

/* A ring that fills rather than a spinner that loops: it has a start, a
   middle and an end, which is the whole point of showing progress. */
.dte-ring { transform: rotate(-90deg); }
.dte-ring circle { fill: none; stroke-width: 2; }
.dte-ring .dte-ring-track { stroke: var(--dte-line); }
.dte-ring .dte-ring-fill {
  stroke: var(--dte-accent);
  stroke-linecap: round;
  transition: stroke-dashoffset var(--dte-base) var(--dte-ease);
}

.dte-pending {
  width: 7px; height: 7px; border-radius: 50%;
  background: var(--dte-line-2);
}
.dte-spin { animation: dte-spin 900ms linear infinite; transform-origin: 50% 50%; }
@keyframes dte-spin { to { transform: rotate(360deg); } }

/* Skeletons carry the shape of what is coming, so the layout does not jump
   when it arrives. */
.dte-skeleton {
  border-radius: var(--dte-r-md);
  background: linear-gradient(90deg,
    var(--dte-sunken) 0%, var(--dte-line) 40%, var(--dte-sunken) 80%);
  background-size: 300% 100%;
  animation: dte-shimmer 1.6s var(--dte-ease-soft) infinite;
}
@keyframes dte-shimmer {
  from { background-position: 120% 0; }
  to { background-position: -60% 0; }
}

/* ================================================================ footer */

.dte-foot {
  flex: none;
  display: flex; align-items: center; gap: var(--dte-3);
  padding: var(--dte-3) var(--dte-4) var(--dte-3) var(--dte-5);
  border-top: 1px solid var(--dte-line);
  background: var(--dte-raised);
}
.dte-foot-count {
  font-size: var(--dte-t-meta);
  color: var(--dte-ink-3);
  font-variant-numeric: tabular-nums;
  min-width: 0;
}
.dte-foot-count b { color: var(--dte-ink); font-weight: 600; }
.dte-foot-actions { margin-left: auto; display: flex; align-items: center; gap: var(--dte-2); }

/* ================================================================ export */

/* The sheet rises over the body rather than replacing it, so the tokens stay
   visible behind the choice being made about them. */
.dte-sheet-scrim {
  position: absolute; inset: 0;
  background: rgba(10, 11, 13, 0.28);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--dte-base) var(--dte-ease-soft);
  z-index: 1;
}
.dte-panel[data-sheet="true"] .dte-sheet-scrim { opacity: 1; pointer-events: auto; }

.dte-sheet {
  position: absolute;
  left: 0; right: 0; bottom: 0;
  z-index: 2;
  background: var(--dte-paper);
  border-top: 1px solid var(--dte-line);
  border-radius: var(--dte-r-xl) var(--dte-r-xl) 0 0;
  padding: var(--dte-5);
  display: grid;
  gap: var(--dte-3);
  transform: translateY(101%);
  transition: transform var(--dte-slow) var(--dte-ease);
  box-shadow: 0 -12px 40px -16px rgba(0, 0, 0, 0.28);
}
.dte-panel[data-sheet="true"] .dte-sheet { transform: none; }

.dte-sheet-head { display: flex; align-items: baseline; gap: var(--dte-2); }
.dte-sheet-title { font-size: var(--dte-t-title); font-weight: 600; letter-spacing: -0.015em; }
.dte-sheet-sub { font-size: var(--dte-t-meta); color: var(--dte-ink-3); margin-left: auto; font-variant-numeric: tabular-nums; }

.dte-formats { display: grid; gap: 7px; }
.dte-format {
  appearance: none;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: var(--dte-3);
  text-align: left;
  padding: 12px var(--dte-3);
  border: 1px solid var(--dte-line);
  border-radius: var(--dte-r-md);
  background: var(--dte-raised);
  cursor: pointer;
  transition: border-color var(--dte-fast) var(--dte-ease-soft),
              background var(--dte-fast) var(--dte-ease-soft),
              transform var(--dte-fast) var(--dte-ease);
}
.dte-format:hover { border-color: var(--dte-ink-3); transform: translateY(-1px); }
.dte-format:active { transform: none; }
.dte-format-icon { color: var(--dte-ink-2); display: grid; place-items: center; }
.dte-format-body { display: grid; gap: 1px; min-width: 0; }
.dte-format-name { font-size: var(--dte-t-small); font-weight: 600; }
.dte-format-desc { font-size: var(--dte-t-micro); color: var(--dte-ink-3); }
.dte-format-file {
  font-family: var(--dte-mono);
  font-size: var(--dte-t-micro);
  color: var(--dte-ink-3);
  white-space: nowrap;
}

/* "Which one do I want?" — collapsed by default so the three choices stay the
   focus, but present, because a designer who has never met a token pipeline
   should not have to leave the panel to find out what these files are. */
.dte-help { margin-top: 2px; }
.dte-help-summary {
  cursor: pointer;
  list-style: none;
  font-size: var(--dte-t-meta);
  font-weight: 550;
  color: var(--dte-ink-2);
  padding: 6px 0;
  display: flex; align-items: center; gap: 6px;
}
.dte-help-summary::-webkit-details-marker { display: none; }
.dte-help-summary::before {
  content: "";
  width: 5px; height: 5px;
  border-right: 1.4px solid currentColor;
  border-bottom: 1.4px solid currentColor;
  transform: rotate(-45deg);
  transition: transform var(--dte-fast) var(--dte-ease);
}
.dte-help[open] .dte-help-summary::before { transform: rotate(45deg); }
.dte-help-summary:hover { color: var(--dte-ink); }

.dte-help-body-wrap {
  display: grid; gap: 10px;
  padding: 8px 0 4px;
  max-height: 210px;
  overflow-y: auto;
}
.dte-help-item { display: grid; gap: 2px; }
.dte-help-name {
  font-size: var(--dte-t-micro);
  font-weight: 650;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--dte-ink-3);
}
.dte-help-body {
  margin: 0;
  font-size: var(--dte-t-meta);
  line-height: 1.55;
  color: var(--dte-ink-2);
}
.dte-help-body b { color: var(--dte-ink); font-weight: 600; }
.dte-help-body code {
  font-family: var(--dte-mono);
  font-size: 10px;
  background: var(--dte-sunken);
  border-radius: 4px;
  padding: 1px 4px;
  color: var(--dte-ink);
}

.dte-done-next {
  font-size: var(--dte-t-meta);
  color: var(--dte-ink-2);
  text-align: center;
  max-width: 30ch;
  line-height: 1.5;
  margin-top: 2px;
}

/* The moment: the sheet's contents are replaced by a single confirmation that
   draws itself, holds, and dismisses. No dialog to dismiss by hand. */
.dte-done {
  display: grid; justify-items: center; gap: 7px;
  padding: var(--dte-6) 0 var(--dte-5);
  animation: dte-rise var(--dte-base) var(--dte-ease) both;
}
.dte-done-mark { color: var(--dte-accent); }
.dte-done-mark circle { fill: none; stroke: currentColor; stroke-width: 2; opacity: 0.28; }
.dte-done-mark path {
  fill: none; stroke: currentColor; stroke-width: 2.4;
  stroke-linecap: round; stroke-linejoin: round;
  stroke-dasharray: 26;
  stroke-dashoffset: 26;
  animation: dte-draw 420ms var(--dte-ease) 80ms both;
}
@keyframes dte-draw { to { stroke-dashoffset: 0; } }
.dte-done-title { font-size: var(--dte-t-title); font-weight: 600; letter-spacing: -0.015em; }
.dte-done-file {
  font-family: var(--dte-mono);
  font-size: var(--dte-t-meta);
  color: var(--dte-ink-3);
}

/* ======================================================= reduced motion */

@media (prefers-reduced-motion: reduce) {
  :host { --dte-fast: 1ms; --dte-base: 1ms; --dte-slow: 1ms; }
  .dte-skeleton { animation: none; background: var(--dte-sunken); }
  .dte-spin, .dte-space-bar, .dte-section[data-enter="true"],
  .dte-done, .dte-detail { animation: none; }
  .dte-done-mark path { stroke-dashoffset: 0; animation: none; }
  .dte-swatch:hover, .dte-tile:hover, .dte-format:hover { transform: none; }
  * { transition-duration: 1ms !important; }
}

/* Windows High Contrast: hand control back to the system palette rather than
   fighting it. Swatches keep their colour — they are the content. */
@media (forced-colors: active) {
  .dte-panel { border: 1px solid CanvasText; }
  .dte-swatch, .dte-tile, .dte-format, .dte-btn { border: 1px solid CanvasText; }
  .dte-swatch-fill, .dte-shadow-demo, .dte-detail-chip { forced-color-adjust: none; }
  :where(button, [tabindex]):focus-visible { outline: 2px solid Highlight; }
}
`;
})();
