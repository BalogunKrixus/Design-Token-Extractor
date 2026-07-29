/**
 * Icon set.
 *
 * Drawn on a 24px grid at a consistent 1.6px stroke so the whole set reads as
 * one family, and sized down rather than redrawn.
 *
 * The xmlns declaration is mandatory on every one of these. The panel parses
 * them as XML, and without it the <svg> lands in the null namespace: nothing
 * throws, every label and aria-attribute still resolves, and the interface
 * renders with invisible controls.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.icons) return;

  const NS = 'http://www.w3.org/2000/svg';

  const svg = (body, size = 16, view = 24) =>
    `<svg xmlns="${NS}" width="${size}" height="${size}" viewBox="0 0 ${view} ${view}" fill="none" ` +
    `stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ` +
    `aria-hidden="true" focusable="false">${body}</svg>`;

  /**
   * The mark: three swatch chips stacked back to front. It is what the tool
   * does — a page's colours lifted off and stacked into a set — and it stays
   * legible at 16px, which a more literal glyph would not.
   */
  const mark = (size = 20) =>
    `<svg xmlns="${NS}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" ` +
    `aria-hidden="true" focusable="false">` +
    `<rect x="2.6" y="8.4" width="10.4" height="10.4" rx="2.6" fill="currentColor" fill-opacity="0.22"/>` +
    `<rect x="6.8" y="6" width="10.4" height="10.4" rx="2.6" fill="currentColor" fill-opacity="0.45"/>` +
    `<rect x="11" y="3.6" width="10.4" height="10.4" rx="2.6" fill="currentColor"/>` +
    `</svg>`;

  DTE.icons = {
    mark,

    /* Sections ------------------------------------------------------------ */
    palette: (s = 15) =>
      svg(`<rect x="3.5" y="3.5" width="17" height="17" rx="3"/>
           <path d="M3.5 14.5h17M12 3.5v17"/>`, s),
    type: (s = 15) =>
      svg(`<path d="M4.5 6.5V4.8h15v1.7M12 4.8v14.4M9 19.2h6"/>`, s),
    spacing: (s = 15) =>
      svg(`<path d="M4.5 4v16M19.5 4v16"/><path d="M8 12h8"/><path d="M8 12l2.2-2.2M8 12l2.2 2.2M16 12l-2.2-2.2M16 12l-2.2 2.2"/>`, s),
    corner: (s = 15) =>
      svg(`<path d="M4.5 20V11a6.5 6.5 0 0 1 6.5-6.5h9"/><path d="M4.5 20h1.6M17.9 4.5h1.6" opacity="0.35"/>`, s),
    shadow: (s = 15) =>
      svg(`<rect x="3.5" y="3.5" width="12" height="12" rx="2.6"/>
           <path d="M8.5 20.5h9a3 3 0 0 0 3-3v-9" opacity="0.5"/>`, s),

    /* Controls ------------------------------------------------------------ */
    close: (s = 16) => svg(`<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`, s),
    sun: (s = 15) =>
      svg(`<circle cx="12" cy="12" r="4.2"/>
           <path d="M12 2.6v2.2M12 19.2v2.2M4.2 12H2M22 12h-2.2M6.3 6.3L4.8 4.8M19.2 19.2l-1.5-1.5M17.7 6.3l1.5-1.5M4.8 19.2l1.5-1.5"/>`, s),
    moon: (s = 15) => svg(`<path d="M20 14.4A8.6 8.6 0 0 1 9.6 4 8.6 8.6 0 1 0 20 14.4z"/>`, s),
    auto: (s = 15) =>
      svg(`<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>`, s),
    dock: (s = 15) =>
      svg(`<rect x="3.5" y="4.5" width="17" height="15" rx="2.6"/><path d="M14 4.5v15"/>`, s),
    refresh: (s = 14) =>
      svg(`<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.8 4.5v4.2h-4.2"/>`, s),
    check: (s = 12) => svg(`<path d="M5 12.5l4.6 4.6L19 7.2"/>`, s),
    /** Marks a value as left out of the export. */
    excluded: (s = 16) => svg(`<path d="M5.5 18.5l13-13"/>`, s),
    copy: (s = 14) =>
      svg(`<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 5.5h-9a2 2 0 0 0-2 2v9"/>`, s),
    download: (s = 14) =>
      svg(`<path d="M12 3.5v11.5"/><path d="M7.8 10.8L12 15l4.2-4.2"/><path d="M4.5 17v1.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V17"/>`, s),
    info: (s = 13) =>
      svg(`<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.6v.9"/>`, s),
    dot: (s = 8) =>
      `<svg xmlns="${NS}" width="${s}" height="${s}" viewBox="0 0 8 8" aria-hidden="true" focusable="false">` +
      `<circle cx="4" cy="4" r="3" fill="currentColor"/></svg>`,

    /* Export formats ------------------------------------------------------ */
    css: (s = 17) =>
      svg(`<path d="M8.6 4.5L6.2 19.5M17.8 4.5l-2.4 15"/><path d="M4 9.2h16M3.2 14.8h16"/>`, s),
    json: (s = 17) =>
      svg(`<path d="M9.5 4.5C7 4.5 7.4 9.6 5 10.8v2.4c2.4 1.2 2 6.3 4.5 6.3"/>
           <path d="M14.5 4.5c2.5 0 2.1 5.1 4.5 6.3v2.4c-2.4 1.2-2 6.3-4.5 6.3"/>`, s),
    figma: (s = 17) =>
      svg(`<rect x="4.5" y="3.5" width="15" height="7" rx="2.4"/>
           <rect x="4.5" y="13.5" width="9" height="7" rx="2.4"/>
           <circle cx="17.6" cy="17" r="3" opacity="0.55"/>`, s),

    /* States -------------------------------------------------------------- */
    empty: (s = 26) =>
      svg(`<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="4" stroke-dasharray="3 3"/>
           <path d="M9 12h6" opacity="0.6"/>`, s, 24),

    /**
     * The confirmation mark. Structured rather than stroked-in-one-path so the
     * ring can hold still while the tick draws itself.
     */
    done: (s = 40) =>
      `<svg xmlns="${NS}" class="dte-done-mark" width="${s}" height="${s}" viewBox="0 0 40 40" ` +
      `aria-hidden="true" focusable="false">` +
      `<circle cx="20" cy="20" r="18"/>` +
      `<path d="M12.4 20.6l5.2 5.2L28 14.6"/>` +
      `</svg>`,

    /** Determinate progress ring, 0-1. */
    ring: (fraction, s = 18) => {
      const r = 7.5;
      const c = 2 * Math.PI * r;
      const offset = c * (1 - Math.max(0, Math.min(1, fraction)));
      return `<svg xmlns="${NS}" class="dte-ring" width="${s}" height="${s}" viewBox="0 0 18 18" ` +
        `aria-hidden="true" focusable="false">` +
        `<circle class="dte-ring-track" cx="9" cy="9" r="${r}"/>` +
        `<circle class="dte-ring-fill" cx="9" cy="9" r="${r}" ` +
        `stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"/>` +
        `</svg>`;
    },
  };
})();
