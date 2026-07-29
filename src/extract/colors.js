/**
 * Colour extraction.
 *
 * Every colour a page actually paints, kept separate by the job it is doing.
 * A grey used for body text and the same grey used for a hairline border are
 * one value but two decisions, and collapsing them loses the thing a designer
 * came here to see.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.extractColors) return;

  const { util, color } = DTE;

  /** Colours identical to within this are the same colour to the human eye. */
  const JND = 2.3;

  const ROLE_LABEL = {
    text: 'Text',
    background: 'Background',
    border: 'Border',
    shadow: 'Shadow',
    icon: 'Icon',
  };

  const SIDES = ['Top', 'Right', 'Bottom', 'Left'];

  function create() {
    /** key = `${hexa}|${role}` so one value can appear under several roles. */
    const seen = new Map();

    function record(raw, role, el) {
      const c = color.parse(raw);
      if (!c || (c.a ?? 1) < 0.04) return; // Effectively invisible.

      const hexa = color.toHexA(c);
      const key = `${hexa}|${role}`;
      let entry = seen.get(key);
      if (!entry) {
        entry = { hexa, hex: color.toHex(c), rgba: c, role, count: 0, area: 0, where: new Map() };
        seen.set(key, entry);
      }
      entry.count++;
      entry.area += util.area(el);

      // A handful of examples is all the panel shows, but the counts behind
      // them need to be complete, so tally every one and slice later.
      const label = util.describe(el);
      entry.where.set(label, (entry.where.get(label) || 0) + 1);
    }

    function visit(el, cs) {
      // Text colour only counts where there is text of this element's own.
      if (hasOwnText(el)) record(cs.color, 'text', el);

      record(cs.backgroundColor, 'background', el);

      for (const side of SIDES) {
        if (parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== 'none') {
          record(cs[`border${side}Color`], 'border', el);
        }
      }

      if (parseFloat(cs.outlineWidth) > 0 && cs.outlineStyle !== 'none') {
        record(cs.outlineColor, 'border', el);
      }

      // SVG icons carry a page's accent colours as often as anything else.
      if (el.namespaceURI === 'http://www.w3.org/2000/svg') {
        record(cs.fill, 'icon', el);
        record(cs.stroke, 'icon', el);
      }

      const shadow = cs.boxShadow;
      if (shadow && shadow !== 'none') {
        for (const c of shadowColours(shadow)) record(c, 'shadow', el);
      }
    }

    function finish() {
      const all = [...seen.values()].map((e) => ({
        hexa: e.hexa,
        hex: e.hex,
        rgba: e.rgba,
        alpha: e.rgba.a ?? 1,
        role: e.role,
        roleLabel: ROLE_LABEL[e.role],
        count: e.count,
        area: Math.round(e.area),
        where: [...e.where.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([label, n]) => ({ label, count: n })),
      }));

      // One row per distinct value, carrying every role it plays. Showing the
      // same hex four times because it is used four ways is noise; showing it
      // once, labelled with all four, is the insight.
      const byValue = new Map();
      for (const e of all) {
        let v = byValue.get(e.hexa);
        if (!v) {
          v = {
            id: `color:${e.hexa}`,
            hexa: e.hexa,
            hex: e.hex,
            rgba: e.rgba,
            alpha: e.alpha,
            count: 0,
            area: 0,
            roles: [],
            where: [],
          };
          byValue.set(e.hexa, v);
        }
        v.count += e.count;
        v.area += e.area;
        v.roles.push({ role: e.role, label: e.roleLabel, count: e.count });
        v.where.push(...e.where);
      }

      const values = [...byValue.values()];
      for (const v of values) {
        v.roles.sort((a, b) => b.count - a.count);
        v.primaryRole = v.roles[0].label;
        v.where = util.stableSort(v.where, (a, b) => b.count - a.count).slice(0, 4);
        v.luminance = color.luminance(v.rgba);
        v.neutral = color.isNeutral(v.rgba);
      }

      const sorted = util.stableSort(values, (a, b) => color.paletteOrder(a.rgba, b.rgba));
      const clusters = findClusters(values);

      return {
        values: sorted,
        byUsage: util.stableSort(values, (a, b) => b.count - a.count),
        clusters,
        neutrals: sorted.filter((v) => v.neutral).length,
        translucent: values.filter((v) => v.alpha < 0.999).length,
        total: values.length,
      };
    }

    return { visit, finish };
  }

  /**
   * Groups of colours too close together to be distinguishable.
   *
   * This is not a merge — nothing is hidden. It is the observation that a page
   * is using four greys where it meant to use one, which for anyone auditing a
   * design system is the most useful thing on the screen.
   */
  function findClusters(values) {
    const opaque = values.filter((v) => v.alpha >= 0.999);
    const used = new Set();
    const clusters = [];

    // Most-used first, so each cluster is named after the dominant value
    // rather than whichever one happened to be visited first.
    const ordered = util.stableSort(opaque, (a, b) => b.count - a.count);

    for (const seed of ordered) {
      if (used.has(seed.hexa)) continue;
      const members = [seed];
      used.add(seed.hexa);

      for (const other of ordered) {
        if (used.has(other.hexa)) continue;
        if (color.deltaE(seed.rgba, other.rgba) <= JND) {
          members.push(other);
          used.add(other.hexa);
        }
      }

      if (members.length > 1) {
        clusters.push({
          id: `cluster:${seed.hexa}`,
          keep: seed,
          members,
          // Rounded to one decimal: the precision beyond that is real but
          // meaningless, and printing it invites false confidence.
          spread: util.round(
            Math.max(...members.map((m) => color.deltaE(seed.rgba, m.rgba))), 1,
          ),
        });
      }
    }
    return clusters;
  }

  /** Colour components of a box-shadow, which may carry several layers. */
  function shadowColours(value) {
    const out = [];
    for (const layer of util.splitList(value)) {
      const c = layer.match(/(#[0-9a-f]{3,8}|(?:rgba?|hsla?|color|oklch|lab)\([^)]*\))/i);
      if (c) out.push(c[1]);
      // A shadow with no colour of its own paints in `currentColor`, which the
      // text pass has already recorded for this element.
    }
    return out;
  }

  /** True when the element has text of its own, not just text in descendants. */
  function hasOwnText(el) {
    for (const node of el.childNodes) {
      if (node.nodeType === 3 && node.nodeValue.trim()) return true;
    }
    return false;
  }

  DTE.extractColors = { create, JND };
})();
