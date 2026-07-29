/**
 * Service worker.
 *
 * Owns nothing but the injection handshake. The extension holds no host
 * permissions and declares no static content scripts, so until the user clicks
 * the toolbar button there is no code of ours on any page anywhere.
 *
 * `browser` is preferred over `chrome` throughout the codebase: Firefox's
 * `chrome.*` is callback-based while `browser.*` is promise-based, and awaiting
 * the wrong one there resolves to undefined without throwing. Writing it this
 * way from the start is most of the Firefox port.
 */
const api = globalThis.browser ?? globalThis.chrome;

/**
 * Load order matters — each file registers itself on a shared namespace and
 * later files read from it. This list is the single source of truth; the
 * packager and the test harness both read it from here.
 */
const RUNTIME = [
  'src/core/util.js',
  'src/core/color.js',
  'src/extract/colors.js',
  'src/extract/type.js',
  'src/extract/spacing.js',
  'src/extract/shape.js',
  'src/export/formats.js',
  'src/ui/styles.js',
  'src/ui/icons.js',
  'src/ui/panel.js',
  'src/content/main.js',
];

/** Is our runtime already live in this tab? */
async function isLive(tabId) {
  try {
    const res = await api.tabs.sendMessage(tabId, { type: 'dte:ping' });
    return res?.type === 'dte:pong';
  } catch {
    // No receiver: nothing injected yet, or the page replaced its document.
    return false;
  }
}

async function toggle(tab) {
  if (!tab?.id) return;

  if (await isLive(tab.id)) {
    await api.tabs.sendMessage(tab.id, { type: 'dte:toggle' });
    return;
  }

  try {
    await api.scripting.executeScript({ target: { tabId: tab.id }, files: RUNTIME });
  } catch (err) {
    // Chrome refuses injection on its own pages, the Web Store, and PDF
    // viewers. There is no way to detect that cheaply beforehand and nothing
    // useful to do about it, so fail quietly rather than throwing in the
    // worker where the user would never see it.
    console.warn('[Design Token Extractor] cannot run on this page:', err?.message);
  }
}

api.action.onClicked.addListener(toggle);

api.commands?.onCommand.addListener(async (command) => {
  if (command !== 'toggle-panel') return;
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  toggle(tab);
});

/**
 * The badge carries one number: how many distinct tokens were found on the
 * page in this tab. It is scoped to the sending tab so switching tabs never
 * shows a count belonging to a different page.
 */
api.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== 'dte:badge') return false;
  const tabId = sender?.tab?.id;
  if (tabId === undefined) return false;

  const count = Number(msg.count) || 0;
  api.action.setBadgeText({ tabId, text: count ? String(count) : '' });
  api.action.setBadgeBackgroundColor({ tabId, color: '#1A1D23' });
  api.action.setBadgeTextColor?.({ tabId, color: '#FFFFFF' });
  return false;
});
