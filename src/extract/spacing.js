/**
 * Spacing extraction.
 *
 * Pages do not declare their spacing scale anywhere, so it has to be inferred
 * from the values actually in use. The inference is reported with its coverage
 * attached: "8px system, 84% of values are multiples" is a finding, while
 * "8px system" on its own is a guess wearing a fact's clothes.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.extractSpacing) return;

  const { util } = DTE;

  /** Bases worth testing, largest first — the largest that fits is the system. */
  const BASES = [10, 8, 6, 5, 4, 3, 2];

  /** A value has to clear this share of usage before it is called the base. */
  const COVERAGE = 0.7;

  /**
   * Above this, a value is page composition rather than a spacing token: a
   * 300px margin is a layout decision, not a step on a scale.
   */
  const MAX = 256;

  const SIDES = ['Top', 'Right', 'Bottom', 'Left'];

  /**
   * Is this element's horizontal margin the result of `margin: 0 auto`?
   *
   * Chrome resolves auto margins to used pixels in getComputedStyle, so a
   * centred 880px wrapper in a 1440px window reports a 280px margin — a number
   * that is a function of the viewport, appears nowhere in the stylesheet, and
   * lands in the scale as the largest value on the page, flattening every real
   * one against it.
   *
   * Centring has an exact geometric signature: both margins equal, and each
   * exactly half the space the element does not fill. A deliberate symmetric
   * margin that happens to match that is, by definition, the same layout.
   */
  function isCentringMargin(el, left, right) {
    if (!(left > 0) || Math.abs(left - right) > 0.5) return false;
    const parent = el.parentElement;
    if (!parent) return false;

    try {
      const pcs = getComputedStyle(parent);
      const inner = parent.getBoundingClientRect().width
        - parseFloat(pcs.paddingLeft) - parseFloat(pcs.paddingRight)
        - parseFloat(pcs.borderLeftWidth) - parseFloat(pcs.borderRightWidth);
      const slack = inner - el.getBoundingClientRect().width;
      return slack > 1 && Math.abs(slack / 2 - left) <= 1;
    } catch {
      return false;
    }
  }

  function create() {
    const values = new Map();

    function record(raw, kind, el) {
      const v = util.round(parseFloat(raw), 1);
      if (!Number.isFinite(v) || v <= 0 || v > MAX) return;

      let entry = values.get(v);
      if (!entry) entry = { value: v, count: 0, kinds: new Map(), area: 0 };
      entry.count++;
      entry.kinds.set(kind, (entry.kinds.get(kind) || 0) + 1);
      entry.area += util.area(el);
      values.set(v, entry);
    }

    function visit(el, cs) {
      const marginLeft = parseFloat(cs.marginLeft);
      const centred = isCentringMargin(el, marginLeft, parseFloat(cs.marginRight));

      for (const side of SIDES) {
        record(cs[`padding${side}`], 'padding', el);
        if (centred && (side === 'Left' || side === 'Right')) continue;
        record(cs[`margin${side}`], 'margin', el);
      }
      // Gaps only exist on flex and grid containers; elsewhere they compute to
      // `normal`, which parseFloat rejects on its own.
      record(cs.rowGap, 'gap', el);
      record(cs.columnGap, 'gap', el);
    }

    function finish() {
      const all = [...values.values()].map((e) => ({
        id: `space:${e.value}`,
        value: e.value,
        count: e.count,
        area: Math.round(e.area),
        kinds: [...e.kinds.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([kind, count]) => ({ kind, count })),
      }));

      const total = all.reduce((n, v) => n + v.count, 0);
      const base = detectBase(all, total);

      // Three states, not two. On an 8px grid, 4px and 12px are half-steps
      // that every designer counts as part of the system — calling them
      // one-off outliers alongside a stray 13px would be plainly wrong, and
      // would undermine the one genuinely useful signal in this section.
      const onScale = [];
      const halfSteps = [];
      const outliers = [];
      for (const v of all) {
        v.grid = !base ? 'off'
          : isMultiple(v.value, base.value) ? 'on'
          : isMultiple(v.value, base.value / 2) ? 'half'
          : 'off';
        (v.grid === 'on' ? onScale : v.grid === 'half' ? halfSteps : outliers).push(v);
      }

      const byValue = util.stableSort(all, (a, b) => a.value - b.value);

      return {
        values: byValue,
        scale: util.stableSort(onScale, (a, b) => a.value - b.value),
        halfSteps: util.stableSort(halfSteps, (a, b) => a.value - b.value),
        outliers: util.stableSort(outliers, (a, b) => b.count - a.count),
        base,
        occurrences: total,
        total: all.length,
      };
    }

    return { visit, finish };
  }

  /**
   * The largest base most of the page's spacing is a multiple of.
   *
   * Largest rather than best-fitting: a page on an 8px grid is also, trivially,
   * on a 4px, 2px and 1px grid, and reporting the smallest true answer would
   * be accurate and useless.
   */
  function detectBase(values, total) {
    if (!total) return null;

    const scored = BASES.map((base) => {
      let hits = 0;
      for (const v of values) if (isMultiple(v.value, base)) hits += v.count;
      return { value: base, coverage: hits / total };
    });

    const chosen = scored.find((s) => s.coverage >= COVERAGE);
    if (!chosen) {
      // Nothing dominates. Report the best candidate anyway, but as a weak
      // signal rather than a system — some pages genuinely have no grid.
      const best = scored.reduce((a, b) => (b.coverage > a.coverage ? b : a));
      return { ...best, coverage: util.round(best.coverage, 2), confident: false };
    }
    return { ...chosen, coverage: util.round(chosen.coverage, 2), confident: true };
  }

  /** Tolerant of the sub-pixel values that rem-based scales produce. */
  const isMultiple = (value, base) => {
    const r = value / base;
    return Math.abs(r - Math.round(r)) < 0.02;
  };

  DTE.extractSpacing = { create, isMultiple };
})();
