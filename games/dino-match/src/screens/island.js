// Island screen: one era as a tall winding path with EVERY level as a node (numbered continuously), best stars under each node,
// a fossil milestone after every 50 levels, the painted era background full-bleed. Only the nodes near the screen exist in the
// DOM (virtualised), so 400 levels scroll smoothly. Tap a node = play that level.
import { h } from '../ui/dom.js';
import { glyph } from '../ui/glyphs.js';
import { ERAS } from '../core/eras.js';
import { FOSSILS } from '../core/fossils.js';
import { tierOf } from '../core/difficulty.js';
import { levelState, bestStars, eraStats } from '../core/journey.js';
import { islandPath, visibleRange, PW } from '../render/islandpath.js';
import { drawFossilArt } from '../render/fossilArt.js';
import { hasThumb, loadThumb, drawThumb } from '../render/fossilThumbs.js';
import { loadEra } from '../render/art.js';
import { artOf, loadIslandArt } from '../render/islandart.js';
import { reducedMotion } from '../ui/motion.js';
import { drawAmbientLife, preloadAmbient } from '../render/ambientArt.js';
import { applyMapArt, drawStone, stoneImg, loadCanvasPieces } from '../render/mapArt.js';

export function mountIsland(root, { profile, eraId, onBack, onPlayLevel, origin }) {
  const era = ERAS.find((e) => e.id === eraId) || ERAS[0], path = islandPath(era), st = eraStats(profile, era);
  const bg = h('div', { class: 'isle__bg', 'aria-hidden': 'true' });
  const canvas = h('canvas', { class: 'isle__canvas', 'aria-hidden': 'true' });
  const world = h('div', { class: 'isle__world' });
  const scroller = h('div', { class: 'isle__scroll', tabindex: '-1' }, world);
  // header art: the era's island picture (art/islands/<era>.webp), bobbing gently; absent (no picture) = title only
  const isleArt = h('img', { class: 'isle__art', alt: '', 'aria-hidden': 'true', hidden: true, draggable: 'false' });
  const showArt = (a) => { if (a?.img) { isleArt.src = a.img.src; isleArt.hidden = false; } };
  if (artOf(era.id)) showArt(artOf(era.id)); else loadIslandArt([era.id]).then(() => showArt(artOf(era.id)));
  const done = new Set(profile.completedFossils || []), digging = Object.keys(profile.fossilProgress || {});
  const el = h('main', { class: 'screen isle', 'data-era': era.id, 'aria-label': `${era.name} levels` },
    bg, canvas, scroller,
    h('header', { class: 'isle__top' },
      h('button', { type: 'button', class: 'icon-btn', id: 'isle-back', 'aria-label': 'Back to the world map', onClick: onBack }, glyph('back', 22)),
      h('div', { class: 'isle__title' }, h('span', { class: 'heading' }, era.name),
        h('span', { class: 'caption dt-num' }, h('span', {}, `${st.won}/${st.levels} levels`), h('span', {}, h('i', { class: 'isle__tstar' }), `${st.stars}/${st.maxStars}`), h('span', {}, `${st.fossils}/${st.totalFossils} fossils`))),
      isleArt));
  if (origin) { el.style.transformOrigin = `${origin.x}px ${origin.y}px`; el.classList.add('isle--zoom'); }
  root.append(el);
  const stopArt = applyMapArt(el, 'isle--art'); loadCanvasPieces();
  loadEra(era.id).then((e) => { if (e?.bg) bg.style.backgroundImage = `url(${e.bg.src})`; });

  // fossil milestones: few, always in the DOM
  const ms = path.milestones.map((m) => {
    const f = FOSSILS.find((q) => q.id === m.fossil), state = done.has(m.fossil) ? 'done' : digging.includes(m.fossil) ? 'digging' : 'locked';
    const c = h('canvas', { width: 120, height: 68, class: 'isle__mfossil', 'aria-hidden': 'true' }), g = c.getContext('2d');
    const o = state === 'done' ? { look: 'bone', revealed: 10, margin: 0.04 } : state === 'digging' ? { look: 'dig', revealed: (profile.fossilProgress || {})[m.fossil] || 0, margin: 0.04 } : { look: 'stone', revealed: 0, margin: 0.04 };
    g.scale(2, 2);   // the carving thumbnail (art sheet) when there is one, else the code-drawn fossil
    if (hasThumb(f.id)) loadThumb(f.id).then((im) => { if (!im || !drawThumb(g, f.id, 1, 1, 58, 32, { ...o, margin: 0.02 })) drawFossilArt(g, f.shape, 2, 2, 56, 30, o); });
    else drawFossilArt(g, f.shape, 2, 2, 56, 30, o);
    return { m, el: h('div', { class: `isle__mile isle__mile--${state}`, 'aria-label': `Fossil after level ${m.after}: ${f.name}` }, h('span', { class: 'isle__mframe' }, c),
      h('span', { class: 'isle__mtext' }, h('b', {}, state === 'locked' ? 'Fossil dig' : f.name), h('small', {}, `Levels ${m.after - 49}-${m.after}`))) };
  });
  world.append(...ms.map((x) => x.el));
  const marker = h('div', { class: 'map__marker isle__marker', 'aria-hidden': 'true' }, h('span', { class: 'map__pin' }, h('i', { class: 'map__sun' })), h('i', { class: 'map__spark map__spark--a' }), h('i', { class: 'map__spark map__spark--b' }), h('i', { class: 'map__spark map__spark--c' }));
  world.append(marker);

  // virtualised node pool
  const live = new Map();
  const nodeEl = (n) => {
    const s = levelState(profile, n.level), tier = tierOf(n.level), stars = bestStars(profile, n.level);
    const b = h('button', { type: 'button', class: `inode inode--${s} inode--t-${tier}`, 'data-level': n.level, disabled: s === 'locked',
      'aria-label': `Level ${n.level}${tier !== 'normal' ? ', ' + tier.replace('-', ' ') : ''}${s === 'done' ? `, ${stars} star${stars === 1 ? '' : 's'}` : s === 'locked' ? ', locked' : ''}`,
      onClick: () => onPlayLevel(n.level) },
      h('span', { class: 'inode__n dt-num' }, String(n.level)),
      tier !== 'normal' ? h('i', { class: `inode__badge inode__badge--${tier}` }) : null,
      s === 'done' ? h('span', { class: 'inode__stars' }, ...[0, 1, 2].map((k) => h('i', { class: k < stars ? 'on' : '' }))) : null);
    return b;
  };
  let s = 1, vw = 360, vh = 640;
  const sync = () => {
    const y0 = scroller.scrollTop / s - 120, y1 = (scroller.scrollTop + vh) / s + 120, [a, b] = visibleRange(path, y0, y1), want = new Set();
    for (let i = a; i < b; i++) {
      const n = path.nodes[i]; want.add(n.level);
      if (!live.has(n.level)) { const e = nodeEl(n); e.style.left = n.x * s + 'px'; e.style.top = n.y * s + 'px'; world.append(e); live.set(n.level, e); }
    }
    for (const [lv, e] of live) if (!want.has(lv)) { e.remove(); live.delete(lv); }
  };

  preloadAmbient(era.id);
  // The trail (stepping stones, or glowing dots without the art) lives INSIDE the scrolling world, painted once into tall tiles,
  // so it moves with the coins on the compositor (no lag behind the scroll on phones). Tiles are virtualised like the nodes.
  // The fixed canvas only carries the ambient life (screen space, light: 4 images, 1x resolution).
  const ctx = canvas.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1), TILE = 1024;
  const curIdx = path.nodes.findIndex((n) => levelState(profile, n.level) === 'current');
  const tiles = new Map();
  const paintTile = (i, cv) => {
    const g = cv.getContext('2d'); if (!g) return;
    const top = i * TILE / s, bot = (i + 1) * TILE / s;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(dpr * s, 0, 0, dpr * s, 0, -top * dpr * s);
    const [a, b] = visibleRange(path, top - 60, bot + 60), stones = !!stoneImg(0) && !!stoneImg(1);
    for (let k = Math.max(1, a); k < Math.min(path.nodes.length, b + 1); k++) {
      const p = path.nodes[k - 1], q = path.nodes[k], len = Math.hypot(q.x - p.x, q.y - p.y), lit = curIdx < 0 || k <= curIdx;
      if (stones) {   // painted stepping stones, evenly spaced between the two coins (clear of them), alternating the two stones
        const free = len - 2 * 26, m = Math.max(0, Math.round(free / 14));
        for (let j = 0; j < m; j++) { const f = (26 + (j + 0.5) * free / m) / len; g.globalAlpha = lit ? 1 : 0.55; drawStone(g, k * 7 + j, p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, 12); }
        continue;
      }
      const n = Math.max(2, Math.floor(len / 13));
      for (let j = 1; j < n; j++) {
        const f = j / n, x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f;
        g.globalAlpha = lit ? 1 : 0.45;
        const gr = g.createRadialGradient(x, y, 0, x, y, 8); gr.addColorStop(0, lit ? 'rgba(255,236,150,.85)' : 'rgba(230,230,240,.6)'); gr.addColorStop(1, 'rgba(255,214,110,0)');
        g.fillStyle = gr; g.fillRect(x - 8, y - 8, 16, 16); g.fillStyle = lit ? '#FFF6D2' : '#E8E8EE'; g.beginPath(); g.arc(x, y, 2.6, 0, 6.283); g.fill();
      }
    }
    g.globalAlpha = 1;
  };
  const syncTiles = () => {
    const a = Math.max(0, Math.floor(scroller.scrollTop / TILE) - 1), b = Math.min(Math.ceil(path.H * s / TILE), Math.floor((scroller.scrollTop + vh) / TILE) + 2);
    for (let i = a; i < b; i++) if (!tiles.has(i)) {
      const hgt = Math.min(TILE, Math.ceil(path.H * s - i * TILE)); if (hgt <= 0) continue;
      const cv = h('canvas', { class: 'isle__tile', 'aria-hidden': 'true', width: Math.round(vw * dpr), height: Math.round(hgt * dpr), style: `top:${i * TILE}px;height:${hgt}px` });
      world.prepend(cv); tiles.set(i, cv); paintTile(i, cv);
    }
    for (const [i, cv] of tiles) if (i < a - 1 || i > b + 1) { cv.remove(); tiles.delete(i); }
  };
  const resetTiles = () => { for (const cv of tiles.values()) cv.remove(); tiles.clear(); syncTiles(); };
  loadCanvasPieces().then(() => { if (alive) resetTiles(); });
  let ambientOn = true;
  const draw = (t) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!ambientOn) return;
    drawAmbientLife(ctx, era.id, vw, vh, t * 1000, false);
  };
  const place = () => {
    vw = el.clientWidth || 360; vh = el.clientHeight || 640; s = vw / PW;
    canvas.width = vw; canvas.height = vh; canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';   // ambient: soft art, 1x is plenty
    world.style.height = path.H * s + 'px';
    ms.forEach(({ m, el: e }) => { e.style.left = m.x * s + 'px'; e.style.top = m.y * s + 'px'; });
    for (const [lv, e] of live) { const n = path.nodes[lv - era.start]; e.style.left = n.x * s + 'px'; e.style.top = n.y * s + 'px'; }
    const cur = path.nodes[curIdx]; marker.hidden = !cur; if (cur) { marker.style.left = cur.x * s + 'px'; marker.style.top = cur.y * s + 'px'; }
    sync(); resetTiles();
  };
  let alive = true;
  place();
  const cur = path.nodes[curIdx >= 0 ? curIdx : 0];
  scroller.scrollTop = Math.max(0, cur.y * s - vh * 0.6);
  sync(); syncTiles();
  let raf = 0; const t0 = performance.now();
  scroller.addEventListener('scroll', () => { sync(); syncTiles(); }, { passive: true });
  // ambient at ~30 fps is plenty for slow drifting; nothing at all under reduced motion
  let lastDraw = 0;
  const frame = (now) => { if (!alive) return; if (now - lastDraw > 32) { lastDraw = now; draw((now - t0) / 1000); } raf = requestAnimationFrame(frame); };
  if (reducedMotion()) { ambientOn = false; draw(0); } else raf = requestAnimationFrame(frame);
  addEventListener('resize', place);
  return { el, path, destroy() { stopArt(); alive = false; cancelAnimationFrame(raf); removeEventListener('resize', place); el.remove(); } };
}
