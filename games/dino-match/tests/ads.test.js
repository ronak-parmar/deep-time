import { describe, it, expect } from 'vitest';
import { AD_EVENTS, ADMOB, PACING, createAdPolicy, wrapAdMob, createAdPort, createMockAdPort } from '../src/ports/ads.js';

// A fake AdMob plugin: records calls; listeners fire on show.
function fakePlugin({ rewardOnShow = true, loadFails = false, consent = 'NOT_REQUIRED' } = {}) {
  const calls = [], listeners = {};
  const p = {
    calls,
    async initialize(o) { calls.push(['initialize', o]); },
    async requestConsentInfo() { calls.push(['consentInfo']); return { status: consent, isConsentFormAvailable: true }; },
    async showConsentForm() { calls.push(['consentForm']); return { status: 'OBTAINED' }; },
    async addListener(name, fn) { (listeners[name] ||= []).push(fn); return { remove() { listeners[name] = listeners[name].filter((f) => f !== fn); } }; },
    async prepareRewardVideoAd(o) { calls.push(['prepareRewarded', o.adId, o.isTesting]); if (loadFails) throw new Error('no fill'); },
    async showRewardVideoAd() {
      calls.push(['showRewarded']);
      if (rewardOnShow) (listeners.onRewardedVideoAdReward || []).forEach((f) => f({ type: 'Reward', amount: 1 }));
      (listeners.onRewardedVideoAdDismissed || []).forEach((f) => f());
      return rewardOnShow ? { type: 'Reward', amount: 1 } : { type: '', amount: 0 };
    },
    async prepareInterstitial(o) { calls.push(['prepareInter', o.adId]); if (loadFails) throw new Error('no fill'); },
    async showInterstitial() { calls.push(['showInter']); }
  };
  return p;
}
const names = (p) => p.calls.map((c) => c[0]);

const MIN = 60000;
const mem = () => { const m = {}; return { get: (k) => m[k] ?? null, set: (k, v) => { m[k] = v; } }; };
// play `n` levels of `mins` minutes each, won or lost, starting at t; returns the new time
const play = (pol, t, n, mins, won = true) => { for (let i = 0; i < n; i++) { pol.onEvent(AD_EVENTS.levelStart, {}, t); t += mins * MIN; pol.onEvent(won ? AD_EVENTS.levelComplete : AD_EVENTS.levelFailed, {}, t); } return t; };
// a seasoned player: past the new-player gate (20 min, 2nd session), well into the session
const seasoned = (store = mem()) => { let t = 1e12; let pol = createAdPolicy({ store, now: () => t }); t = play(pol, t, 12, 2); t += 20 * MIN; pol = createAdPolicy({ store, now: () => t }); pol.resumed(t - 2 * MIN); t = play(pol, t, 3, 2); return { pol, t }; };

describe('ads: interstitial pacing (play time and mood, not level numbers)', () => {
  it('new players never see one', () => {
    let t = 1e12; const pol = createAdPolicy({ store: mem(), now: () => t });
    t = play(pol, t, 8, 2);   // 16 minutes, first session
    expect(pol.blockReason(t)).toBe('new player');
  });
  it('a happy, seasoned player earns one after enough play, then must earn the next', () => {
    let { pol, t } = seasoned();
    expect(pol.blockReason(t)).toBe('');
    pol.interstitialShown(t);
    t = play(pol, t, 1, 2);
    expect(pol.blockReason(t)).toBe('too soon');
    t = play(pol, t, 1, 1.5);
    expect(pol.blockReason(t)).toBe('not enough play');   // 3.5 min of play < 4 min credit
    t = play(pol, t, 1, 1);
    expect(pol.blockReason(t)).toBe('');
  });
  it('only after a win, never after a rescue or within 5 min of a rewarded ad', () => {
    let { pol, t } = seasoned();
    t = play(pol, t, 1, 1, false);
    expect(pol.blockReason(t)).toBe('not after a win');
    pol.onEvent(AD_EVENTS.levelStart, {}, t); pol.onEvent(AD_EVENTS.nearMiss, {}, t + MIN); t += 2 * MIN; pol.onEvent(AD_EVENTS.levelComplete, {}, t);
    expect(pol.blockReason(t)).toBe('level needed rescuing');
    t = play(pol, t, 1, 1); pol.onEvent(AD_EVENTS.rewardedCompleted, {}, t);
    expect(pol.blockReason(t + MIN)).toBe('watched a rewarded ad');
    expect(pol.blockReason(t + 6 * MIN)).toBe('');
  });
  it('struggling players get fewer: two losses in a row block them, a rough patch slows credit', () => {
    let { pol, t } = seasoned();
    pol.interstitialShown(t);
    t = play(pol, t, 2, 2, false);
    expect(pol.state().mood).toBe(Infinity);                    // two losses in a row: blocked, and that play earns nothing
    t = play(pol, t, 1, 2, true);
    expect(pol.state().mood).toBe(1.5);                         // 4 of the last 6 won: credit builds 1.5x slower
    t += PACING.minGapMs;                                       // 6 min of play since the ad, 2 of them blocked -> not enough yet
    expect(pol.blockReason(t)).toBe('not enough play');
  });
  it('caps per session and per hour, and remembers across launches', () => {
    const store = mem(); let { pol, t } = seasoned(store);
    for (let i = 0; i < PACING.perSession; i++) { t = play(pol, t, 3, 2); t += PACING.minGapMs; t = play(pol, t, 1, 1); expect(pol.blockReason(t)).not.toBe('session cap'); pol.interstitialShown(t); }
    t = play(pol, t, 3, 2); t += PACING.minGapMs;
    expect(['session cap', 'hourly cap']).toContain(pol.blockReason(t));
    const again = createAdPolicy({ store, now: () => t });
    expect(again.state().playMs).toBeGreaterThan(30 * MIN);
  });
});

describe('ads: AdMob adapter', () => {
  it('uses Google test units unless live, and real units when live', async () => {
    const t = fakePlugin(); await wrapAdMob(t).showRewarded();
    expect(t.calls.find((c) => c[0] === 'prepareRewarded').slice(1)).toEqual([ADMOB.testRewarded, true]);
    const l = fakePlugin(); await wrapAdMob(l, { live: true }).showRewarded();
    expect(l.calls.find((c) => c[0] === 'prepareRewarded').slice(1)).toEqual([ADMOB.rewarded, false]);
    expect(ADMOB.appId).toMatch(/^ca-app-pub-\d+~\d+$/);
  });

  it('a watched rewarded ad completes; a skipped or failed one does not, and nothing throws', async () => {
    expect(await wrapAdMob(fakePlugin()).showRewarded()).toEqual({ completed: true });
    expect(await wrapAdMob(fakePlugin({ rewardOnShow: false })).showRewarded()).toEqual({ completed: false });
    expect(await wrapAdMob(fakePlugin({ loadFails: true })).showRewarded()).toEqual({ completed: false });
  });

  it('asks for consent only when required', async () => {
    const a = fakePlugin(); await wrapAdMob(a).init();
    expect(names(a)).not.toContain('consentForm');
    const b = fakePlugin({ consent: 'REQUIRED' }); await wrapAdMob(b).init();
    expect(names(b)).toContain('consentForm');
  });

  it('interstitial: preloaded at level end, shown between levels only when the policy allows', async () => {
    let t = 1e9;
    const p = fakePlugin(), port = wrapAdMob(p, { now: () => t });
    const { pol } = seasoned();
    const port2 = wrapAdMob(p, { now: () => t, policy: pol });
    expect(await port.maybeInterstitial(20)).toBe(false);            // fresh player: nothing
    t = pol.state().lastSeen;
    expect(await port2.maybeInterstitial(20)).toBe(true);            // earned
    expect(names(p).filter((n) => n === 'showInter')).toHaveLength(1);
    expect(await port2.maybeInterstitial(21)).toBe(false);           // spent
  });
});

describe('ads: port used by main.js', () => {
  it('stays the mock when AdMob is not available (web, tests) and never shows interstitials', async () => {
    const port = createAdPort({ load: async () => null, mock: createMockAdPort({ delayMs: 0 }) });
    await port.ready;
    expect(port.native).toBe(false);
    expect(await port.showRewarded()).toEqual({ completed: true });
    expect(await port.maybeInterstitial(50)).toBe(false);
  });
  it('switches to AdMob once loaded', async () => {
    const p = fakePlugin();
    const port = createAdPort({ load: async () => wrapAdMob(p) });
    await port.ready;
    expect(port.native).toBe(true);
    expect(await port.showRewarded()).toEqual({ completed: true });
    expect(names(p)).toContain('showRewarded');
  });
});
