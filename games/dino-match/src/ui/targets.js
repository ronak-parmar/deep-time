// Target icons and the HUD Target panel (docs/11). Presentation only: progress comes from core/targets.js.
import { h } from './dom.js';
import { glyph } from './glyphs.js';
import { objectiveIcon } from './objectives.js';
import { targetProgress, targetLabel } from '../core/targets.js';
import { cue } from '../render/sound.js';
import { roll } from '../render/motion.js';
import { goalLeft } from '../core/targets.js';
import { D, STAGGER } from '../render/motion.js';
import { reducedMotion } from './motion.js';
import { GOAL_VERB } from '../data/objectiveArt.js';

// Which flying pieces belong to a goal: board fx points { x, y, c?, o?, dig?, art? } (screen px) matched to the target type.
const OBST_OF = { stones: ['sandstone', 'vine'], fossils: ['fossil'], skeleton: ['bone'] };
const sourceFits = (t, p) => t.type === 'collect' ? p.c === t.c : t.type === 'dig' ? !!p.dig : t.type === 'drop' ? !!p.art
  : t.type === 'clearAll' ? p.o === t.k : OBST_OF[t.type] ? OBST_OF[t.type].includes(p.o) : false;
const centre = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
// one picture flies from a board point into a goal well (an arc up, shrinking), then the well bumps
function flyTo(icon, from, well, delay, onLand) {
  if (reducedMotion() || !well.isConnected || !icon.animate) { onLand?.(); return; }
  const to = centre(well), g = h('div', { class: 'tgt-ghost' }, icon), half = parseFloat(icon.style.width) / 2 || 13;
  document.body.append(g);
  const at = (x, y, s, o = 1) => ({ transform: `translate(${x - half}px, ${y - half}px) scale(${s})`, opacity: o });
  const end = Math.min(.9, well.getBoundingClientRect().width * .8 / (half * 2)), mx = (from.x + to.x) / 2 + (from.x < to.x ? -30 : 30), my = Math.min(from.y, to.y) - 40;
  const a = g.animate([at(from.x, from.y, 1.15, 0), at(from.x, from.y, 1.2), at(mx, my, 1), at(to.x, to.y, end, .9)], { duration: D.dramatic, delay, easing: 'ease-in', fill: 'both' });
  a.onfinish = () => { g.remove(); onLand?.(); };
}

// Target icons: one shared drawing (ui/objectives.js), the same art the board uses.
export const gemIcon = (c, size = 20) => objectiveIcon({ kind: 'gem', key: c }, size);
export const obstacleIcon = (kind, size = 20) => objectiveIcon(kind === 'artefact' ? { kind: 'artefact', key: 'artefact' } : { kind: 'obstacle', key: kind }, size);
export const targetIcon = (t, size = 20) => objectiveIcon(t, size);

// HUD panel with 1 to 3 targets: each = the objective's own board art on a dark inset well + how many are LEFT (counting down);
// a tick badge and a small burst when it is done. update(state | partial).
export function TargetPanel(state) {
  const rows = [], el = h('div', { class: 'target-panel', role: 'status', 'aria-label': 'Targets' }), icon = (t, size) => objectiveIcon({ ...t, blocks: state.blocks }, size);
  const list = targetProgress(state), many = list.length;
  el.classList.toggle('target-panel--many', many > 1); el.dataset.n = String(many);
  for (const t of list) {
    const left = goalLeft(t.n, t.got);
    const val = h('span', { class: 'heading dt-num tgt-val' }, String(left));
    const tick = h('span', { class: 'tgt-tick', 'aria-hidden': 'true' }, glyph('check', 12));
    const well = h('span', { class: 'tgt__well' }, objectiveIcon({ ...t, blocks: state.blocks }, many > 2 ? 23 : many > 1 ? 24 : 26), tick, h('i', { class: 'tgt__burst', 'aria-hidden': 'true' }));
    const row = h('div', { class: 'tgt' + (t.done ? ' tgt--done' : ''), 'aria-label': targetLabel(t) }, well, val);
    rows.push({ t, val, row, well }); el.append(row);
  }
  // one target moved: the LEFT count rolls down (clamped at 0, never negative), the row pops; reaching 0 adds the tick + burst
  const set = (i, got, n) => {
    const r = rows[i], was = r.t.got, from = goalLeft(r.t.n, was), left = goalLeft(n, got), done = left === 0;
    r.t = { ...r.t, got: Math.min(got, n), n };
    r.row.setAttribute('aria-label', targetLabel(r.t) + `, ${left} left`);
    if (from !== left) roll(r.val, from, left); else r.val.textContent = String(left);
    if (got !== was) { r.row.classList.remove('tgt--pop'); void r.row.offsetWidth; r.row.classList.add('tgt--pop'); cue('targetPop'); }
    if (done && !r.row.classList.contains('tgt--done')) { r.row.classList.add('tgt--done'); cue('targetDone'); }
    r.row.classList.toggle('tgt--almost', !done && left <= 3 && n >= 5);   // nearly there: gold glow + a wiggle now and then
  };
  // the pieces that just counted fly from the board into their goal (a few at most, so a big blast doesn't flood the screen)
  const fly = (i, from, count) => {
    const r = rows[i]; if (!r || !from || !from.length || count <= 0) return;
    const pts = from.filter((p) => sourceFits(r.t, p)).slice(0, Math.min(count, 4));
    pts.forEach((p, k) => flyTo(icon(r.t, 26), p, r.well, k * STAGGER.column, () => { r.row.classList.remove('tgt--land'); void r.row.offsetWidth; r.row.classList.add('tgt--land'); }));
  };
  return {
    el,
    // update({ state }) refreshes every target; update({ dug, total }) moves only the dig target (called as blocks break on screen)
    // update({ got: [...] }) applies a core 'targets' event (live, during the move's animation)
    update({ state: st, dug, total, got, from }) {
      if (got) got.forEach((v, i) => { if (!rows[i] || rows[i].t.type === 'dig') return; const was = rows[i].t.got; set(i, v, rows[i].t.n); fly(i, from, Math.min(v, rows[i].t.n) - was); });   // dig moves with the crumbling blocks (onDig)
      else if (st) targetProgress(st).forEach((t, i) => set(i, t.got, t.n));
      else if (dug != null) rows.forEach((r, i) => { if (r.t.type !== 'dig') return; const was = r.t.got; set(i, dug, total ?? r.t.n); fly(i, from, Math.min(dug, r.t.n) - was); });
    },
    // start of a level: the goals big in the middle of the screen ("Collect 9", "in 22 moves"), then each flies up into its well
    // so the player learns where to look. Tap skips. Resolves when done (at once under reduced motion: a short fade only).
    flash(moves) {
      const list = rows.map((r) => r.t);
      const goals = list.map((t) => h('div', { class: 'goalflash__goal' }, h('span', { class: 'goalflash__well' }, icon(t, 56)), h('span', { class: 'goalflash__n dt-num' }, `${GOAL_VERB[t.type] || ''} ${t.n}`)));
      const card = h('div', { class: 'goalflash__card', role: 'status', 'aria-label': 'Goal: ' + list.map(targetLabel).join(', ') + ` in ${moves} moves` },
        h('div', { class: 'goalflash__goals' }, ...goals), h('div', { class: 'goalflash__moves' }, 'in ', h('b', { class: 'dt-num' }, String(moves)), ' moves'));
      const ov = h('div', { class: 'goalflash' }, card);
      document.body.append(ov);
      return new Promise((res) => {
        let gone = false;
        const end = () => {
          if (gone) return; gone = true; clearTimeout(timer);
          goals.forEach((g, i) => { const w = g.querySelector('.goalflash__well'), c = w.firstChild; if (rows[i] && c) { const p = centre(w); c.remove(); flyTo(c, p, rows[i].well, i * STAGGER.list, () => { rows[i].row.classList.remove('tgt--pop'); void rows[i].row.offsetWidth; rows[i].row.classList.add('tgt--pop'); }); } });
          ov.classList.add('goalflash--out'); setTimeout(() => { ov.remove(); res(); }, D.slow);
        };
        const timer = setTimeout(end, reducedMotion() ? D.celebrate : D.celebrate + D.dramatic);
        ov.addEventListener('click', end);
        this.cancelFlash = () => { gone = true; clearTimeout(timer); ov.remove(); res(); };
      });
    }
  };
}
