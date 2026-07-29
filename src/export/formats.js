/**
 * Export formats.
 *
 * Three outputs from one selection. The naming is shared across all three, so
 * `--color-blue-500` in the CSS, `color.blue-500` in the JSON and `Blue/500`
 * in Figma are the same token and can be reconciled by eye.
 *
 * Everything here is pure: it takes the scan result and a selection, and
 * returns strings. Nothing touches the network — there is nowhere for a
 * scanned page's data to go.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.formats) return;

  const { util, color } = DTE;

  /* -------------------------------------------------------------- naming */

  /** Hue families, by the centre of each band. */
  const HUES = [
    [0, 'red'], [25, 'orange'], [45, 'amber'], [58, 'yellow'], [85, 'lime'],
    [140, 'green'], [172, 'teal'], [190, 'cyan'], [215, 'blue'], [245, 'indigo'],
    [265, 'violet'], [285, 'purple'], [320, 'pink'], [345, 'rose'], [360, 'red'],
  ];

  function hueName(h) {
    let best = 'red';
    let bestD = Infinity;
    for (const [centre, name] of HUES) {
      const d = Math.min(Math.abs(h - centre), 360 - Math.abs(h - centre));
      if (d < bestD) {
        bestD = d;
        best = name;
      }
    }
    return best;
  }

  /** Lightness to the 50–950 step convention designers already read fluently. */
  function lightnessStep(l) {
    const STEPS = [
      [0.95, 50], [0.88, 100], [0.78, 200], [0.66, 300], [0.55, 400],
      [0.45, 500], [0.36, 600], [0.27, 700], [0.18, 800], [0.09, 900],
    ];
    for (const [min, step] of STEPS) if (l >= min) return step;
    return 950;
  }

  /**
   * Names every selected colour, resolving collisions by suffix.
   *
   * Two colours can legitimately land on the same family and step — that is
   * precisely the near-duplicate case — so the second one becomes `blue-500-2`
   * rather than silently overwriting the first in the exported file.
   */
  function nameColors(values) {
    const used = new Map();
    const out = new Map();

    for (const v of values) {
      const hsl = color.toHsl(v.rgba);
      // Pure white and pure black are their own tokens in every system worth
      // copying. Filing them as neutral-50 and neutral-950 alongside the
      // near-whites forces a suffix onto both and reads as a bug.
      const base = v.hex === '#FFFFFF' && v.alpha >= 0.999 ? 'white'
        : v.hex === '#000000' && v.alpha >= 0.999 ? 'black'
        : `${color.isNeutral(v.rgba) ? 'neutral' : hueName(hsl.h)}-${lightnessStep(hsl.l)}`;

      const n = (used.get(base) || 0) + 1;
      used.set(base, n);
      out.set(v.hexa, n === 1 ? base : `${base}-${n}`);
    }
    return out;
  }

  /** T-shirt sizes read better than shadow-1..shadow-7 at a glance. */
  const SHADOW_NAMES = ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl'];

  function nameShadows(shadows) {
    const out = new Map();
    shadows.forEach((s, i) => {
      const name = s.inset
        ? `inner${shadows.filter((o) => o.inset).length > 1 ? `-${i + 1}` : ''}`
        : SHADOW_NAMES[i] || `${i + 1}`;
      out.set(s.id, name);
    });
    return out;
  }

  function nameRadii(radii) {
    const out = new Map();
    for (const r of radii) {
      out.set(r.id, r.pill ? 'full' : util.slug(`${r.value}`));
    }
    return out;
  }

  /**
   * Spacing is named by its pixel value, not by its step number on the grid.
   *
   * Step numbers read beautifully — space-1, space-2, space-3 — right up to
   * the point where a page uses both 4px and 32px on an 8px grid. The half-step
   * has no step number, falls back to its value, and collides head-on with the
   * fourth step. A duplicate custom property does not error; it silently wins,
   * and the exported file is quietly wrong.
   *
   * Pixel names cannot collide, and --space-16 needs no lookup table to read.
   */
  function nameSpacing(values) {
    const out = new Map();
    for (const v of values) out.set(v.id, util.slug(`${v.value}`));
    return out;
  }

  /**
   * Everything selected, named once, in a shape the three writers share.
   */
  function build(result, selection) {
    const picked = (list) => list.filter((v) => selection.has(v.id));

    const colors = picked(result.colors.values);
    const type = picked(result.type.steps);
    const spacing = picked(result.spacing.values);
    const radii = picked(result.shape.radii);
    const shadows = picked(result.shape.shadows);

    return {
      site: result.meta.site,
      url: result.meta.url,
      title: result.meta.title,
      scannedAt: result.meta.scannedAt,
      colors,
      colorNames: nameColors(colors),
      type,
      families: result.type.families.filter((f) => !f.generic),
      spacing,
      spacingNames: nameSpacing(spacing),
      spacingBase: result.spacing.base,
      radii,
      radiusNames: nameRadii(radii),
      shadows,
      shadowNames: nameShadows(shadows),
      scale: result.type.scale,
    };
  }

  const count = (t) =>
    t.colors.length + t.type.length + t.spacing.length + t.radii.length + t.shadows.length;

  /* ----------------------------------------------------------------- CSS */

  function toCss(t) {
    const lines = [
      '/*',
      ` * Design tokens extracted from ${t.title || t.site}`,
      ` * ${t.url}`,
      ` * ${new Date(t.scannedAt).toISOString().slice(0, 10)}`,
      ' *',
      ' * Generated by Design Token Extractor. Values are read from the page as',
      ' * rendered, so they reflect what shipped rather than what was designed.',
      ' */',
      '',
      ':root {',
    ];

    const seen = new Set();
    const section = (title, body) => {
      if (!body.length) return;
      // A last line of defence: two tokens under one custom property name is a
      // silent overwrite, and the only symptom is a wrong value in someone
      // else's codebase weeks later.
      for (const line of body) {
        const name = line.match(/^\s*(--[\w-]+):/)?.[1];
        if (name && seen.has(name)) throw new Error(`duplicate CSS variable: ${name}`);
        if (name) seen.add(name);
      }
      lines.push(`  /* ${title} */`, ...body, '');
    };

    section('Colour', t.colors.map((c) => {
      const value = c.alpha < 0.999 ? color.toRgbString(c.rgba) : c.hex;
      return `  --color-${t.colorNames.get(c.hexa)}: ${value};`;
    }));

    section('Font family', t.families.map((f) => `  --font-${util.slug(f.name)}: ${f.stack};`));

    section('Font size', t.type.map((s) => `  --text-${s.key}: ${util.px(s.size)};`));

    section('Line height', t.type
      .filter((s) => s.lineHeightRatio)
      .map((s) => `  --leading-${s.key}: ${s.lineHeightRatio};`));

    section('Font weight', [...new Set(t.type.map((s) => s.weight))]
      .sort((a, b) => a - b)
      .map((w) => `  --weight-${util.slug(DTE.extractType.weightName(w))}: ${w};`));

    section(
      t.spacingBase?.confident ? `Spacing — ${t.spacingBase.value}px base` : 'Spacing',
      t.spacing.map((s) => `  --space-${t.spacingNames.get(s.id)}: ${util.px(s.value)};`),
    );

    section('Radius', t.radii.map((r) => `  --radius-${t.radiusNames.get(r.id)}: ${r.css};`));

    section('Shadow', t.shadows.map((s) => `  --shadow-${t.shadowNames.get(s.id)}: ${s.css};`));

    // The last section leaves a trailing blank line; drop it so the brace closes clean.
    if (lines[lines.length - 1] === '') lines.pop();
    lines.push('}', '');
    return lines.join('\n');
  }

  /* ---------------------------------------------------------------- JSON */

  /**
   * W3C Design Tokens Community Group format.
   *
   * Chosen over Style Dictionary's native shape or Tokens Studio's dialect
   * because it is the one format those tools are all converging on, so this
   * file stays readable to whatever the user already has.
   *
   * Dimensions are emitted as strings ("16px") rather than the newer
   * `{ value, unit }` object: every shipping tool reads the string form today,
   * and few read the object form yet.
   */
  function toJson(t) {
    const doc = {
      $description:
        `Design tokens extracted from ${t.url} on ` +
        `${new Date(t.scannedAt).toISOString().slice(0, 10)} by Design Token Extractor.`,
    };

    const group = (key, entries, extra) => {
      if (!Object.keys(entries).length) return;
      doc[key] = extra ? { ...extra, ...entries } : entries;
    };

    group('color', Object.fromEntries(t.colors.map((c) => [
      t.colorNames.get(c.hexa),
      {
        $type: 'color',
        $value: c.alpha < 0.999 ? c.hexa : c.hex,
        $description: describeUse(c.count, c.where),
      },
    ])));

    group('fontFamily', Object.fromEntries(t.families.map((f) => [
      util.slug(f.name),
      { $type: 'fontFamily', $value: f.name, $description: f.stack },
    ])));

    group('fontSize', Object.fromEntries(t.type.map((s) => [
      s.key, { $type: 'dimension', $value: util.px(s.size) },
    ])));

    group('fontWeight', Object.fromEntries(
      [...new Set(t.type.map((s) => s.weight))].sort((a, b) => a - b).map((w) => [
        util.slug(DTE.extractType.weightName(w)), { $type: 'fontWeight', $value: w },
      ]),
    ));

    group('lineHeight', Object.fromEntries(t.type.filter((s) => s.lineHeightRatio).map((s) => [
      s.key, { $type: 'number', $value: s.lineHeightRatio },
    ])));

    group('spacing', Object.fromEntries(t.spacing.map((s) => [
      t.spacingNames.get(s.id), { $type: 'dimension', $value: util.px(s.value) },
    ])), t.spacingBase?.confident
      ? { $description: `Inferred ${t.spacingBase.value}px base grid.` }
      : null);

    group('borderRadius', Object.fromEntries(t.radii.map((r) => [
      t.radiusNames.get(r.id), { $type: 'dimension', $value: r.css },
    ])));

    group('shadow', Object.fromEntries(t.shadows.map((s) => [
      t.shadowNames.get(s.id),
      {
        $type: 'shadow',
        // A stacked shadow is an array of layers in DTCG, which is exactly how
        // it is used and how it must be re-applied.
        $value: s.layers.map((l) => ({
          color: l.color,
          offsetX: util.px(l.x),
          offsetY: util.px(l.y),
          blur: util.px(l.blur),
          spread: util.px(l.spread),
          inset: l.inset || undefined,
        })),
      },
    ])));

    // Composite type styles: the whole point of a type scale is that size,
    // weight and leading travel together.
    group('typography', Object.fromEntries(t.type.map((s) => [
      s.key,
      {
        $type: 'typography',
        $value: {
          fontFamily: s.family,
          fontSize: util.px(s.size),
          fontWeight: s.weight,
          lineHeight: s.lineHeightRatio ?? 'normal',
          letterSpacing: util.px(s.tracking),
        },
        $description: s.name,
      },
    ])));

    return `${JSON.stringify(doc, null, 2)}\n`;
  }

  /* --------------------------------------------------------------- Figma */

  /** Figma paints are 0–1 floats, not 0–255 bytes. */
  const figmaRgb = (c) => ({
    r: util.round(c.r / 255, 4),
    g: util.round(c.g / 255, 4),
    b: util.round(c.b / 255, 4),
  });

  const TEXT_CASE = {
    uppercase: 'UPPER',
    lowercase: 'LOWER',
    capitalize: 'TITLE',
  };

  /**
   * A single file shaped like Figma's own styles model.
   *
   * Deliberately not a second "flat" variant. Figma has exactly one shape for
   * each of these three things, `/` in a style name is already how Figma
   * groups, and offering a choice would be asking the user to make a decision
   * that has one right answer.
   */
  function toFigma(t) {
    const title = (s) => s.replace(/(^|[\s-])([a-z])/g, (_, p, c) => p + c.toUpperCase());

    const doc = {
      name: t.title || t.site,
      source: t.url,
      generatedAt: new Date(t.scannedAt).toISOString(),
      generator: 'Design Token Extractor',
      note:
        'Style names use "/" to nest, matching how Figma groups styles. Colours are ' +
        'SOLID paints with 0-1 channels; effects match Figma\'s DropShadowEffect shape.',

      colorStyles: t.colors.map((c) => {
        const name = t.colorNames.get(c.hexa);
        const [family, ...rest] = name.split('-');
        // "white" has no step to nest under; grouping it as White/500 would
        // invent a rung on a ladder that does not exist.
        return {
          name: rest.length ? `${title(family)}/${rest.join('-')}` : title(family),
          description: describeUse(c.count, c.where),
          paint: {
            type: 'SOLID',
            color: figmaRgb(c.rgba),
            opacity: util.round(c.alpha, 4),
          },
          hex: c.hex,
        };
      }),

      textStyles: t.type.map((s) => ({
        name: `${title(s.name.replace(/\s+\d+$/, ''))}/${s.name}`,
        description: `Used ${util.plural(s.count, 'time')} on the page.`,
        fontName: { family: s.family, style: s.italic ? `${s.weightName} Italic` : s.weightName },
        fontSize: s.size,
        fontWeight: s.weight,
        lineHeight: s.lineHeight
          ? { unit: 'PIXELS', value: s.lineHeight }
          : { unit: 'AUTO' },
        letterSpacing: { unit: 'PIXELS', value: s.tracking },
        textCase: TEXT_CASE[s.transform] || 'ORIGINAL',
        textDecoration: 'NONE',
      })),

      effectStyles: t.shadows.map((s) => ({
        name: `Shadow/${t.shadowNames.get(s.id)}`,
        description: `Used ${util.plural(s.count, 'time')} on the page.`,
        effects: s.layers.map((l) => ({
          type: l.inset ? 'INNER_SHADOW' : 'DROP_SHADOW',
          color: l.rgba
            ? { ...figmaRgb(l.rgba), a: util.round(l.alpha, 4) }
            : { r: 0, g: 0, b: 0, a: 0.25 },
          offset: { x: l.x, y: l.y },
          radius: l.blur,
          spread: l.spread,
          visible: true,
          blendMode: 'NORMAL',
        })),
      })),

      // Not a Figma styles concept, but the numbers a designer needs beside
      // them when rebuilding the system, so they travel in the same file.
      spacing: {
        base: t.spacingBase?.confident ? t.spacingBase.value : null,
        values: t.spacing.map((s) => ({ name: t.spacingNames.get(s.id), value: s.value })),
      },
      cornerRadius: t.radii.map((r) => ({
        name: t.radiusNames.get(r.id),
        value: r.unit === '%' ? null : r.value,
        css: r.css,
      })),
    };

    return `${JSON.stringify(doc, null, 2)}\n`;
  }

  /* --------------------------------------------------------------- shared */

  function describeUse(count, where) {
    const places = (where || []).map((w) => w.label).slice(0, 3).join(', ');
    return places
      ? `Used ${util.plural(count, 'time')} — ${places}.`
      : `Used ${util.plural(count, 'time')}.`;
  }

  const FILES = {
    css: { ext: 'css', mime: 'text/css', label: 'CSS variables', write: toCss },
    json: { ext: 'json', mime: 'application/json', label: 'JSON tokens', write: toJson },
    figma: { ext: 'figma.json', mime: 'application/json', label: 'Figma styles', write: toFigma },
  };

  function render(format, result, selection) {
    const spec = FILES[format];
    if (!spec) throw new Error(`unknown format: ${format}`);
    const tokens = build(result, selection);
    return {
      text: spec.write(tokens),
      filename: `${result.meta.site}-tokens.${spec.ext}`,
      mime: spec.mime,
      label: spec.label,
      count: count(tokens),
    };
  }

  DTE.formats = {
    build, render, FILES,
    nameColors, nameShadows, nameRadii, nameSpacing,
    lightnessStep, hueName, count,
  };
})();
