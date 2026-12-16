import { Panel, KButton, Cur } from '../ui/kit.js';
import { h } from '../ui/dom.js';
import { Button, Chip, mmss } from '../ui/components.js';
import { glyph } from '../ui/glyphs.js';
import { ERAS, TOTAL_LEVELS } from '../core/eras.js';
import { journeyStats } from '../core/journey.js';
import { CONFIG } from '../core/config.js';
import { syncLives, nextLifeIn, hasUnlimited } from '../core/lives.js';
import { LivesHeart } from '../ui/hearts.js';
import { reducedMotion } from '../ui/motion.js';
import { buildLayout, nodeStates, islandState, createMap, W, skyAt } from '../render/islandmap.js';
import { Logo, logoUrl } from '../ui/logo.js';
import { artSizes, artOf, loadIslandArt } from '../render/islandart.js';
import { PlayGamesRow } from '../ui/playgames.js';
import { applyMapArt } from '../render/mapArt.js';

// Home = the journey map. A vertical world of ten floating islands (Cambrian at the bottom), a winding trail of level
// nodes, a slim top bar, a Play pill and an icon dock. The picture is a canvas painted by render/islandmap.js; the
// nodes and plaques are real buttons/labels in a native scroller (touch drag with inertia comes from the browser).
export function mountHome(root, { profile, now, onPlay, onPlayLevel, onDig, onMuseum, onSetting, onHowTo, onCredits, onShop, onIsland, onMeetYuvi, cloud }) {
  const layout = buildLayout(artSizes());
  const lvlC = ((profile.level - 1) % TOTAL_LEVELS) + 1;
  const state = { level: profile.level, completed: new Set(profile.completedFossils), progress: profile.fossilProgress || {} };

  const heart = LivesHeart({ size: 44, id: 'lives-chip' });
  const livesEl = heart.el;
  const waitHint = h('button', { type: 'button', class: 'map__wait caption', id: 'wait-hint', hidden: true, onClick: onDig }, 'No lives. Dig a fossil part while you wait.');
  const refresh = () => {
    const t = now(), p = syncLives(profile, t), left = nextLifeIn(p, t);
    heart.update(p, t); void left;
    waitHint.hidden = !(p.lives === 0 && !hasUnlimited(p, t) && profile.pickaxes >= CONFIG.fossils.pickaxesPerPart);
  };
  refresh();
  const timer = setInterval(refresh, 1000);

  const canvas = h('canvas', { class: 'map__canvas', 'aria-hidden': 'true' });
  const world = h('div', { class: 'map__world' });
  const scroller = h('div', { class: 'map__scroll', tabindex: '-1' }, world);

  // the world map: one card per era island (name, levels, stars, fossils; locked = fog + lock + the level that opens it).
  // Tap an open island to go into it (screens/island.js). No level nodes here.
  const stats = journeyStats(profile);
  const curI = Math.max(0, stats.findIndex((q) => q.state === 'current'));
  const centreOf = (isl) => isl.card;   // the era card: on the island's front edge (render/islandmap.js CARD_V), the pin on its fossil
  const cards = layout.islands.map((isl, i) => {
    const e = ERAS[i], q = stats[i], locked = q.state === 'locked';
    return h('button', { type: 'button', class: `wcard wcard--${q.state}`, 'data-era': e.id, 'aria-disabled': locked ? 'true' : null,
      'aria-label': locked ? `${e.name}, locked, reach level ${q.unlockAt}` : `${e.name}: ${q.won} of ${q.levels} levels, ${q.stars} of ${q.maxStars} stars, ${q.fossils} of ${q.totalFossils} fossils`,
      onClick: (ev) => { if (locked) { const c = ev.currentTarget; c.classList.remove('wcard--nudge'); void c.offsetWidth; c.classList.add('wcard--nudge'); return; } onIsland?.(e.id, { x: ev.clientX, y: ev.clientY }); } },
      h('span', { class: 'wcard__name heading' }, locked ? glyph('lock', 16) : null, e.name),
      locked ? h('span', { class: 'wcard__lock caption' }, `Reach level ${q.unlockAt}`)
        : h('span', { class: 'wcard__stats caption dt-num' },
          h('span', {}, `${q.won}/${q.levels}`), h('i', { class: 'wcard__star' }), h('span', {}, `${q.stars}/${q.maxStars}`), h('span', { class: 'wcard__f' }, `${q.fossils}/${q.totalFossils} fossils`)));
  });
  const marker = h('div', { class: 'map__marker', 'aria-hidden': 'true' }, h('span', { class: 'map__pin' }, h('i', { class: 'map__sun' })), h('i', { class: 'map__spark map__spark--a' }), h('i', { class: 'map__spark map__spark--b' }), h('i', { class: 'map__spark map__spark--c' }));
  // one container per island: it bobs with the island picture so the card stays on it
  const isles = layout.islands.map((_, i) => h('div', { class: 'map__isle' }, cards[i]));
  isles[curI].append(marker);
  world.append(...isles);

  // settings sheet (sound, haptics, how to play)
  const toggle = (id, label, on, change) => {
    const b = KButton({ id, variant: 'stone', full: true, icon: on ? 'check' : null }, `${label} ${on ? 'on' : 'off'}`);
    b.setAttribute('aria-pressed', String(on));
    b.addEventListener('click', () => { on = !on; b.setAttribute('aria-pressed', String(on)); b.querySelector('.kit-btn__t').textContent = `${label} ${on ? 'on' : 'off'}`; b.querySelector('.dt-glyph')?.remove(); if (on) b.prepend(glyph('check', 20)); change(on); });
    return b;
  };
  const sound = toggle('set-sound', 'Sound', !profile.settings.muted, (on) => onSetting?.('muted', !on));
  const hap = toggle('set-haptics', 'Haptics', !!profile.settings.haptics, (on) => onSetting?.('haptics', on));
  // Yuvi, the helper dino: off = intro cards keep their text without him, no win / lose lines (profile.settings.yuvi)
  const yuviT = toggle('set-yuvi', 'Yuvi tips', profile.settings.yuvi !== false, (on) => onSetting?.('yuvi', on));
  // Google Play Games (Android): sign in / cloud save status / Sync now. Hidden when Play Games is not available.
  const pgRow = cloud ? PlayGamesRow(cloud) : null;
  const close = () => { sheet.hidden = true; };
  const sheet = h('div', { class: 'map__sheet kit-scrim scrim', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Settings', onClick: (e) => { if (e.target === sheet) close(); } },
    Panel({ title: 'Settings', class: 'map__panel', onClose: close }, logoUrl ? h('div', { class: 'lockup' }, Logo({ size: 72 }), h('span', { class: 'lockup__t' }, h('b', {}, 'Dino Match'), h('small', {}, 'A fossil puzzle adventure'))) : null, sound, hap, yuviT, pgRow?.el,
      onMeetYuvi ? KButton({ full: true, variant: 'stone', icon: 'info', onClick: () => { close(); onMeetYuvi(); }, id: 'meet-yuvi' }, 'Meet Yuvi again') : null,
      onHowTo ? KButton({ full: true, variant: 'stone', icon: 'book', onClick: () => { close(); onHowTo(); }, id: 'howto' }, 'How to play') : null,
      onCredits ? KButton({ full: true, variant: 'stone', icon: 'info', onClick: () => { close(); onCredits(); }, id: 'credits' }, 'About') : null,
      KButton({ full: true, variant: 'gold', onClick: close, id: 'settings-close' }, 'Close')));

  const dockBtn = (id, name, label, onClick) => h('button', { type: 'button', class: 'map__dockbtn', id, 'aria-label': label, onClick }, glyph(name, 24), h('span', { class: 'map__docklabel' }, label));
  const el = h('main', { class: 'screen home map' },
    canvas, scroller,
    h('div', { class: 'map__top' }, h('div', { class: 'home__lives' }, livesEl), h('div', { class: 'home__wallet' }, Chip('pick', profile.pickaxes, 'Pickaxes', 'chip--pick'), Chip('coin', profile.coins, 'Coins', 'chip--coin'))),
    waitHint,
    KButton({ id: 'play', class: 'map__play', icon: 'play', onClick: onPlay }, `Play ${lvlC}`),
    h('nav', { class: 'map__dock', 'aria-label': 'Menu' },
      dockBtn('dig', 'dig', 'Dig site', onDig),
      onShop ? dockBtn('shop', 'shop', 'Shop', onShop) : null,
      dockBtn('museum', 'museum', `Museum ${profile.completedFossils.length}`, onMuseum),
      dockBtn('settings', 'settings', 'Settings', () => { sheet.hidden = false; })),
    sheet);
  root.append(el);
  const stopArt = applyMapArt(el, 'map--art');   // the painted pin (and coins, if level nodes come back to this map)

  // Everything scrolls natively (no per-frame canvas): the sky is the world's own CSS gradient, the island pictures are <img>s
  // inside the world, and the clouds / fog / trail are painted ONCE into tall tiles that sit in the world too (a back layer under
  // the islands, a front layer over them, the cards on top). The islands bob with a CSS animation (compositor only).
  const dpr = Math.min(2, window.devicePixelRatio || 1), TILE = 1024;
  const map = createMap(layout, { state, dpr, reduced: reducedMotion, world: true });
  let s = 1, vw = 360, vh = 640, alive = true, ready = false;
  world.style.background = `linear-gradient(to bottom, ${[0, 0.15, 0.3, 0.45, 0.65, 0.8, 1].map((f) => `${skyAt(f)} ${f * 100}%`).join(', ')})`;
  const BOB_PERIOD = (2 * Math.PI) / 0.9;   // render/islandmap.js bobOf: sin(t * 0.9 + i * 1.3) * 2.2 units
  const pics = layout.islands.map((isl, i) => {
    const im = h('img', { class: 'map__isleimg' + (stats[i].state === 'locked' ? ' map__isleimg--locked' : ''), alt: '', draggable: 'false', 'aria-hidden': 'true', hidden: true });
    // the whole painted island is the tap target (not just its name card); transparent corners of the picture don't count
    const wrap = h('div', { class: 'map__islepic', style: `animation-delay:${(-(i * 1.3) / 0.9).toFixed(2)}s;animation-duration:${BOB_PERIOD.toFixed(2)}s`,
      onClick: (ev) => { if (!onIsle(i, ev)) ev.stopPropagation(); } }, im);
    world.append(wrap);
    return { isl, im, wrap };
  });
  // alpha mask per island picture (96 px wide), so taps on the see-through margin fall through to whatever is behind
  const masks = new Map();
  const maskOf = (i) => {
    if (masks.has(i)) return masks.get(i);
    const a = artOf(layout.islands[i].era); if (!a?.img?.naturalWidth) return null;
    try {
      const w = 96, hh = Math.max(1, Math.round(96 * a.img.naturalHeight / a.img.naturalWidth));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(a.img, 0, 0, w, hh);
      const m = { w, h: hh, d: g.getImageData(0, 0, w, hh).data }; masks.set(i, m); return m;
    } catch { masks.set(i, null); return null; }
  };
  // returns true when the tap was on the island itself (and acted on it)
  function onIsle(i, ev) {
    const r = pics[i].wrap.getBoundingClientRect(), m = maskOf(i);
    if (m) {
      const x = Math.floor(((ev.clientX - r.left) / r.width) * m.w), y = Math.floor(((ev.clientY - r.top) / r.height) * m.h);
      if (x < 0 || y < 0 || x >= m.w || y >= m.h || m.d[(y * m.w + x) * 4 + 3] < 40) return false;
    }
    const e = ERAS[i];
    if (stats[i].state === 'locked') {   // locked: a little shake and the card says what opens it
      cards[i].classList.remove('wcard--nudge'); void cards[i].offsetWidth; cards[i].classList.add('wcard--nudge');
      return true;
    }
    onIsland?.(e.id, { x: ev.clientX, y: ev.clientY });
    return true;
  }
  isles.forEach((e, i) => { e.style.animationDelay = pics[i].wrap.style.animationDelay; e.style.animationDuration = pics[i].wrap.style.animationDuration; e.classList.add('map__isle--bob'); });
  const showPics = () => pics.forEach(({ isl, im }) => { const a = isl.art && artOf(isl.era); if (a?.img) { if (im.src !== a.img.src) im.src = a.img.src; im.hidden = false; } });
  const tiles = { back: new Map(), front: new Map() };
  const paintTile = (layer, i, cv) => { const g = cv.getContext('2d'); if (!g) return; g.clearRect(0, 0, cv.width, cv.height); map.draw(g, (i * TILE) / s, vw, TILE / s, 0, { still: true, layer }); };
  const syncTiles = () => {
    if (!ready) return;
    const a = Math.max(0, Math.floor(scroller.scrollTop / TILE) - 1), b = Math.min(Math.ceil((layout.H * s) / TILE), Math.floor((scroller.scrollTop + vh) / TILE) + 2);
    for (const layer of ['back', 'front']) {
      const T = tiles[layer];
      for (let i = a; i < b; i++) if (!T.has(i)) {
        const hgt = Math.min(TILE, Math.ceil(layout.H * s - i * TILE)); if (hgt <= 0) continue;
        const cv = h('canvas', { class: `map__tile map__tile--${layer}`, 'aria-hidden': 'true', width: Math.round(vw * dpr), height: Math.round(hgt * dpr), style: `top:${i * TILE}px;height:${hgt}px` });
        world.prepend(cv); T.set(i, cv); paintTile(layer, i, cv);
      }
      for (const [i, cv] of T) if (i < a - 1 || i > b + 1) { cv.remove(); T.delete(i); }
    }
  };
  const resetTiles = () => { for (const T of Object.values(tiles)) { for (const cv of T.values()) cv.remove(); T.clear(); } syncTiles(); };
  const place = () => {
    vw = el.clientWidth || 360; vh = el.clientHeight || 640; s = vw / W;
    world.style.height = layout.H * s + 'px';
    el.style.setProperty('--bob', (2.2 * s).toFixed(2) + 'px');
    layout.islands.forEach((isl, i) => { const c = centreOf(isl); cards[i].style.left = c.x * s + 'px'; cards[i].style.top = c.y * s + 'px'; });
    pics.forEach(({ isl, wrap }) => { if (!isl.art) return; Object.assign(wrap.style, { left: isl.art.x * s + 'px', top: isl.art.y * s + 'px', width: isl.art.w * s + 'px', height: isl.art.h * s + 'px' }); });
    const cc = layout.islands[curI].pin;
    marker.style.left = cc.x * s + 'px'; marker.style.top = cc.y * s + 'px';
    resetTiles();
  };
  canvas.remove();
  place();
  scroller.addEventListener('scroll', syncTiles, { passive: true });
  addEventListener('resize', place);
  // start at the current island: the player's node sits about 60% down the screen
  scroller.scrollTop = Math.max(0, layout.islands[curI].pin.y * s - vh * 0.5);
  showPics(); loadIslandArt(layout.islands.map((q) => q.era)).then(() => { if (alive) showPics(); });
  map.ensure().then(() => { if (!alive) return; ready = true; showPics(); resetTiles(); });
  return { el, destroy() { stopArt(); pgRow?.destroy(); alive = false; clearInterval(timer); removeEventListener('resize', place); el.remove(); } };
}
