// Painted font: the owner's carved-sandstone letters (art/font, cut from art/sheets/font-*.png).
// One image per character, 128 px band (cap height + 12% pad above and below), lowercase/descenders carry their own y offset.
// Two ways to use it:
//   PaintedText(text, opts)            -> a DOM element (role=img + hidden real text), canvas once the glyphs are loaded
//   drawPainted(ctx, text, x, y, size) -> draws on a canvas, returns false if the font is not ready (caller falls back)
// Tints (gold / grey / crimson / violet / blue ...) are applied in code so one set of letters covers every mood.
// Everything falls back to plain text when the art is missing (tests, jsdom, ?standins).

const urls = import.meta.glob('../../../../art/font/*.png', { eager: true, query: '?url', import: 'default' });
const metaMod = import.meta.glob('../../../../art/font/font.json', { eager: true, import: 'default' });
const META = Object.values(metaMod)[0] || null;
const BAND = META?.height || 128;
const byFile = {};
for (const [p, u] of Object.entries(urls)) byFile[p.split('/').pop().replace('.png', '')] = u;

export const TINTS = Object.freeze({
  gold: null,                  // the letters as painted
  grey: [150, 170, 200],
  crimson: [235, 80, 66],
  violet: [176, 112, 245],
  blue: [110, 210, 255],
  green: [140, 225, 140],
  orange: [255, 150, 60],
  fire: [255, 120, 60]
});

const imgs = new Map();
let ready = false, loading = null;
const listeners = new Set();

export const fontAvailable = () => !!META && Object.keys(byFile).length > 0;

// Load every glyph once (lazy; never on the loading screen). Resolves true when usable.
export function loadPaintFont() {
  if (ready) return Promise.resolve(true);
  if (loading) return loading;
  if (!fontAvailable() || typeof Image === 'undefined') return Promise.resolve(false);
  loading = Promise.all(Object.entries(META.glyphs).map(([ch, g]) => new Promise((res) => {
    const u = byFile[g.file]; if (!u) return res();
    const im = new Image(); im.onload = () => { imgs.set(ch, im); res(); }; im.onerror = () => res(); im.src = u;
  }))).then(() => { ready = imgs.size > 20; if (ready) for (const f of listeners) f(); listeners.clear(); return ready; });
  return loading;
}
export const paintFontReady = () => ready;
export const onPaintFont = (f) => { if (ready) f(); else listeners.add(f); };

// Character fallbacks: unknown lowercase -> uppercase, curly quotes -> straight, x for the times sign, anything else -> space.
const norm = (ch) => (imgs.has(ch) ? ch : imgs.has(ch.toUpperCase()) ? ch.toUpperCase() : ch === '’' || ch === '‘' ? "'" : ch === '×' ? 'x' : ch === '–' || ch === '—' ? '-' : null);

// Layout in px for a given band size (the full 128-unit band = size px).
export function measurePainted(text, size) {
  const k = size / BAND, track = -0.05 * size, space = 0.28 * size;
  const items = []; let x = 0;
  for (const ch of String(text)) {
    if (ch === ' ') { x += space; continue; }
    const c = norm(ch); if (!c) { x += space * 0.6; continue; }
    const g = META.glyphs[c], im = imgs.get(c);
    const w = (g.w || im.width) * k, h = (g.h || im.height) * k;
    items.push({ im, x, y: (g.y || 0) * k, w, h }); x += w + track;
  }
  const width = Math.max(0, x - (items.length ? track : 0));
  return { width, height: size * 1.3, items };
}

// Render a string once into an offscreen canvas (cached), tinted. scale = device pixels per css px.
const cache = new Map();
function bitmap(text, size, tint, scale) {
  const key = `${text}|${size}|${tint || ''}|${scale}`;
  if (cache.has(key)) return cache.get(key);
  const m = measurePainted(text, size);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(m.width * scale)); cv.height = Math.max(1, Math.ceil(m.height * scale));
  const c = cv.getContext('2d'); if (!c) return null;
  c.scale(scale, scale);
  for (const it of m.items) c.drawImage(it.im, it.x, it.y, it.w, it.h);
  const rgb = typeof tint === 'string' ? TINTS[tint] : tint;
  if (rgb) {
    // multiply the warm stone by the tint, brighten a little, keep the letters' own alpha
    const mask = document.createElement('canvas'); mask.width = cv.width; mask.height = cv.height;
    mask.getContext('2d').drawImage(cv, 0, 0);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'color'; c.fillStyle = `rgb(${rgb.join(',')})`; c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'destination-in'; c.drawImage(mask, 0, 0);
    c.globalCompositeOperation = 'source-over';
  }
  const out = { cv, w: m.width, h: m.height };
  if (cache.size > 120) cache.delete(cache.keys().next().value);
  cache.set(key, out);
  return out;
}

// Canvas drawing (game renderer). (x, y) = centre; size = band height in canvas units. maxW shrinks long words to fit.
export function drawPainted(ctx, text, x, y, size, { tint = null, maxW = Infinity, scale = 2 } = {}) {
  if (!ready) return false;
  let s = size, b = bitmap(text, s, tint, scale);
  if (!b) return false;
  if (b.w > maxW) { s = Math.max(8, Math.floor(size * maxW / b.w)); b = bitmap(text, s, tint, scale); }
  ctx.drawImage(b.cv, x - b.w / 2, y - b.h * 0.46, b.w, b.h);
  return true;
}

// DOM: <span class="ptext" role="img" aria-label=text> with the real text kept for tests and screen readers.
// The canvas appears once the font has loaded (immediately if it already has).
// em: size relative to the parent's font-size (band height = em x 1em), so it follows the CSS that already sizes the title.
export function PaintedText(text, { size = 28, em = 0, tint = null, className = '', maxW = 0 } = {}) {
  const el = document.createElement('span');
  el.className = `ptext ${className}`.trim();
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', text);
  const real = document.createElement('span'); real.className = 'ptext__t'; real.textContent = text;
  el.append(real);
  const paint = () => {
    const dpr = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    let s = em ? 40 : size, b = bitmap(text, s, tint, dpr);
    if (!b) return;
    if (maxW && b.w > maxW) { s = Math.max(10, Math.floor(size * maxW / b.w)); b = bitmap(text, s, tint, dpr); }
    const cv = document.createElement('canvas'); cv.width = b.cv.width; cv.height = b.cv.height;
    cv.getContext('2d')?.drawImage(b.cv, 0, 0);
    cv.className = 'ptext__c'; cv.setAttribute('aria-hidden', 'true');
    if (em) { cv.style.height = `${1.3 * em}em`; cv.style.width = 'auto'; } else { cv.style.width = `${b.w}px`; cv.style.height = `${b.h}px`; }
    el.classList.add('ptext--on'); el.append(cv);
  };
  if (fontAvailable()) { onPaintFont(paint); loadPaintFont(); }
  return el;
}
