/**
 * The panel.
 *
 * Structured as a specimen sheet rather than a report: every value is rendered
 * as the thing it is — a swatch at a size you can judge, a type step set in its
 * own style, a spacing bar at true scale, a shadow on the page's own
 * background — and the numbers sit underneath as confirmation rather than as
 * the primary content.
 *
 * Page-derived strings (class names, font families) are only ever set with
 * textContent, so a scanned page cannot inject markup into the tool reading it.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.Panel) return;

  const { util, color, icons, formats } = DTE;

  /* --------------------------------------------------------- DOM helpers */

  /**
   * Icon markup is authored in icons.js and never contains page content, but
   * assigning it with innerHTML still trips extension-store linters — and a
   * warning a human has to adjudicate is a slower review for no benefit.
   * Parsing once and cloning is safer, faster and silent.
   */
  const svgCache = new Map();
  function svgNode(markup) {
    let parsed = svgCache.get(markup);
    if (!parsed) {
      parsed = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
      svgCache.set(markup, parsed);
    }
    return document.importNode(parsed, true);
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'svg') node.replaceChildren(svgNode(v));
      else if (k === 'style') node.style.cssText = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
      else if (k === 'data') for (const [d, dv] of Object.entries(v)) node.dataset[d] = dv;
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  /* ------------------------------------------------------------- sections */

  const SECTIONS = [
    { key: 'colors', label: 'Colour', icon: 'palette' },
    { key: 'type', label: 'Typography', icon: 'type' },
    { key: 'spacing', label: 'Spacing', icon: 'spacing' },
    { key: 'radii', label: 'Corner radius', icon: 'corner' },
    { key: 'shadows', label: 'Shadows', icon: 'shadow' },
  ];

  /** The selection tick every non-swatch control carries, so "included" reads
   *  the same way in every section. */
  const rowTick = () =>
    el('span', { class: 'dte-row-tick', 'aria-hidden': 'true', svg: icons.check(11) });

  /** Beyond this the grid is truncated with an explicit way to see the rest. */
  const COLOR_PREVIEW = 48;

  /** Specimens above this are drawn smaller, with the true size printed. */
  const SPECIMEN_CAP = 34;

  class Panel {
    constructor(host, root, handlers) {
      this.host = host;
      this.handlers = handlers;
      this.state = {
        result: null,
        selection: new Set(),
        scanning: true,
        showAllColors: false,
        activeSwatch: 0,
        sheet: false,
      };
      this.sectionBodies = new Map();
      this.stepNodes = new Map();
      this._build(root);
    }

    /* --------------------------------------------------------------- build */

    _build(root) {
      this.el = el('div', {
        class: 'dte-panel',
        role: 'dialog',
        'aria-modal': 'false',
        'aria-label': 'Design tokens on this page',
        tabindex: '-1',
        data: { state: 'closed', sheet: 'false' },
      });

      this.themeBtn = el('button', {
        type: 'button', class: 'dte-icon-btn',
        on: { click: () => this.handlers.onCycleTheme() },
      });

      this.siteLabel = el('div', { class: 'dte-site', text: '' });

      const head = el('div', { class: 'dte-head' },
        el('div', { class: 'dte-brand' },
          el('span', { class: 'dte-mark', svg: icons.mark(20) }),
          el('div', { class: 'dte-titles' },
            el('div', { class: 'dte-title', text: 'Design tokens' }),
            this.siteLabel)),
        el('div', { class: 'dte-head-actions' },
          this.themeBtn,
          el('button', {
            type: 'button', class: 'dte-icon-btn',
            title: 'Move panel to the other side',
            'aria-label': 'Move panel to the other side',
            svg: icons.dock(15),
            on: { click: () => this.handlers.onFlipSide() },
          }),
          el('button', {
            type: 'button', class: 'dte-icon-btn',
            title: 'Scan again',
            'aria-label': 'Scan this page again',
            svg: icons.refresh(14),
            on: { click: () => this.handlers.onRescan() },
          }),
          el('button', {
            type: 'button', class: 'dte-icon-btn',
            title: 'Close (Esc)',
            'aria-label': 'Close',
            svg: icons.close(16),
            on: { click: () => this.handlers.onClose() },
          })));

      this.body = el('div', { class: 'dte-body', tabindex: '-1' });

      this.footCount = el('div', { class: 'dte-foot-count' });
      this.copyBtn = el('button', {
        type: 'button', class: 'dte-btn',
        title: 'Copy CSS variables to the clipboard',
        on: { click: (e) => this._copy(e.currentTarget) },
      }, el('span', { svg: icons.copy(13), 'aria-hidden': 'true' }), 'Copy CSS');

      this.exportBtn = el('button', {
        type: 'button', class: 'dte-btn dte-btn--primary',
        on: { click: () => this.openSheet() },
      }, el('span', { svg: icons.download(13), 'aria-hidden': 'true' }), 'Export');

      const foot = el('div', { class: 'dte-foot' },
        this.footCount,
        el('div', { class: 'dte-foot-actions' }, this.copyBtn, this.exportBtn));

      this.sheet = el('div', {
        class: 'dte-sheet', role: 'group', 'aria-label': 'Export format',
      });
      const scrim = el('div', {
        class: 'dte-sheet-scrim', on: { click: () => this.closeSheet() },
      });

      this.live = el('div', {
        role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true',
        style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);',
      });

      this.el.append(head, this.body, foot, scrim, this.sheet, this.live);
      root.appendChild(this.el);

      this.el.addEventListener('keydown', (e) => this._onKeydown(e));
      this._syncTheme('system');
      this._renderFoot();
    }

    /* ----------------------------------------------------------- lifecycle */

    open() {
      this.el.dataset.state = 'open';
      requestAnimationFrame(() => this.el.focus({ preventScroll: true }));
    }

    close() {
      this.closeSheet();
      this.el.dataset.state = 'closed';
    }

    setSite(meta) {
      this.siteLabel.textContent = meta.site;
      this.siteLabel.title = meta.url;
    }

    setTheme(mode) { this._syncTheme(mode); }

    _syncTheme(mode) {
      const next = { system: 'light', light: 'dark', dark: 'system' }[mode];
      this.themeBtn.replaceChildren(
        svgNode({ system: icons.auto(15), light: icons.sun(15), dark: icons.moon(15) }[mode]));
      const label = `Theme: ${mode === 'system' ? 'follows your system' : mode}. Switch to ${next}.`;
      this.themeBtn.setAttribute('aria-label', label);
      this.themeBtn.setAttribute('title', label);
    }

    _announce(message) { this.live.textContent = message; }

    _onKeydown(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (this.state.sheet) this.closeSheet();
        else this.handlers.onClose();
      }
    }

    /* ------------------------------------------------------------ scanning */

    /**
     * The scan screen and the results screen are the same screen.
     *
     * Every section is laid out immediately at its final size, holding a
     * skeleton, and each one is replaced in place as its analysis lands. The
     * reveal is progressive and the layout never jumps — which a spinner
     * followed by a wall of content cannot manage.
     */
    startScan(total) {
      this.state.scanning = true;
      this.state.result = null;
      this.state.selection = new Set();
      this.sectionBodies.clear();
      this.stepNodes.clear();

      this.progressRing = el('span', { class: 'dte-step-icon' });
      this.scanTitle = el('div', { class: 'dte-scan-title', text: 'Reading this page' });
      this.scanSub = el('div', {
        class: 'dte-scan-sub',
        text: `${util.plural(total, 'element')} to inspect`,
      });

      const steps = el('div', { class: 'dte-steps' });
      for (const s of SECTIONS) {
        const icon = el('span', { class: 'dte-step-icon' }, el('span', { class: 'dte-pending' }));
        const count = el('span', { class: 'dte-step-count', text: '' });
        const node = el('div', { class: 'dte-step', data: { state: 'pending' } },
          icon, el('span', { text: s.label }), count);
        node._icon = icon;
        node._count = count;
        this.stepNodes.set(s.key, node);
        steps.append(node);
      }

      const scan = el('div', { class: 'dte-scan' },
        el('div', { class: 'dte-scan-head' }, this.scanTitle, this.scanSub),
        steps);

      this.scanBlock = scan;
      this.body.replaceChildren(scan);
      this._renderFoot();
      this._announce('Scanning this page for design tokens.');
    }

    setProgress(fraction, done, total) {
      if (!this.scanSub) return;
      const pct = Math.round(fraction * 100);
      this.scanSub.textContent =
        `${util.commas(done)} of ${util.commas(total)} elements · ${pct}%`;
    }

    /** A section's analysis has finished: swap its step, then reveal it. */
    stepDone(key, summary) {
      const node = this.stepNodes.get(key);
      if (!node) return;
      node.dataset.state = 'done';
      node._icon.replaceChildren(svgNode(icons.check(13)));
      node._count.textContent = summary;
    }

    stepActive(key) {
      const node = this.stepNodes.get(key);
      if (!node) return;
      node.dataset.state = 'active';
      const spinner = svgNode(icons.ring(0.25, 15));
      spinner.classList.add('dte-spin');
      node._icon.replaceChildren(spinner);
    }

    /* ------------------------------------------------------------- results */

    /**
     * Sections arrive one at a time, in place.
     *
     * The scan block sits above them and shrinks as its steps complete, so the
     * panel is never blank and never jumps: colour lands while typography is
     * still being worked out, and the footer count climbs as each section
     * appears. A spinner followed by a wall of content would take the same
     * time and tell the user nothing while it did.
     */
    beginResults(result) {
      this.state.result = result;
      this.state.selection = new Set();
      this.state.showAllColors = false;
      this.state.activeSwatch = 0;
      this.state.bare = false;
      this._bulkControls = [];

      this.sections = el('div', { class: 'dte-sections' });
      this.body.append(this.sections);
    }

    /** Build one section from whatever of the result is ready, and reveal it. */
    revealSection(key) {
      const r = this.state.result;

      // Select first, build second. The controls read their pressed state at
      // build time, so populating the selection afterwards rendered every
      // swatch, row and tile in its *excluded* style — drained of colour and
      // ticked off — while the footer correctly reported all of them selected.
      for (const v of sectionValues(r, key)) this.state.selection.add(v.id);

      this.sections.append({
        colors: () => this._colorSection(r.colors),
        type: () => this._typeSection(r.type),
        spacing: () => this._spacingSection(r.spacing),
        radii: () => this._radiusSection(r.shape),
        shadows: () => this._shadowSection(r.shape, r),
      }[key]());

      this._renderFoot();
    }

    /** Everything is in: retire the scan block and settle the final state. */
    finishResults(result) {
      this.state.scanning = false;
      this.state.result = result;
      this.state.bare = isBare(result);

      if (this.state.bare) {
        // Nothing is listed, so nothing can be selected. Offering an export
        // here would produce a file with two values in it and imply the panel
        // had found a system it plainly had not.
        this.state.selection = new Set();
        this.body.replaceChildren(this._bare(result));
      } else if (this.scanBlock?.isConnected) {
        this.scanBlock.remove();
      }
      this.scanBlock = null;

      this._renderFoot();

      const n = this.state.selection.size;
      this._announce(this.state.bare
        ? 'Scan complete. This page has almost no styling to extract.'
        : `Scan complete. ${util.plural(n, 'token')} found. ` +
          'Use Export to save them as CSS, JSON or Figma styles.');
    }

    /**
     * The whole result at once. Used when re-rendering an existing scan, and
     * built from the same three calls so the incremental path and this one can
     * never drift apart.
     */
    setResult(result) {
      this.body.replaceChildren();
      this.beginResults(result);
      for (const s of SECTIONS) {
        if (!isBare(result)) this.revealSection(s.key);
      }
      this.finishResults(result);
    }

    /** A shell every section shares, so the rhythm never varies. */
    _section(label, count, body, actions) {
      const head = el('div', { class: 'dte-sec-head' },
        el('h2', { class: 'dte-sec-label', text: label }),
        count !== null ? el('span', { class: 'dte-sec-count', text: String(count) }) : null);
      if (actions) head.append(el('div', { class: 'dte-sec-actions' }, actions));

      return el('section', {
        class: 'dte-section', data: { enter: 'true' }, 'aria-label': label,
      }, head, body);
    }

    /** Select-all / select-none for one section, which is the whole control. */
    _bulk(items) {
      const ids = items.map((i) => i.id);
      const toggle = el('button', { type: 'button', class: 'dte-link' });
      const sync = () => {
        const on = ids.filter((id) => this.state.selection.has(id)).length;
        toggle.textContent = on === ids.length ? 'Clear all' : 'Select all';
      };
      toggle.addEventListener('click', () => {
        const on = ids.filter((id) => this.state.selection.has(id)).length;
        for (const id of ids) {
          if (on === ids.length) this.state.selection.delete(id);
          else this.state.selection.add(id);
        }
        this._syncSelection();
        sync();
      });
      sync();
      toggle._sync = sync;
      this._bulkControls.push(toggle);
      return toggle;
    }

    /* -------------------------------------------------------------- colour */

    _colorSection(colors) {
      if (!colors.total) {
        return this._section('Colour', null,
          el('p', { class: 'dte-sec-empty', text: 'No colours found on this page.' }));
      }

      const shown = this.state.showAllColors
        ? colors.values
        : colors.values.slice(0, COLOR_PREVIEW);

      const grid = el('div', {
        class: 'dte-swatches', role: 'group', 'aria-label': 'Colour swatches',
      });

      const inspector = el('div', { class: 'dte-detail' });
      const showDetail = (v) => inspector.replaceChildren(...this._colorDetail(v));

      shown.forEach((v, i) => {
        const selected = this.state.selection.has(v.id);
        // The tick has to be legible on this colour specifically, so it is
        // drawn in whichever of black or white contrasts with it — composited
        // over white first, since a translucent chip sits on the checkerboard.
        const flat = color.over(v.rgba, { r: 255, g: 255, b: 255 });
        const tickBg = color.toHex(color.readableInk(flat));
        const tickInk = tickBg === '#000000' ? '#FFFFFF' : '#000000';

        const btn = el('button', {
          type: 'button',
          class: 'dte-swatch',
          'aria-pressed': String(selected),
          'aria-label': `${v.hexa}, ${v.primaryRole.toLowerCase()}, used ${v.count} times`,
          tabindex: i === 0 ? '0' : '-1',
          data: { id: v.id, index: String(i) },
          on: {
            click: () => this._toggle(v.id, btn),
            mouseenter: () => showDetail(v),
            focus: () => { showDetail(v); this.state.activeSwatch = i; },
            keydown: (e) => this._swatchKeys(e, grid),
          },
        },
          el('span', { class: 'dte-swatch-fill', style: `background:${v.hexa}` }),
          // A 6%-alpha shadow colour is almost pure checkerboard, which reads
          // as a rendering fault rather than as a value. The figure says what
          // it is.
          v.alpha < 0.9
            ? el('span', { class: 'dte-swatch-alpha', text: `${Math.round(v.alpha * 100)}%` })
            : null,
          el('span', {
            class: 'dte-swatch-tick',
            style: `background:${tickBg};color:${tickInk}`,
            svg: icons.check(10),
          }));

        grid.append(btn);
      });

      showDetail(colors.byUsage[0]);

      const body = el('div', {}, grid, inspector);

      if (!this.state.showAllColors && colors.total > COLOR_PREVIEW) {
        body.append(el('p', { class: 'dte-note', style: 'margin:12px 0 0' },
          `Showing the ${COLOR_PREVIEW} most representative of ${colors.total}. `,
          el('button', {
            type: 'button', class: 'dte-link',
            text: 'Show all',
            on: {
              click: () => {
                this.state.showAllColors = true;
                this._rerender();
              },
            },
          })));
      }

      // The near-duplicate finding: not a warning, an observation, and for
      // anyone auditing a system it is the most useful thing on the screen.
      if (colors.clusters.length) {
        const total = colors.clusters.reduce((n, c) => n + c.members.length, 0);
        body.append(el('div', { class: 'dte-insight' },
          el('span', { svg: icons.info(13), 'aria-hidden': 'true' }),
          el('div', {},
            el('b', { text: `${total} colours sit in ${colors.clusters.length} near-identical ` +
              `${colors.clusters.length === 1 ? 'group' : 'groups'}.` }),
            ' Differences this small are invisible on screen, and usually mean one value drifted. ',
            el('button', {
              type: 'button', class: 'dte-link',
              text: 'Keep one from each',
              on: { click: () => this._collapseClusters(colors.clusters) },
            }))));
      }

      return this._section('Colour', colors.total, body, this._bulk(colors.values));
    }

    _colorDetail(v) {
      const roles = v.roles.map((r) =>
        el('span', { class: 'dte-tag', text: `${r.label} · ${util.commas(r.count)}` }));
      const where = v.where.slice(0, 3).map((w) => el('span', { class: 'dte-tag', text: w.label }));

      return [
        el('div', { class: 'dte-detail-top' },
          el('span', { class: 'dte-detail-chip', style: `background:${v.hexa}` }),
          el('div', { class: 'dte-detail-values' },
            el('span', { class: 'dte-mono-lg', text: v.alpha < 0.999 ? v.hexa : v.hex }),
            el('span', {
              class: 'dte-detail-sub',
              text: `${color.toRgbString(v.rgba)} · ${util.plural(v.count, 'use')}`,
            }))),
        el('div', { class: 'dte-tags' }, roles, where),
      ];
    }

    /** Arrow-key movement across the grid, with one tab stop for the whole set. */
    _swatchKeys(e, grid) {
      // Read the stride off the rendered grid rather than hard-coding it, so
      // changing the column count in CSS can never desynchronise the keyboard.
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 6;
      const KEYS = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols };
      const step = KEYS[e.key];
      if (step === undefined) return;
      e.preventDefault();

      const buttons = [...grid.querySelectorAll('.dte-swatch')];
      const next = Math.max(0, Math.min(buttons.length - 1, this.state.activeSwatch + step));
      for (const b of buttons) b.tabIndex = -1;
      buttons[next].tabIndex = 0;
      buttons[next].focus();
      this.state.activeSwatch = next;
    }

    _collapseClusters(clusters) {
      let removed = 0;
      for (const c of clusters) {
        for (const m of c.members) {
          if (m.hexa === c.keep.hexa) continue;
          if (this.state.selection.delete(m.id)) removed++;
        }
      }
      this._syncSelection();
      this._announce(`${util.plural(removed, 'near-duplicate colour')} deselected.`);
    }

    /* ---------------------------------------------------------- typography */

    _typeSection(type) {
      if (!type.total) {
        return this._section('Typography', null,
          el('p', { class: 'dte-sec-empty', text: 'No text found on this page.' }));
      }

      const body = el('div', {});

      // Families first: which typefaces, and whether they actually loaded.
      const families = type.families.filter((f) => !f.generic).slice(0, 4);
      if (families.length) {
        const list = el('div', { style: 'margin-bottom:14px' });
        for (const f of families) {
          list.append(el('div', { class: 'dte-family' },
            el('span', {
              class: 'dte-family-name',
              style: `font-family:${cssFamily(f.stack)}`,
              text: f.name,
            }),
            f.available ? null : el('span', { class: 'dte-warn', text: 'not loading' }),
            el('span', {
              class: 'dte-family-meta',
              text: `${f.sizeCount} ${f.sizeCount === 1 ? 'size' : 'sizes'}`,
            })));
        }
        body.append(list);
      }

      if (type.families.some((f) => !f.generic && !f.available)) {
        body.append(el('p', { class: 'dte-note' },
          'A typeface marked ',
          el('b', { text: 'not loading' }),
          ' is not reaching this browser, so the specimens below are the ' +
          'fallback rather than the intended type.'));
      }

      const rows = el('div', { class: 'dte-type-rows' });
      for (const step of type.steps) {
        const capped = Math.min(step.size, SPECIMEN_CAP);
        const selected = this.state.selection.has(step.id);

        // Numeric weight throughout: mixing "Bold" with "650" for the
        // non-standard values made two facts of the same kind look different.
        // The names come back in the exports, where Figma needs them.
        const meta = [
          `${util.round(step.size, 1)}px`,
          `${step.weight}`,
          step.lineHeightRatio ? `${step.lineHeightRatio}` : 'auto',
          step.tracking ? `${step.tracking > 0 ? '+' : ''}${step.tracking}px` : null,
        ].filter(Boolean);

        const metaRow = el('span', { class: 'dte-type-meta' });
        meta.forEach((m, i) => {
          if (i) metaRow.append(el('span', { class: 'dte-dot', 'aria-hidden': 'true' }));
          metaRow.append(el('span', { text: m }));
        });
        if (step.size > SPECIMEN_CAP) {
          metaRow.append(el('span', { class: 'dte-dot', 'aria-hidden': 'true' }));
          metaRow.append(el('span', { class: 'dte-scaled', text: 'shown smaller' }));
        }

        const btn = el('button', {
          type: 'button',
          class: 'dte-type-row',
          'aria-pressed': String(selected),
          'aria-label': `${step.name}, ${util.round(step.size, 1)} pixels, ${step.weightName}`,
          data: { id: step.id },
          on: { click: () => this._toggle(step.id, btn) },
        },
          // The specimen is the step's own name, set in the step's own style.
          el('span', {
            class: 'dte-specimen',
            style: `font-family:${cssFamily(step.family)};font-size:${capped}px;` +
              `font-weight:${step.weight};line-height:1.2;` +
              `letter-spacing:${util.px(step.tracking * (capped / step.size))};` +
              `font-style:${step.italic ? 'italic' : 'normal'}`,
            text: step.name,
          }),
          metaRow,
          rowTick());

        rows.append(btn);
      }
      body.append(rows);

      if (type.scale) {
        const s = type.scale;
        body.append(el('div', { class: 'dte-insight' },
          el('span', { svg: icons.info(13), 'aria-hidden': 'true' }),
          el('div', {}, ...(s.confident
            ? [
                'Sizes step by roughly ',
                el('b', { text: `${s.ratio}×` }),
                s.named ? ` — a ${s.named.name} scale.` : ' throughout.',
              ]
            : [
                'These sizes do not hold to a single ratio (about ',
                el('b', { text: `${s.ratio}×` }),
                `, ${Math.round(s.consistency * 100)}% consistent), so treat the scale as ` +
                'observed rather than intended.',
              ]))));
      }

      return this._section('Typography', type.total, body, this._bulk(type.steps));
    }

    /* ------------------------------------------------------------- spacing */

    _spacingSection(spacing) {
      if (!spacing.total) {
        return this._section('Spacing', null,
          el('p', { class: 'dte-sec-empty', text: 'No spacing values found.' }));
      }

      const body = el('div', {});
      const base = spacing.base;

      if (base) {
        body.append(el('p', { class: 'dte-note' }, ...(base.confident
          ? [
              el('b', { text: `${base.value}px base grid` }),
              ` — ${Math.round(base.coverage * 100)}% of spacing values are multiples of it.`,
            ]
          : [
              'No consistent grid. ',
              `The closest fit is ${base.value}px, matching only ` +
              `${Math.round(base.coverage * 100)}% of values.`,
            ])));
      }

      // The widest value sets the scale for every bar, so the bars are
      // proportional to each other and the rhythm is legible at a glance.
      const max = Math.max(...spacing.values.map((v) => v.value));
      const rows = el('div', { class: 'dte-space-rows' });

      const GRID_LABEL = { on: '', half: ', a half-step', off: ', off the grid' };

      for (const v of spacing.values) {
        const selected = this.state.selection.has(v.id);
        const width = Math.max(2, (v.value / max) * 100);

        const btn = el('button', {
          type: 'button',
          class: 'dte-space-row',
          'aria-pressed': String(selected),
          'aria-label':
            `${v.value} pixels, used ${v.count} times${GRID_LABEL[v.grid] || ''}`,
          data: { id: v.id, grid: v.grid || 'on' },
          on: { click: () => this._toggle(v.id, btn) },
        },
          el('span', { class: 'dte-space-value', text: `${util.round(v.value, 1)}` }),
          el('span', { class: 'dte-space-track' },
            el('span', { class: 'dte-space-bar', style: `width:${width}%` })),
          rowTick());

        rows.append(btn);
      }
      body.append(rows);

      if (base?.confident && (spacing.outliers.length || spacing.halfSteps?.length)) {
        const parts = [];
        if (spacing.halfSteps?.length) {
          parts.push(el('b', { text: `${spacing.halfSteps.length} half-steps` }),
            ` (${base.value / 2}px multiples, drawn lighter)`);
        }
        if (spacing.outliers.length) {
          if (parts.length) parts.push(' and ');
          parts.push(el('b', {
            text: `${spacing.outliers.length} off-grid ` +
              `${spacing.outliers.length === 1 ? 'value' : 'values'}`,
          }), ' (outlined)');
        }
        parts.push('. Half-steps are usually part of the system; the off-grid ones usually are not.');
        body.append(el('div', { class: 'dte-insight' },
          el('span', { svg: icons.info(13), 'aria-hidden': 'true' }),
          el('div', {}, ...parts)));
      }

      return this._section('Spacing', spacing.total, body, this._bulk(spacing.values));
    }

    /* -------------------------------------------------------------- radius */

    _radiusSection(shape) {
      if (!shape.totalRadii) {
        return this._section('Corner radius', null,
          el('p', { class: 'dte-sec-empty', text: 'Every corner on this page is square.' }));
      }

      const tiles = el('div', { class: 'dte-tiles' });
      for (const r of shape.radii) {
        const selected = this.state.selection.has(r.id);
        // Clamped for the preview: a 9999px pill radius on a 46px tile is the
        // same shape as a 23px one, and drawing it literally shows nothing.
        const preview = r.unit === '%' ? `${Math.min(r.value, 50)}%` : `${Math.min(r.value, 22)}px`;

        const btn = el('button', {
          type: 'button',
          class: 'dte-tile',
          'aria-pressed': String(selected),
          'aria-label': `Radius ${r.css}, used ${r.count} times`,
          data: { id: r.id },
          on: { click: () => this._toggle(r.id, btn) },
        },
          el('span', { class: 'dte-radius-demo', style: `border-top-left-radius:${preview}` }),
          el('span', { class: 'dte-tile-label', text: r.pill ? 'full' : r.css }),
          rowTick());

        tiles.append(btn);
      }

      return this._section('Corner radius', shape.totalRadii, tiles, this._bulk(shape.radii));
    }

    /* -------------------------------------------------------------- shadow */

    _shadowSection(shape, result) {
      if (!shape.totalShadows) {
        return this._section('Shadows', null,
          el('p', { class: 'dte-sec-empty', text: 'This page uses no shadows.' }));
      }

      // A shadow tuned for a white page is invisible on a dark panel. Painting
      // the previews on the page's own dominant background is the only way to
      // show them as they actually are.
      const stage = result.meta.pageBackground || '#FFFFFF';
      const stageInk = color.toHex(color.readableInk(color.parse(stage) || { r: 255, g: 255, b: 255 }));

      // Named exactly as the export names them, so the row a designer picked
      // and the --shadow-md in the file they open are recognisably the same.
      const names = formats.nameShadows(shape.shadows);

      // Rows rather than tiles. A preview tells you how a shadow feels; the
      // numbers tell you how to rebuild it, and needing to click each one to
      // read four values is friction for no reason.
      const rows = el('div', { class: 'dte-shadow-rows' });

      for (const s of shape.shadows) {
        const selected = this.state.selection.has(s.id);

        const specs = el('div', { class: 'dte-shadow-specs' });
        for (const layer of s.layers) {
          const parts = [
            ['x', util.round(layer.x, 1)],
            ['y', util.round(layer.y, 1)],
            ['blur', util.round(layer.blur, 1)],
          ];
          if (layer.spread) parts.push(['spread', util.round(layer.spread, 1)]);

          const line = el('div', { class: 'dte-shadow-line' });
          for (const [label, value] of parts) {
            line.append(el('span', { class: 'dte-spec' },
              el('span', { class: 'dte-spec-key', text: label }),
              el('span', { class: 'dte-spec-val', text: String(value) })));
          }
          line.append(el('span', { class: 'dte-spec dte-spec--colour' },
            el('span', {
              class: 'dte-spec-chip',
              style: `background:${layer.rgba ? color.toHexA(layer.rgba) : 'currentColor'}`,
            }),
            el('span', {
              class: 'dte-spec-val',
              text: layer.rgba
                ? `${color.toHex(layer.rgba)} ${Math.round((layer.alpha ?? 1) * 100)}%`
                : 'currentColor',
            })));
          if (layer.inset) line.append(el('span', { class: 'dte-tag', text: 'inset' }));
          specs.append(line);
        }

        const btn = el('button', {
          type: 'button',
          class: 'dte-shadow-row',
          'aria-pressed': String(selected),
          'aria-label': `Shadow ${names.get(s.id)}: ${s.css}. Used ${s.count} times.`,
          data: { id: s.id },
          on: { click: () => this._toggle(s.id, btn) },
        },
          el('span', { class: 'dte-shadow-stage', style: `background:${stage}` },
            el('span', {
              class: 'dte-shadow-demo',
              style: `background:${stage};box-shadow:${s.css};` +
                `outline:0.5px solid ${stageInk}1A`,
            })),
          el('span', { class: 'dte-shadow-body' },
            el('span', { class: 'dte-shadow-name' },
              el('b', { text: names.get(s.id) }),
              s.layers.length > 1
                ? el('span', { class: 'dte-tag', text: `${s.layers.length} layers` })
                : null),
            specs),
          rowTick());

        rows.append(btn);
      }

      const body = el('div', {}, rows,
        el('p', { class: 'dte-note', style: 'margin:12px 0 0' },
          'Previewed on ',
          el('b', { text: stage }),
          ", the page's own background, so each shadow reads as it does in place."));

      return this._section('Shadows', shape.totalShadows, body, this._bulk(shape.shadows));
    }

    /* ----------------------------------------------------------- selection */

    _toggle(id, node) {
      if (this.state.selection.has(id)) this.state.selection.delete(id);
      else this.state.selection.add(id);
      node.setAttribute('aria-pressed', String(this.state.selection.has(id)));
      this._renderFoot();
      for (const b of this._bulkControls || []) b._sync();
    }

    /** Push selection state back onto every control after a bulk change. */
    _syncSelection() {
      for (const node of this.body.querySelectorAll('[data-id]')) {
        node.setAttribute('aria-pressed', String(this.state.selection.has(node.dataset.id)));
      }
      for (const b of this._bulkControls || []) b._sync();
      this._renderFoot();
    }

    _rerender() {
      // setResult rebuilds the selection from scratch, so carry the user's
      // choices across it rather than quietly discarding them.
      const keep = new Set(this.state.selection);
      this.setResult(this.state.result);
      this.state.selection = keep;
      this._syncSelection();
    }

    _renderFoot() {
      const n = this.state.selection.size;
      const total = this.state.result ? totalTokens(this.state.result) : 0;

      this.footCount.replaceChildren(
        this.state.scanning
          ? document.createTextNode('Scanning…')
          : this.state.bare
            ? document.createTextNode('Nothing worth exporting')
            : el('span', {}, el('b', { text: util.commas(n) }), ` of ${util.commas(total)} selected`),
      );

      const ready = !this.state.scanning && !this.state.bare && n > 0;
      this.exportBtn.disabled = !ready;
      this.copyBtn.disabled = !ready;
    }

    /* -------------------------------------------------------------- export */

    openSheet() {
      if (this.exportBtn.disabled) return;
      this.state.sheet = true;
      this.el.dataset.sheet = 'true';
      this._renderSheet();
      requestAnimationFrame(() => this.sheet.querySelector('button')?.focus());
    }

    closeSheet() {
      if (!this.state.sheet) return;
      this.state.sheet = false;
      this.el.dataset.sheet = 'false';
      this.exportBtn.focus();
    }

    /**
     * Three formats, described by what you do with them rather than by what
     * they are. "W3C token format" tells a designer nothing; "feed it to
     * Style Dictionary to generate CSS, iOS and Android from one file" tells
     * them whether they want it.
     */
    _renderSheet() {
      const n = this.state.selection.size;
      const site = this.state.result?.meta.site || 'page';

      const formatRow = (key, name, desc) => el('button', {
        type: 'button', class: 'dte-format',
        on: { click: () => this._doExport(key) },
      },
        el('span', { class: 'dte-format-icon', svg: icons[key](17) }),
        el('span', { class: 'dte-format-body' },
          el('span', { class: 'dte-format-name', text: name }),
          el('span', { class: 'dte-format-desc', text: desc })),
        el('span', { class: 'dte-format-file', text: `.${formats.FILES[key].ext}` }));

      const helpItem = (name, ...lines) =>
        el('div', { class: 'dte-help-item' },
          el('div', { class: 'dte-help-name', text: name }),
          el('p', { class: 'dte-help-body' }, ...lines));

      const help = el('details', { class: 'dte-help' },
        el('summary', { class: 'dte-help-summary' }, 'Which one do I want?'),
        el('div', { class: 'dte-help-body-wrap' },
          helpItem('CSS variables',
            'For a website or app you are building. Put the file in your project, ',
            'import it once, then use any token like ',
            el('code', { text: 'color: var(--color-blue-500)' }),
            '. Nothing else to install.'),
          helpItem('JSON design tokens',
            'For a token pipeline. It is the W3C standard format, so a tool like ',
            el('b', { text: 'Style Dictionary' }),
            ' can turn this one file into CSS, iOS, Android and Tailwind together. ',
            'If you do not already use such a tool, take the CSS instead.'),
          helpItem('Figma styles',
            el('b', { text: 'Figma cannot open a JSON file on its own.' }),
            ' Install the free ',
            el('b', { text: 'Tokens Studio for Figma' }),
            ' plugin, open it inside your Figma file, and import this file there. ',
            'It creates real colour, text and effect styles you can apply to layers.')));

      this.sheet.replaceChildren(
        el('div', { class: 'dte-sheet-head' },
          el('div', { class: 'dte-sheet-title', text: 'Export' }),
          el('div', { class: 'dte-sheet-sub', text: `${util.plural(n, 'token')} · ${site}` })),
        el('div', { class: 'dte-formats' },
          formatRow('css', 'CSS variables',
            'Paste into a stylesheet and use with var()'),
          formatRow('json', 'JSON design tokens',
            'For Style Dictionary and other token tooling'),
          formatRow('figma', 'Figma styles',
            'Import with the Tokens Studio plugin')),
        help,
        el('div', { style: 'display:flex;justify-content:flex-end' },
          el('button', {
            type: 'button', class: 'dte-link', text: 'Cancel',
            on: { click: () => this.closeSheet() },
          })),
      );
    }

    /** One line telling the user what to do with the file they just got. */
    static NEXT_STEP = {
      css: 'Import it in your stylesheet, then use var(--token-name).',
      json: 'Feed it to Style Dictionary or another token tool.',
      figma: 'Open Tokens Studio in Figma and import it there.',
    };

    async _doExport(format) {
      const info = await this.handlers.onExport(format, this.state.selection);
      if (!info) return;

      this.sheet.replaceChildren(el('div', { class: 'dte-done' },
        svgNode(icons.done(40)),
        el('div', { class: 'dte-done-title', text: 'Saved' }),
        el('div', { class: 'dte-done-file', text: info.filename }),
        el('div', { class: 'dte-done-next', text: Panel.NEXT_STEP[format] })));

      this._announce(
        `${info.filename} downloaded. ${util.plural(info.count, 'token')} exported. ` +
        Panel.NEXT_STEP[format]);

      // Long enough to read the next step, short enough that nobody has to
      // dismiss it by hand.
      const hold = util.prefersReducedMotion() ? 1400 : 2600;
      clearTimeout(this._doneTimer);
      this._doneTimer = setTimeout(() => this.closeSheet(), hold);
    }

    async _copy(button) {
      const info = await this.handlers.onCopy(this.state.selection);
      if (!info) return;
      const original = button.querySelector('span:not([class])');
      button.replaceChildren(
        el('span', { svg: icons.check(13), 'aria-hidden': 'true' }), 'Copied');
      this._announce(`${util.plural(info.count, 'token')} copied as CSS variables.`);
      clearTimeout(this._copyTimer);
      this._copyTimer = setTimeout(() => {
        button.replaceChildren(
          el('span', { svg: icons.copy(13), 'aria-hidden': 'true' }), 'Copy CSS');
      }, 1600);
      void original;
    }

    /* --------------------------------------------------------------- empty */

    /**
     * A page with almost no styling is a real answer, not a failure. Say what
     * was found and why there is so little of it.
     */
    _bare(result) {
      return el('div', { class: 'dte-empty' },
        svgNode(icons.empty(26)),
        el('div', { class: 'dte-empty-title', text: 'Almost nothing to extract' }),
        el('div', { class: 'dte-empty-body' },
          `This page uses ${util.plural(result.colors.total, 'colour')} and ` +
          `${util.plural(result.type.total, 'text size')}. That is usually a plain ` +
          'document, an error page, or a view whose styles have not loaded.'));
    }
  }

  /* ------------------------------------------------------------- helpers */

  /** The values a given section owns, used to build the default selection. */
  const sectionValues = (r, key) => ({
    colors: r?.colors?.values,
    type: r?.type?.steps,
    spacing: r?.spacing?.values,
    radii: r?.shape?.radii,
    shadows: r?.shape?.shadows,
  }[key] || []);

  /**
   * Tolerant of a partial result: during the staged reveal the later
   * collections do not exist yet, and the footer counts what has arrived so
   * far rather than waiting for all of it.
   */
  const totalTokens = (r) =>
    (r?.colors?.values.length || 0) + (r?.type?.steps.length || 0) +
    (r?.spacing?.values.length || 0) + (r?.shape?.radii.length || 0) +
    (r?.shape?.shadows.length || 0);

  /** Everything found, selected. Deselecting is one click; re-finding is not. */
  function defaultSelection(r) {
    const s = new Set();
    for (const key of SECTIONS.map((x) => x.key)) {
      for (const v of sectionValues(r, key)) s.add(v.id);
    }
    return s;
  }

  const isBare = (r) =>
    r.colors.total <= 2 && r.type.total <= 1 &&
    !r.shape.totalRadii && !r.shape.totalShadows;

  /**
   * A font stack from the page, made safe to put in an inline style.
   *
   * Quotes and semicolons are stripped rather than escaped: this value is only
   * ever used to render a preview, and a page should not be able to reach into
   * the panel's own styling through its font-family declaration.
   */
  function cssFamily(stack) {
    const clean = String(stack || '').replace(/["'\\;{}()<>]/g, '').slice(0, 200);
    return clean ? `${clean}, sans-serif` : 'sans-serif';
  }

  DTE.Panel = Panel;
  DTE.panelHelpers = { totalTokens, defaultSelection, isBare, cssFamily, sectionValues };
})();
