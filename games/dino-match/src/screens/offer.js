import { h } from '../ui/dom.js';
import { Ribbon } from '../ui/kit.js';
import { Button, RewardButton, watchAd } from '../ui/components.js';
import { glyph } from '../ui/glyphs.js';
import { leftLabel } from '../core/targets.js';
import { objectiveIcon } from '../ui/objectives.js';

// Near-miss offer over the board: +N moves for coins or a rewarded ad (mock). Declining shows the Lose screen.
export function mountOffer(root, { offer, progress, coins, ads, onCoins, onAd, onDecline }) {
  const afford = coins >= offer.coinCost;
  const adBtn = RewardButton({ benefit: `Get ${offer.extraMoves} more moves`, id: 'offer-ad' });
  adBtn.addEventListener('click', async () => { if (await watchAd(ads, adBtn)) onAd(); });
  const left = (progress || []).filter((t) => !t.done);
  const card = h('div', { class: 'dt-modal__card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'offer-title' },
    Ribbon('So close!', 'offer-title', 'orange'),
    h('p', { class: 'body offer__lead' }, left.length ? 'Only this much left:' : 'Almost there!'),
    h('ul', { class: 'remaining offer__left', id: 'offer-left' }, ...left.map((t) => h('li', { class: 'offer__goal', 'aria-label': leftLabel(t) },
      h('span', { class: 'result__well' }, objectiveIcon(t, 30)), h('span', { class: 'heading dt-num' }, String(Math.max(0, t.n - t.got)))))),
    h('p', { class: 'body-small offer__keep' }, `Get ${offer.extraMoves} more moves and keep your progress!`),
    h('div', { class: 'dt-modal__actions' },
      Button({ id: 'offer-coins', disabled: !afford, onClick: onCoins, label: `${offer.extraMoves} more moves for ${offer.coinCost} coins` }, `+${offer.extraMoves} moves · `, glyph('coin', 20), ` ${offer.coinCost}`),
      afford ? null : h('p', { class: 'body-small dim' }, `You have ${coins} coins.`),
      h('div', { class: 'lives__gap' }),
      adBtn,
      Button({ variant: 'secondary', id: 'offer-no', onClick: onDecline }, 'No thanks')));
  const el = h('div', { class: 'scrim' }, card);
  root.append(el);
  el.querySelector(afford ? '#offer-coins' : '#offer-ad')?.focus({ preventScroll: true });
  return { el, destroy() { el.remove(); } };
}
