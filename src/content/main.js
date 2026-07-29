/**
 * Content-script entry point.
 *
 * Owns the shadow host, the scan lifecycle, and the export plumbing. Injected
 * on demand — it does not exist on a page until the user asks for it, and it
 * keeps no state beyond the current tab session.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.app) {
    DTE.app.open();
    return;
  }

  const { util, color } = DTE;
  const STORAGE_KEY = 'dte:prefs';

  /**
   * Firefox's `chrome.*` is callback-based while `browser.*` returns promises;
   * awaiting the wrong one there silently resolves to undefined. Preferring
   * `browser` costs nothing in Chrome and is most of the Firefox port.
   */
  const api = globalThis.browser ?? globalThis.chrome;

  /** Elements inspected per frame. Large enough to be quick, small enough
   *  that the page never visibly locks up on a heavy document. */
  const CHUNK = 400;

  const STAGES = [
    ['colors', 'extractColors', (r) => util.plural(r.total, 'colour')],
    ['type', 'extractType', (r) => util.plural(r.total, 'size')],
    ['spacing', 'extractSpacing', (r) => util.plural(r.total, 'value')],
    ['radii', 'extractShape', (r) => util.plural(r.totalRadii, 'radius', 'radii')],
    ['shadows', 'extractShape', (r) => util.plural(r.totalShadows, 'shadow')],
  ];

  class App {
    constructor() {
      this.prefs = { theme: 'system', side: 'right' };
      this.result = null;
      this.isOpen = false;
      this.scanToken = 0;

      this._mount();
      this._loadPrefs();
    }

    /* ---------------------------------------------------------------- mount */

    _mount() {
      this.host = document.createElement(util.HOST_TAG);
      // Belt and braces: even before the stylesheet lands the host must not
      // take part in the page's layout or intercept clicks.
      this.host.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
      this.host.setAttribute('data-dte-root', '');

      this.shadow = this.host.attachShadow({ mode: 'open' });

      try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(DTE.styles);
        this.shadow.adoptedStyleSheets = [sheet];
      } catch {
        const style = document.createElement('style');
        style.textContent = DTE.styles;
        this.shadow.appendChild(style);
      }

      (document.body || document.documentElement).appendChild(this.host);

      this.panel = new DTE.Panel(this.host, this.shadow, {
        onClose: () => this.close(),
        onRescan: () => this.scan(),
        onCycleTheme: () => this.cycleTheme(),
        onFlipSide: () => this.flipSide(),
        onExport: (format, selection) => this.exportTokens(format, selection),
        onCopy: (selection) => this.copyCss(selection),
      });

      this._applyPrefs();

      this._mq = matchMedia('(prefers-color-scheme: dark)');
      this._mq.addEventListener?.('change', () => this.panel.setTheme(this.prefs.theme));
    }

    /* ---------------------------------------------------------------- prefs */

    async _loadPrefs() {
      try {
        const stored = await api.storage.local.get(STORAGE_KEY);
        const saved = stored?.[STORAGE_KEY];
        // Only known keys are adopted, so a blob written by an older version
        // cannot reintroduce a setting this build no longer has.
        if (saved) {
          if (saved.theme) this.prefs.theme = saved.theme;
          if (saved.side) this.prefs.side = saved.side;
        }
      } catch {
        /* Storage unavailable; the defaults are fine. */
      }
      this._applyPrefs();
    }

    _savePrefs() {
      try {
        api.storage.local.set({ [STORAGE_KEY]: this.prefs });
      } catch {
        /* Non-fatal. */
      }
    }

    _applyPrefs() {
      if (this.prefs.theme === 'system') this.host.removeAttribute('data-theme');
      else this.host.dataset.theme = this.prefs.theme;
      this.host.dataset.side = this.prefs.side;
      this.panel.setTheme(this.prefs.theme);
    }

    cycleTheme() {
      this.prefs.theme = { system: 'light', light: 'dark', dark: 'system' }[this.prefs.theme];
      this._applyPrefs();
      this._savePrefs();
    }

    flipSide() {
      this.prefs.side = this.prefs.side === 'right' ? 'left' : 'right';
      this.host.dataset.side = this.prefs.side;
      this._savePrefs();
    }

    /* ----------------------------------------------------------------- scan */

    /**
     * One DOM pass, five collectors.
     *
     * Reading computed styles is by far the expensive part, so it happens
     * exactly once per element and every extractor is handed the same style
     * object. The analysis that follows is cheap and genuinely separable,
     * which is what lets each section arrive on its own.
     */
    async scan() {
      const token = ++this.scanToken;

      const elements = util.collectElements(document);
      this.panel.startScan(elements.length);
      await frame();
      if (token !== this.scanToken) return;

      const collectors = {
        colors: DTE.extractColors.create(),
        type: DTE.extractType.create(),
        spacing: DTE.extractSpacing.create(),
        shape: DTE.extractShape.create(),
      };
      const list = Object.values(collectors);

      for (let i = 0; i < elements.length; i += CHUNK) {
        const end = Math.min(i + CHUNK, elements.length);
        for (let j = i; j < end; j++) {
          const node = elements[j];
          let cs;
          try {
            cs = getComputedStyle(node);
          } catch {
            continue; // Detached mid-scan.
          }
          if (!util.isRendered(node, cs)) continue;
          for (const c of list) c.visit(node, cs);
        }

        this.panel.setProgress(end / elements.length, end, elements.length);
        await frame();
        if (token !== this.scanToken) return;
      }

      const result = {
        colors: null,
        type: null,
        spacing: null,
        shape: null,
        meta: {
          site: util.siteName(),
          url: location.href,
          title: document.title,
          scannedAt: Date.now(),
          elements: elements.length,
          pageBackground: this._pageBackground(),
        },
      };

      this.panel.setSite(result.meta);
      this.panel.beginResults(result);

      // Analysis, one stage per frame, each section appearing as it lands.
      // The stages are genuinely separable, so this is real progress rather
      // than a spinner timed to look like some.
      for (const [key, , summarise] of STAGES) {
        this.panel.stepActive(key);
        await frame();
        if (token !== this.scanToken) return;

        const source = key === 'radii' || key === 'shadows' ? 'shape' : key;
        result[source] ??= collectors[source].finish();

        this.panel.stepDone(key, summarise(result[source]));
        // A bare page has nothing to reveal; the empty state replaces the lot
        // once every stage has reported.
        if (!DTE.panelHelpers.isBare(fullEnough(result))) this.panel.revealSection(key);
        await frame();
        if (token !== this.scanToken) return;
      }

      this.result = result;
      this.panel.finishResults(result);
      this._reportBadge();
    }

    /**
     * The page's own canvas colour, used as the stage for shadow previews.
     * Browsers propagate body/html background to the canvas and default it to
     * white, which is the same fallback used here.
     */
    _pageBackground() {
      for (const node of [document.body, document.documentElement]) {
        if (!node) continue;
        const c = color.parse(getComputedStyle(node).backgroundColor);
        if (c && (c.a ?? 1) >= 0.999) return color.toHex(c);
      }
      return '#FFFFFF';
    }

    _reportBadge() {
      const count = this.result ? DTE.panelHelpers.totalTokens(this.result) : 0;
      try {
        api.runtime.sendMessage({ type: 'dte:badge', count });
      } catch {
        /* Extension context invalidated (reloaded); harmless. */
      }
    }

    /* --------------------------------------------------------------- export */

    exportTokens(format, selection) {
      if (!this.result) return null;
      try {
        const file = DTE.formats.render(format, this.result, selection);
        this._download(file);
        return file;
      } catch (err) {
        console.error('[Design Token Extractor] export failed', err);
        return null;
      }
    }

    /**
     * A Blob and an anchor, rather than the `downloads` permission.
     *
     * The file is built in the page's own process and never leaves it. Asking
     * for a download permission to save a string we already hold would widen
     * the extension's footprint for nothing.
     */
    _download(file) {
      const blob = new Blob([file.text], { type: `${file.mime};charset=utf-8` });
      const url = URL.createObjectURL(blob);

      // The anchor goes in the document, not in our shadow root.
      //
      // Keeping it inside the shadow root is tidier and works in Blink, but
      // download activation from inside a shadow tree is not something every
      // engine guarantees, and a save button that silently does nothing on
      // Firefox is a far worse outcome than one transient hidden node. It is
      // removed on the next line, and the host element is already in the page
      // regardless.
      const a = document.createElement('a');
      a.href = url;
      a.download = file.filename;
      a.rel = 'noopener';
      a.style.cssText = 'position:fixed;left:-9999px;opacity:0';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      a.remove();

      setTimeout(() => URL.revokeObjectURL(url), 20000);
    }

    async copyCss(selection) {
      if (!this.result) return null;
      const file = DTE.formats.render('css', this.result, selection);

      try {
        await navigator.clipboard.writeText(file.text);
        return file;
      } catch {
        // Clipboard API needs a secure context; fall back to a selection copy,
        // which works on plain http where a designer may well be testing.
        return legacyCopy(file.text) ? file : null;
      }
    }

    /* ------------------------------------------------------------ lifecycle */

    open() {
      if (this.isOpen) return;
      this.isOpen = true;
      this.host.style.display = '';
      this.panel.open();

      // A scan is a deliberate act, not something that re-fires under the
      // user's feet: a re-scan would discard a selection they had curated.
      // Reopening shows the last result; "Scan again" is one click away.
      if (!this.result) this.scan();
      else this._reportBadge();
    }

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.panel.close();

      const delay = util.prefersReducedMotion() ? 0 : 420;
      setTimeout(() => {
        if (!this.isOpen) this.host.style.display = 'none';
      }, delay);

      try {
        document.body?.focus?.({ preventScroll: true });
      } catch {
        /* Not focusable; the browser falls back to the document. */
      }
    }

    toggle() {
      if (this.isOpen) this.close();
      else {
        this.host.style.display = '';
        this.open();
      }
    }
  }

  const frame = () => new Promise((r) => requestAnimationFrame(r));

  /**
   * isBare() reads all four collections, but during the staged pass the later
   * ones do not exist yet. Standing in empty shapes lets the same test run on
   * a partial result: a page that is going to be bare looks bare from its very
   * first stage, so nothing is revealed and then withdrawn.
   */
  const EMPTY = {
    colors: { total: 0, values: [] },
    type: { total: 0, steps: [] },
    spacing: { total: 0, values: [] },
    shape: { totalRadii: 0, totalShadows: 0, radii: [], shadows: [] },
  };
  const fullEnough = (r) => ({
    colors: r.colors || EMPTY.colors,
    type: r.type || EMPTY.type,
    spacing: r.spacing || EMPTY.spacing,
    shape: r.shape || EMPTY.shape,
  });

  /** document.execCommand path, for pages the async clipboard refuses. */
  function legacyCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  /* -------------------------------------------------------------- messaging */

  const app = new App();
  DTE.app = app;

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    switch (msg?.type) {
      case 'dte:ping':
        sendResponse({ type: 'dte:pong' });
        return false;
      case 'dte:toggle':
        app.toggle();
        sendResponse({ ok: true });
        return false;
      default:
        return false;
    }
  });

  app.open();
})();
