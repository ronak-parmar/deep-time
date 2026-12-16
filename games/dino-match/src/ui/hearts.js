// Lives as ONE painted heart with the count inside (art/ui/hearts: full / empty / unlimited / broken), the painted digits on top,
// and a small timer under it: time to the next life, or the unlimited time left (with the infinity heart).
// Falls back to the glyph heart + "4/5" text when the art is missing.
import { h } from './dom.js';
import { glyph } from './glyphs.js';
import { urlOf } from '../render/art.js';
import { PaintedText } from './paintfont.js';
import { CONFIG } from '../core/config.js';
import { syncLives, nextLifeIn, unlimitedLeft } from '../core/lives.js';

export const heartUrl = (kind) => urlOf(`ui/hearts/${kind}.png`);
export const mmssLong = (ms) => { const t = Math.ceil(ms / 1000), hh = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return hh ? `${hh}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };

// The state the heart shows. kind: 'unlimited' | 'full' (1+ lives) | 'empty' (0)
export function heartState(profile, now) {
  const p = syncLives(profile, now), u = unlimitedLeft(p, now);
  if (u > 0) return { kind: 'unlimited', lives: p.lives, label: `Unlimited lives, ${mmssLong(u)} left`, timer: mmssLong(u) };
  const left = nextLifeIn(p, now);
  return { kind: p.lives > 0 ? 'full' : 'empty', lives: p.lives, label: `Lives ${p.lives} of ${CONFIG.lives.max}`, timer: left == null ? (p.lives >= CONFIG.lives.max ? 'Full' : '') : mmssLong(left) };
}

// size = heart width in px. Returns { el, update(profile, now) }.
export function LivesHeart({ size = 40, timer = true, id } = {}) {
  const img = h('img', { class: 'lheart__img', alt: '', draggable: 'false', width: size, height: size });
  const num = h('span', { class: 'lheart__n' });
  const pic = h('span', { class: 'lheart__pic', style: `width:${size}px;height:${size}px;--lh:${size}px` }, img, num);
  const time = h('span', { class: 'lheart__t caption dt-num' });
  const el = h('span', { class: 'lheart', id, role: 'status' }, pic, timer ? time : null);
  let last = '';
  const update = (profile, now) => {
    const s = heartState(profile, now), url = heartUrl(s.kind);
    el.setAttribute('aria-label', s.label);
    el.dataset.kind = s.kind;
    time.textContent = s.timer;
    const key = `${s.kind}|${s.lives}|${!!url}`;
    if (key === last) return; last = key;
    if (url) {
      img.src = url; img.hidden = false; pic.classList.remove('lheart__pic--glyph');
      num.replaceChildren(s.kind === 'unlimited' ? '' : PaintedText(String(s.lives), { em: 1, tint: s.kind === 'empty' ? 'grey' : null }));
    } else {   // no art: the old chip look
      img.hidden = true; pic.classList.add('lheart__pic--glyph');
      num.replaceChildren(glyph('heart', 16), s.kind === 'unlimited' ? ' ∞' : ` ${s.lives}/${CONFIG.lives.max}`);
    }
  };
  return { el, update };
}

// Big picture for screens (out of lives = broken heart).
export const BigHeart = (kind, size = 120) => {
  const url = heartUrl(kind);
  return url ? h('img', { class: 'lheart__big', src: url, alt: '', draggable: 'false', width: size, height: size })
    : h('div', { class: 'lives__hearts', 'aria-hidden': 'true' }, glyph('heart', 40));
};
