import { h } from '../ui/dom.js';
import { Panel } from '../ui/kit.js';
import { Button, RewardButton, watchAd, mmss } from '../ui/components.js';
import { glyph } from '../ui/glyphs.js';
import { CONFIG } from '../core/config.js';
import { syncLives, nextLifeIn, hasUnlimited } from '../core/lives.js';
import { BigHeart } from '../ui/hearts.js';

// Out of lives: the broken heart, the countdown to the next life, then the ways back in:
// a rewarded ad (full refill), coins (full refill), coins for 30 minutes of unlimited lives. Dig site / Home in a small row.
// Rewarded only, never a forced ad. Play appears once a life is back (or unlimited lives run).
export function mountOutOfLives(root, { profile, level, now, ads, onPlay, onDig, onHome, onRefillCoins, onRefillAd, onUnlimitedCoins }) {
  let current = profile;
  const U = CONFIG.lives.unlimited;
  const timer = h('p', { class: 'title dt-num lives__timer', id: 'countdown', role: 'timer' });
  const note = h('p', { class: 'body-small dim lives__note' });
  const play = Button({ full: true, id: 'play', onClick: onPlay }, `Play level ${level}`);
  const adBtn = RewardButton({ benefit: 'Refill all lives', id: 'refill-ad' });
  adBtn.addEventListener('click', async () => { if (await watchAd(ads, adBtn)) onRefillAd(); });
  const coinBtn = Button({ variant: 'secondary', full: true, id: 'refill-coins', onClick: () => onRefillCoins() });
  const unlBtn = onUnlimitedCoins ? Button({ variant: 'secondary', full: true, id: 'unlimited-coins', onClick: () => onUnlimitedCoins() }) : null;
  const heart = h('div', { class: 'lives__heart', 'aria-hidden': 'true' });
  const refresh = () => {
    const t = now(), p = syncLives(current, t), left = nextLifeIn(p, t);
    const has = p.lives > 0 || hasUnlimited(p, t);
    heart.replaceChildren(BigHeart(has ? (hasUnlimited(p, t) ? 'unlimited' : 'full') : 'broken', 128));
    timer.textContent = has ? 'Ready to play!' : mmss(left ?? 0);
    timer.classList.toggle('lives__timer--ready', has);
    note.textContent = has ? 'You can play again.' : 'until your next life.';
    play.hidden = !has;
    adBtn.hidden = has; coinBtn.hidden = has; if (unlBtn) unlBtn.hidden = has;
    const afford = current.coins >= CONFIG.lives.refillCoins;
    coinBtn.disabled = !afford;
    coinBtn.replaceChildren(glyph('coin', 20), ` Refill · ${CONFIG.lives.refillCoins}`);
    coinBtn.setAttribute('aria-label', afford ? `Refill all lives for ${CONFIG.lives.refillCoins} coins` : `Refill costs ${CONFIG.lives.refillCoins} coins, you have ${current.coins}`);
    if (unlBtn) {
      unlBtn.disabled = current.coins < U.shopCoins;
      unlBtn.replaceChildren(glyph('coin', 20), ` ∞ ${U.shopMinutes} min · ${U.shopCoins}`);
      unlBtn.setAttribute('aria-label', `Unlimited lives for ${U.shopMinutes} minutes, ${U.shopCoins} coins`);
    }
  };
  refresh();
  const iv = setInterval(refresh, 1000);
  const el = h('main', { class: 'screen lives' },
    Panel({ title: 'Out of lives', class: 'lives__panel', label: 'Out of lives' },
      heart, timer, note,
      play, adBtn, coinBtn, unlBtn,
      h('div', { class: 'lives__row' },
        Button({ variant: 'secondary', id: 'dig', onClick: onDig }, 'Dig site'),
        Button({ variant: 'secondary', id: 'home', onClick: onHome }, 'Home'))));
  root.append(el);
  return { el, update(p) { current = p; refresh(); }, destroy() { clearInterval(iv); el.remove(); } };
}
