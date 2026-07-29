/**
 * Typography extraction.
 *
 * A type scale is not a list of font sizes — it is the set of sizes a page
 * *means*, in the order they sit in the hierarchy, each with the weight and
 * line height it is actually used at. That is what this reconstructs.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.extractType) return;

  const { util } = DTE;

  /** Named musical ratios, for reporting a scale a designer will recognise. */
  const RATIOS = [
    [1.067, 'minor second'],
    [1.125, 'major second'],
    [1.2, 'minor third'],
    [1.25, 'major third'],
    [1.333, 'perfect fourth'],
    [1.414, 'augmented fourth'],
    [1.5, 'perfect fifth'],
    [1.618, 'golden ratio'],
  ];

  /** Roles in hierarchy order, so a scale step can be named from its tag. */
  const TAG_ROLE = {
    H1: 'Heading 1', H2: 'Heading 2', H3: 'Heading 3',
    H4: 'Heading 4', H5: 'Heading 5', H6: 'Heading 6',
    P: 'Body', LI: 'Body', TD: 'Body', BLOCKQUOTE: 'Quote',
    BUTTON: 'Button', A: 'Link', LABEL: 'Label', INPUT: 'Input',
    SMALL: 'Small', FIGCAPTION: 'Caption', CODE: 'Code', PRE: 'Code',
  };

  const WEIGHT_NAME = {
    100: 'Thin', 200: 'Extra Light', 300: 'Light', 400: 'Regular',
    500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra Bold', 900: 'Black',
  };

  /** First family in a stack, unquoted. That is the one the page asked for. */
  function firstFamily(stack) {
    const first = util.splitList(String(stack || ''))[0] || '';
    return first.replace(/^['"]|['"]$/g, '').trim();
  }

  const weightName = (w) => WEIGHT_NAME[w] || String(w);

  function create() {
    const sizes = new Map();     // px -> aggregate
    const families = new Map();  // name -> aggregate
    const weights = new Map();

    function visit(el, cs) {
      if (!hasOwnText(el)) return;

      const size = util.round(parseFloat(cs.fontSize), 1);
      if (!size || size < 4 || size > 400) return;

      const family = firstFamily(cs.fontFamily);
      const weight = normaliseWeight(cs.fontWeight);
      const lineHeight = cs.lineHeight === 'normal'
        ? null
        : util.round(parseFloat(cs.lineHeight), 2);
      const tracking = util.round(parseFloat(cs.letterSpacing) || 0, 3);

      let s = sizes.get(size);
      if (!s) {
        s = {
          size,
          count: 0,
          area: 0,
          weights: new Map(),
          families: new Map(),
          lineHeights: new Map(),
          trackings: new Map(),
          tags: new Map(),
          italic: 0,
          transform: new Map(),
        };
        sizes.set(size, s);
      }
      s.count++;
      s.area += util.area(el);
      bump(s.weights, weight);
      bump(s.families, family);
      bump(s.lineHeights, lineHeight);
      bump(s.trackings, tracking);
      bump(s.tags, el.tagName);
      if (cs.fontStyle === 'italic' || cs.fontStyle === 'oblique') s.italic++;
      if (cs.textTransform && cs.textTransform !== 'none') bump(s.transform, cs.textTransform);

      let f = families.get(family);
      if (!f) {
        f = { name: family, count: 0, stack: String(cs.fontFamily || ''), sizes: new Set() };
        families.set(family, f);
      }
      f.count++;
      f.sizes.add(size);

      bump(weights, weight);
    }

    function finish() {
      const steps = util.stableSort([...sizes.values()], (a, b) => b.size - a.size)
        .map((s) => {
          const weight = top(s.weights) ?? 400;
          const lineHeight = top(s.lineHeights);
          const tracking = top(s.trackings) ?? 0;
          const tag = top(s.tags);
          return {
            id: `type:${s.size}`,
            size: s.size,
            count: s.count,
            area: Math.round(s.area),
            family: top(s.families) || 'inherit',
            weight,
            weightName: weightName(weight),
            lineHeight,
            // Unitless ratio is how a type scale is actually specified, and it
            // is the number worth carrying into a token file.
            lineHeightRatio: lineHeight ? util.round(lineHeight / s.size, 2) : null,
            tracking,
            transform: top(s.transform) || null,
            italic: s.italic > s.count / 2,
            role: TAG_ROLE[tag] || null,
            tag: tag ? tag.toLowerCase() : null,
          };
        });

      nameSteps(steps);

      return {
        steps,
        families: [...families.values()]
          .sort((a, b) => b.count - a.count)
          .map((f) => ({
            name: f.name,
            count: f.count,
            stack: f.stack,
            sizeCount: f.sizes.size,
            available: isAvailable(f.name),
            generic: isGeneric(f.name),
          })),
        weights: [...weights.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([w, count]) => ({ weight: w, name: weightName(w), count })),
        scale: detectScale(steps),
        total: steps.length,
      };
    }

    return { visit, finish };
  }

  /**
   * Give every step a name, preferring what the markup says it is and falling
   * back to position in the hierarchy. Duplicate roles are numbered rather
   * than silently colliding, because these names become token keys.
   */
  function nameSteps(steps) {
    const used = new Map();
    steps.forEach((step, i) => {
      let base = step.role;
      if (!base) {
        // No semantic tag dominates this size: place it by where it sits.
        const share = i / Math.max(1, steps.length - 1);
        base = share < 0.34 ? 'Display' : share < 0.7 ? 'Body' : 'Caption';
      }
      const n = (used.get(base) || 0) + 1;
      used.set(base, n);
      step.name = n === 1 ? base : `${base} ${n}`;
      step.key = util.slug(step.name);
    });
  }

  /**
   * Is there a consistent ratio between consecutive steps?
   *
   * Reported with a confidence figure rather than asserted. Most real sites
   * are only loosely on a scale, and claiming "1.25 major third" for a set of
   * sizes that merely averages out to it would be exactly the kind of
   * false certainty this tool should not trade in.
   */
  function detectScale(steps) {
    const distinct = steps.filter((s) => s.count > 1).map((s) => s.size);
    if (distinct.length < 3) return null;

    const ratios = [];
    for (let i = 0; i < distinct.length - 1; i++) {
      const r = distinct[i] / distinct[i + 1];
      if (r > 1.001 && r < 3) ratios.push(r);
    }
    if (ratios.length < 2) return null;

    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const spread = Math.sqrt(
      ratios.reduce((a, r) => a + (r - mean) ** 2, 0) / ratios.length,
    );

    // Coefficient of variation: how tightly the steps hold to one ratio.
    const consistency = Math.max(0, 1 - spread / mean / 0.25);

    let nearest = null;
    let best = Infinity;
    for (const [value, name] of RATIOS) {
      const d = Math.abs(value - mean);
      if (d < best) {
        best = d;
        nearest = { value, name };
      }
    }

    return {
      ratio: util.round(mean, 3),
      named: best <= 0.03 ? nearest : null,
      consistency: util.round(consistency, 2),
      confident: consistency >= 0.6 && best <= 0.05,
      steps: ratios.length + 1,
    };
  }

  /**
   * Whether the first family in the stack can actually be rendered. A page
   * whose webfont failed to load looks entirely normal to a scanner while
   * looking wrong to a person, so this is worth saying out loud.
   *
   * Measured rather than asked. `document.fonts.check()` reports true for a
   * family the browser does not have, because the text will still render via
   * fallback — which is exactly the case being tested for. Setting the family
   * against two very different fallbacks and comparing the rendered widths
   * detects it properly: if the family resolved, at least one measurement
   * moves away from its fallback.
   */
  const SAMPLE = 'mmmmmwwwwwiiiiilllll0123456789';
  const availabilityCache = new Map();
  let measureCtx = null;

  function isAvailable(name) {
    if (!name || isGeneric(name)) return true;
    if (availabilityCache.has(name)) return availabilityCache.get(name);

    let available = true;
    try {
      measureCtx ||= document.createElement('canvas').getContext('2d');
      if (measureCtx) {
        const quoted = `"${name.replace(/["\\]/g, '')}"`;
        const width = (font) => {
          measureCtx.font = font;
          return measureCtx.measureText(SAMPLE).width;
        };
        // Two fallbacks, because a family can happen to match one of them in
        // width by coincidence but will not match both.
        const monoDrift = width(`72px ${quoted}, monospace`) !== width('72px monospace');
        const sansDrift = width(`72px ${quoted}, sans-serif`) !== width('72px sans-serif');
        available = monoDrift || sansDrift;
      }
    } catch {
      available = true; // Cannot measure: do not claim a problem we cannot see.
    }

    availabilityCache.set(name, available);
    return available;
  }

  const GENERIC = new Set([
    'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui',
    'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong',
    '-apple-system', 'blinkmacsystemfont', 'inherit', 'initial',
  ]);
  const isGeneric = (name) => GENERIC.has(String(name).toLowerCase());

  function normaliseWeight(value) {
    const named = { normal: 400, bold: 700, lighter: 300, bolder: 700 };
    const n = named[value] ?? parseInt(value, 10);
    return Number.isFinite(n) ? n : 400;
  }

  const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);

  /** Most frequent key in a tally, or undefined when the tally is empty. */
  function top(map) {
    let best;
    let bestN = -1;
    for (const [k, n] of map) {
      if (n > bestN) {
        bestN = n;
        best = k;
      }
    }
    return best;
  }

  function hasOwnText(el) {
    for (const node of el.childNodes) {
      if (node.nodeType === 3 && node.nodeValue.trim()) return true;
    }
    return false;
  }

  DTE.extractType = { create, weightName };
})();
