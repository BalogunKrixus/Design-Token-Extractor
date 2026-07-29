/**
 * Colour maths.
 *
 * Everything here is exact rather than approximate: sorting a palette by eye
 * and deciding whether two shades are "the same colour" both fall apart if the
 * underlying model is wrong, and a designer will notice immediately.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.color) return;

  /* ------------------------------------------------------------------ parse */

  const NUM = '([-+]?[0-9]*\\.?[0-9]+)';
  const RGB_RE = new RegExp(
    `^rgba?\\(\\s*${NUM}\\s*[, ]\\s*${NUM}\\s*[, ]\\s*${NUM}\\s*(?:[,/]\\s*${NUM}(%?)\\s*)?\\)$`, 'i',
  );

  const parseCache = new Map();
  let probeCtx = null;

  /**
   * Anything the browser accepts, normalised through the browser itself.
   *
   * Computed styles are nearly always `rgb()` / `rgba()`, so that path is
   * handled directly and the fallback only runs for author-supplied values in
   * exotic syntaxes (`oklch()`, `color(display-p3 …)`, named colours). Results
   * are cached because a page repeats the same few dozen colour strings
   * thousands of times.
   */
  function parse(input) {
    if (!input) return null;
    const value = String(input).trim();
    if (!value || value === 'none' || value === 'transparent') {
      return value === 'transparent' ? { r: 0, g: 0, b: 0, a: 0 } : null;
    }
    if (parseCache.has(value)) return parseCache.get(value);

    let out = null;
    const m = RGB_RE.exec(value);
    if (m) {
      const a = m[4] === undefined ? 1 : m[5] === '%' ? +m[4] / 100 : +m[4];
      out = { r: +m[1], g: +m[2], b: +m[3], a: Math.max(0, Math.min(1, a)) };
    } else if (/^#[0-9a-f]{3,8}$/i.test(value)) {
      out = fromHex(value);
    } else {
      out = probe(value);
    }

    parseCache.set(value, out);
    return out;
  }

  function fromHex(hex) {
    let h = hex.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return null;
    return h.length === 6
      ? { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 }
      : { r: (n >>> 24) & 255, g: (n >> 16) & 255, b: (n >> 8) & 255, a: (n & 255) / 255 };
  }

  /** Last resort: let the engine normalise it, then re-parse. */
  function probe(value) {
    try {
      probeCtx ||= document.createElement('canvas').getContext('2d');
      if (!probeCtx) return null;
      probeCtx.fillStyle = '#000';
      probeCtx.fillStyle = value;
      const normalised = probeCtx.fillStyle;
      // A value the engine rejected leaves fillStyle at the previous colour.
      if (normalised === '#000000' && !/^(#0{3,8}|black|rgba?\(0[,\s])/i.test(value)) return null;
      return normalised.startsWith('#') ? fromHex(normalised) : parse(normalised);
    } catch {
      return null;
    }
  }

  /* ----------------------------------------------------------------- format */

  const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const hex2 = (v) => clamp255(v).toString(16).padStart(2, '0').toUpperCase();

  const toHex = ({ r, g, b }) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

  /** Eight-digit hex when translucent — the form designers paste into Figma. */
  const toHexA = ({ r, g, b, a = 1 }) =>
    a >= 0.999 ? toHex({ r, g, b }) : `#${hex2(r)}${hex2(g)}${hex2(b)}${hex2(a * 255)}`;

  const toRgbString = ({ r, g, b, a = 1 }) =>
    a >= 0.999
      ? `rgb(${clamp255(r)}, ${clamp255(g)}, ${clamp255(b)})`
      : `rgba(${clamp255(r)}, ${clamp255(g)}, ${clamp255(b)}, ${Math.round(a * 100) / 100})`;

  /** Composite a translucent colour over an opaque one. */
  function over(fg, bg) {
    const a = fg.a ?? 1;
    if (a >= 0.999) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
    return {
      r: fg.r * a + bg.r * (1 - a),
      g: fg.g * a + bg.g * (1 - a),
      b: fg.b * a + bg.b * (1 - a),
      a: 1,
    };
  }

  /* -------------------------------------------------------------- luminance */

  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };

  /** WCAG relative luminance. */
  const luminance = ({ r, g, b }) =>
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

  function contrast(a, b) {
    const l1 = luminance(a);
    const l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  /**
   * Which of black or white to set on top of a swatch. Used for the hex label
   * that sits inside each chip — it has to stay legible on every colour a page
   * can throw at it, including mid-tones where the answer is not obvious.
   */
  const readableInk = (bg) =>
    contrast(bg, { r: 0, g: 0, b: 0 }) >= contrast(bg, { r: 255, g: 255, b: 255 })
      ? { r: 0, g: 0, b: 0 }
      : { r: 255, g: 255, b: 255 };

  /* -------------------------------------------------------------- CIE Lab */

  /** sRGB -> CIE XYZ (D65) -> CIE L*a*b*. */
  function toLab({ r, g, b }) {
    const R = toLinear(r);
    const G = toLinear(g);
    const B = toLinear(b);

    const x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
    const y = R * 0.2126729 + G * 0.7151522 + B * 0.0721750;
    const z = (R * 0.0193339 + G * 0.1191920 + B * 0.9503041) / 1.08883;

    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const fx = f(x);
    const fy = f(y);
    const fz = f(z);

    return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
  }

  /**
   * CIE76 colour difference. Coarser than CIEDE2000, but the only threshold
   * that matters here is "can a person tell these apart", and for that the
   * extra complexity buys nothing a designer would notice.
   *
   * Roughly: 1.0 is the just-noticeable difference under ideal conditions,
   * 2.3 is the usual practical JND, and above ~5 they read as two colours.
   */
  function deltaE(c1, c2) {
    const a = toLab(c1);
    const b = toLab(c2);
    return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b);
  }

  /* ---------------------------------------------------------------- sorting */

  /** HSL, for arranging a palette the way a designer would lay it out. */
  function toHsl({ r, g, b }) {
    const R = r / 255;
    const G = g / 255;
    const B = b / 255;
    const max = Math.max(R, G, B);
    const min = Math.min(R, G, B);
    const l = (max + min) / 2;
    const d = max - min;

    if (d === 0) return { h: 0, s: 0, l };

    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === R) h = ((G - B) / d + (G < B ? 6 : 0)) / 6;
    else if (max === G) h = ((B - R) / d + 2) / 6;
    else h = ((R - G) / d + 4) / 6;

    return { h: h * 360, s, l };
  }

  /**
   * Greys, blacks and whites — the neutrals a system is scaffolded on.
   *
   * Measured as Lab chroma, not HSL saturation. HSL is hopeless here: it rates
   * #F7F8FA, a near-white grey, at 0.23 saturation while rating #4A5261, a
   * slate a designer would call a neutral, at 0.13. Sorting on that scatters
   * the grey ramp through the palette. Chroma puts them at 1.1 and 9.8, which
   * is the order a person sees.
   *
   * The threshold is set above the blue-greys deliberately: a system's
   * "neutrals" are almost never truly achromatic, and separating them from the
   * greys they were designed to sit beside would be the wrong answer.
   */
  const chroma = (c) => {
    const { a, b } = toLab(c);
    return Math.hypot(a, b);
  };

  const isNeutral = (c) => chroma(c) < 10;

  /**
   * Palette order: neutrals first as a light-to-dark ramp, then chromatic
   * colours grouped into hue families and ordered light to dark within each.
   * Hue is bucketed at 30° because sorting on raw hue scatters near-identical
   * colours across the grid whenever one is a degree cooler than its neighbour.
   */
  function paletteOrder(a, b) {
    const na = isNeutral(a);
    const nb = isNeutral(b);
    if (na !== nb) return na ? -1 : 1;

    const ha = toHsl(a);
    const hb = toHsl(b);
    if (na) return hb.l - ha.l;

    const fa = Math.round(ha.h / 30);
    const fb = Math.round(hb.h / 30);
    if (fa !== fb) return fa - fb;
    return hb.l - ha.l;
  }

  DTE.color = {
    parse,
    toHex,
    toHexA,
    toRgbString,
    over,
    luminance,
    contrast,
    readableInk,
    toLab,
    deltaE,
    toHsl,
    chroma,
    isNeutral,
    paletteOrder,
  };
})();
