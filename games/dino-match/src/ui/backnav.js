// Android back button / back gesture. Without this, Capacitor closes the app on any screen.
// Back does what the visible "back" control on the top layer would do, in this order:
//   1. Yuvi's speech bubble          -> dismiss it
//   2. an open dialog / sheet / popup -> its close (X) or its "No thanks" / secondary choice
//   3. the screen's own back button   -> press it (level -> map, island -> world map, museum / shop / dig -> back)
//   4. nothing left (world map)        -> minimise the app (the usual Android root behaviour; progress is saved)
// Pure DOM lookup, so every screen gets it for free. findBackTarget is exported for tests.

const noLayout = () => typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');   // tests: no layout engine
const visible = (el) => !!el && !el.hidden && !el.closest('[hidden]') && !el.disabled && (noLayout() || el.getClientRects().length > 0);
const lastVisible = (root, sel) => { const all = [...root.querySelectorAll(sel)].filter(visible); return all.at(-1) || null; };

// dialogs first (the topmost = last in the DOM), then the screen
const DIALOG = '.scrim, [role="dialog"], [aria-modal="true"]';
const CLOSE_IN_DIALOG = '.kit-close, #settings-close, #offer-no, #decline, [data-back], [aria-label="Close"], .dt-btn--secondary, .kit-btn--stone';
const SCREEN_BACK = '[data-back], #isle-back, #howto-back, #pre-back, .play-back, #back, .kit-close, [aria-label^="Back"], .screen.lives #home';

export function findBackTarget(doc = document) {
  const bubble = lastVisible(doc, '.yuvi__bubble');
  if (bubble) return { kind: 'yuvi', el: bubble };
  const dialogs = [...doc.querySelectorAll(DIALOG)].filter(visible);
  for (let i = dialogs.length - 1; i >= 0; i--) {
    const c = lastVisible(dialogs[i], CLOSE_IN_DIALOG);
    if (c) return { kind: 'dialog', el: c };
    return { kind: 'blocked', el: null };      // a dialog with no way out (e.g. an ad is loading): back does nothing
  }
  const b = lastVisible(doc, SCREEN_BACK);
  return b ? { kind: 'screen', el: b } : { kind: 'root', el: null };
}

export function handleBack({ doc = document, minimize } = {}) {
  const t = findBackTarget(doc);
  if (t.el) { t.el.click(); return t.kind; }
  if (t.kind === 'root') minimize?.();
  return t.kind;
}

// Native only: hooks the hardware back button. Lazy import, so the web build and the tests never need the plugin.
export async function installBackButton() {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('App')) return false;
    const { App } = await import('@capacitor/app');
    await App.addListener('backButton', () => handleBack({ minimize: () => App.minimizeApp().catch(() => {}) }));
    return true;
  } catch { return false; }
}
