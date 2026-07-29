/**
 * Shared helpers.
 *
 * Content scripts cannot be ES modules, so every file attaches itself to one
 * namespace on `globalThis` and reads its dependencies from there. The guard at
 * the top of each file makes re-injection idempotent.
 */
(() => {
  const DTE = (globalThis.__DTE__ ||= {});
  if (DTE.util) return;

  const HOST_TAG = 'design-token-extractor';

  /** Elements that never contribute anything to a page's visual language. */
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'META', 'LINK', 'TITLE', 'HEAD', 'BASE',
  ]);

  const isOurs = (node) =>
    !!node?.closest?.(HOST_TAG) || node?.tagName === HOST_TAG.toUpperCase();

  /**
   * Every element on the page, descending into open shadow roots.
   *
   * Collected up front rather than visited inline: the scan then runs in
   * chunks against a known total, which is what lets the panel show real
   * progress instead of an indeterminate spinner.
   */
  function collectElements(root = document) {
    const out = [];
    const stack = [root];

    while (stack.length) {
      const node = stack.pop();
      const children = node?.children;
      if (!children) continue;

      for (let i = children.length - 1; i >= 0; i--) {
        const el = children[i];
        if (SKIP_TAGS.has(el.tagName) || isOurs(el)) continue;
        out.push(el);
        if (el.shadowRoot) stack.push(el.shadowRoot);
        stack.push(el);
      }
    }
    return out;
  }

  /** Does this element put anything on the screen at all? */
  function isRendered(el, cs) {
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') {
      return false;
    }
    if (parseFloat(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  /**
   * A short, human-readable name for where a value came from. Deliberately not
   * a CSS selector: this is shown to designers, and "Heading" beats
   * "div.hero > h1:nth-child(2)" for the purpose it serves.
   */
  function describe(el) {
    const tag = el.tagName.toLowerCase();
    const ROLE = {
      h1: 'Heading', h2: 'Heading', h3: 'Heading', h4: 'Heading', h5: 'Heading', h6: 'Heading',
      p: 'Body text', a: 'Link', button: 'Button', input: 'Input', textarea: 'Input',
      select: 'Input', label: 'Label', li: 'List item', th: 'Table header', td: 'Table cell',
      nav: 'Navigation', header: 'Header', footer: 'Footer', aside: 'Sidebar',
      main: 'Main', section: 'Section', article: 'Article', img: 'Image',
      code: 'Code', pre: 'Code block', blockquote: 'Quote', hr: 'Divider',
      svg: 'Icon', small: 'Small text', strong: 'Bold text', em: 'Italic text',
    };
    if (ROLE[tag]) return ROLE[tag];

    // Fall back to the first class name, which on component-driven sites is
    // usually more meaningful than the tag.
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
    if (cls && cls.length <= 24 && !/^[a-z]+-?[0-9a-f]{5,}$/i.test(cls)) {
      return cls.replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    }
    return tag;
  }

  /** Area in CSS pixels, used to weight how much a value matters visually. */
  function area(el) {
    const r = el.getBoundingClientRect();
    return Math.max(0, r.width) * Math.max(0, r.height);
  }

  /* ------------------------------------------------------------- formatting */

  /** Trim float noise: 15.999999 -> 16, 1.5 -> 1.5. */
  const round = (v, p = 2) => {
    const n = Math.round(v * 10 ** p) / 10 ** p;
    return Object.is(n, -0) ? 0 : n;
  };

  const px = (v) => `${round(v, 2)}px`;

  /** 1200 -> "1,200". Counts are read at a glance and need the separator. */
  const commas = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const plural = (n, one, many = `${one}s`) => `${commas(n)} ${n === 1 ? one : many}`;

  /**
   * A stable, filesystem-safe name for the scanned site, used for export
   * filenames and as the token set's name.
   */
  function siteName(loc = location) {
    const host = (loc.hostname || 'page').replace(/^www\./, '');
    return host.replace(/[^a-z0-9.-]/gi, '-').toLowerCase();
  }

  /** kebab-case identifier safe for a CSS custom property or a JSON key. */
  const slug = (s) =>
    String(s).trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'value';

  /**
   * Split a comma-separated CSS value list without breaking inside functions.
   * `rgba(0, 0, 0, .2) 0 1px 2px, inset 0 0 0 1px #FFF` is two layers, not six
   * fragments, and a naive `.split(',')` gets that wrong every time.
   */
  function splitList(value) {
    const out = [];
    let depth = 0;
    let start = 0;

    for (let i = 0; i < value.length; i++) {
      const ch = value[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (ch === ',' && depth === 0) {
        out.push(value.slice(start, i).trim());
        start = i + 1;
      }
    }
    const tail = value.slice(start).trim();
    if (tail) out.push(tail);
    return out;
  }

  function debounce(fn, wait) {
    let t = 0;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  }

  const prefersReducedMotion = () =>
    matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Sort helper that keeps ties in their original order. */
  function stableSort(arr, key) {
    return arr
      .map((v, i) => [v, i])
      .sort((a, b) => key(a[0], b[0]) || a[1] - b[1])
      .map(([v]) => v);
  }

  DTE.util = {
    HOST_TAG,
    isOurs,
    collectElements,
    isRendered,
    describe,
    area,
    round,
    px,
    commas,
    plural,
    siteName,
    slug,
    splitList,
    debounce,
    prefersReducedMotion,
    stableSort,
  };
})();
