/**
 * Border radius and shadow extraction.
 *
 * Both are catalogued as CSS the panel can apply directly to a preview tile,
 * as well as decomposed into numbers for the exports. A radius is a shape and
 * a shadow is a light source; neither is legible as a row of pixel values, and
 * a designer should never have to compile them in their head.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.extractShape) return;

  const { util, color } = DTE;

  const CORNERS = [
    ['borderTopLeftRadius', 'Top left'],
    ['borderTopRightRadius', 'Top right'],
    ['borderBottomRightRadius', 'Bottom right'],
    ['borderBottomLeftRadius', 'Bottom left'],
  ];

  /** At or above this, a radius is a pill rather than a rounded corner. */
  const PILL = 500;

  function create() {
    const radii = new Map();
    const shadows = new Map();

    function recordRadius(raw, el) {
      const value = String(raw || '').trim();
      if (!value || value === '0px' || value === '0') return;

      // Elliptical corners serialise as "12px 20px". The first component is
      // the one that reads as the corner's radius.
      const first = value.split(/\s+/)[0];
      const n = parseFloat(first);
      if (!Number.isFinite(n) || n <= 0) return;

      const percent = first.includes('%');
      const rounded = util.round(n, 1);
      const key = percent ? `${rounded}%` : `${rounded}px`;

      let entry = radii.get(key);
      if (!entry) {
        entry = {
          id: `radius:${key}`,
          key,
          value: rounded,
          unit: percent ? '%' : 'px',
          css: key,
          pill: percent ? rounded >= 50 : rounded >= PILL,
          count: 0,
          where: new Map(),
        };
        radii.set(key, entry);
      }
      entry.count++;
      const label = util.describe(el);
      entry.where.set(label, (entry.where.get(label) || 0) + 1);
    }

    function recordShadow(raw, el) {
      const value = String(raw || '').trim();
      if (!value || value === 'none') return;

      const layers = util.splitList(value).map(parseLayer).filter(Boolean);
      if (!layers.length) return;

      // The whole stack is the token — a two-layer shadow is one design
      // decision, and splitting it produces two values that are wrong apart.
      const css = layers.map((l) => l.css).join(', ');
      let entry = shadows.get(css);
      if (!entry) {
        entry = {
          id: `shadow:${css}`,
          css,
          layers,
          inset: layers.every((l) => l.inset),
          count: 0,
          where: new Map(),
          // The largest vertical offset plus blur, as a rough sense of how
          // lifted the surface is. Used only for ordering.
          depth: Math.max(...layers.map((l) => Math.abs(l.y) + l.blur)),
        };
        shadows.set(css, entry);
      }
      entry.count++;
      const label = util.describe(el);
      entry.where.set(label, (entry.where.get(label) || 0) + 1);
    }

    function visit(el, cs) {
      for (const [prop] of CORNERS) recordRadius(cs[prop], el);
      recordShadow(cs.boxShadow, el);
    }

    function finish() {
      const finalise = (entry) => ({
        ...entry,
        where: [...entry.where.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([label, count]) => ({ label, count })),
      });

      const radiusList = util.stableSort([...radii.values()], (a, b) => {
        // Percentages and pills belong at the end: they are a different idea
        // from a numeric corner, not simply a larger one.
        if (a.pill !== b.pill) return a.pill ? 1 : -1;
        return a.value - b.value;
      }).map(finalise);

      const shadowList = util
        .stableSort([...shadows.values()], (a, b) => a.depth - b.depth)
        .map(finalise);

      return {
        radii: radiusList,
        shadows: shadowList,
        totalRadii: radiusList.length,
        totalShadows: shadowList.length,
      };
    }

    return { visit, finish };
  }

  /**
   * One shadow layer, in either author or computed order.
   *
   * Chrome serialises computed `box-shadow` colour-first (`rgb(0 0 0) 0px 1px
   * 2px`), while authors write it length-first. Pulling the colour and the
   * `inset` keyword out by pattern and treating whatever remains as the
   * lengths handles both without caring which one this is.
   */
  function parseLayer(layer) {
    const text = String(layer).trim();
    if (!text) return null;

    let rest = text;
    let colourText = null;

    const fn = rest.match(/(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)/i);
    if (fn) {
      colourText = fn[0];
      rest = rest.replace(fn[0], ' ');
    } else {
      const hex = rest.match(/#[0-9a-f]{3,8}\b/i);
      if (hex) {
        colourText = hex[0];
        rest = rest.replace(hex[0], ' ');
      }
    }

    const inset = /\binset\b/i.test(rest);
    rest = rest.replace(/\binset\b/gi, ' ');

    const lengths = rest.match(/-?[\d.]+(?:px|r?em|%)?/g) || [];
    if (lengths.length < 2) return null;

    const n = (i) => (lengths[i] === undefined ? 0 : util.round(parseFloat(lengths[i]), 2) || 0);
    const x = n(0);
    const y = n(1);
    const blur = Math.max(0, n(2));
    const spread = n(3);

    if (!colourText) {
      // A shadow with no colour uses `currentColor`. There is no honest way to
      // resolve that here without the element's own colour, and the palette has
      // already recorded it, so name it rather than inventing a value.
      colourText = 'currentColor';
    }

    const parsed = color.parse(colourText);
    const css = [
      inset ? 'inset' : null,
      util.px(x), util.px(y), util.px(blur), spread ? util.px(spread) : null,
      parsed ? color.toRgbString(parsed) : colourText,
    ].filter(Boolean).join(' ');

    return {
      x, y, blur, spread, inset, css,
      color: parsed ? color.toHexA(parsed) : colourText,
      rgba: parsed,
      alpha: parsed ? parsed.a ?? 1 : 1,
    };
  }

  DTE.extractShape = { create, parseLayer };
})();
