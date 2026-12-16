// AdPort: the only thing the game knows about ads. Two adapters: the mock (web, tests) and AdMob (Android build,
// @capacitor-community/admob, loaded lazily). Event names follow docs/02. See docs/20-ads.md.
export const AD_EVENTS = Object.freeze({
  levelStart: 'level_start',
  levelComplete: 'level_complete',
  levelFailed: 'level_failed',
  nearMiss: 'near_miss',
  streakBroken: 'streak_broken',
  boosterEmpty: 'booster_empty',
  rewardedOffer: 'rewarded_offer',       // payload: { kind: 'double_coins' | 'extra_moves' | 'refill_lives' }
  rewardedCompleted: 'rewarded_completed',
  livesEmpty: 'lives_empty',
  fossilComplete: 'fossil_complete'
});

// The mock never shows interstitials. Its rewarded ad "completes" after `delayMs` (set `completes:false` to test skips).
export function createMockAdPort({ log = false, delayMs = 700, completes = true } = {}) {
  const sent = [];
  return {
    sent,
    report(event, payload = {}) {
      sent.push({ event, payload });
      if (log) console.debug('[ads]', event, payload);
    },
    // kind: 'interstitial' | 'rewarded_offer'. The mock never shows anything.
    async requestDecision(kind) {
      return { kind, show: false };
    },
    async showRewarded() {
      await new Promise((r) => setTimeout(r, delayMs));
      return { completed: completes };
    },
    async maybeInterstitial() { return false; }
  };
}

// ---- AdMob ----------------------------------------------------------------------------------------------------
// Real IDs (AdMob app "Dino Match"). The app ID also goes in AndroidManifest.xml (apk.yml writes it).
export const ADMOB = Object.freeze({
  appId: 'ca-app-pub-5244654412310526~2506824278',
  rewarded: 'ca-app-pub-5244654412310526/2999272155',      // "Rewarded - extra moves" (used for every opt-in reward)
  interstitial: 'ca-app-pub-5244654412310526/6661691707',  // "Interstitial - between levels"
  // Google's public sample units: always fill, never earn, safe to tap. Used unless the build is live.
  testRewarded: 'ca-app-pub-3940256099942544/5224354917',
  testInterstitial: 'ca-app-pub-3940256099942544/1033173712'
});

// ---- Interstitial pacing -------------------------------------------------------------------------------------------
// Not tied to level numbers. An interstitial is EARNED by minutes of actual play and only spent at a happy, natural break
// (the player won and pressed Next/Home). Struggling players, new players, players who just chose a rewarded ad, and the
// first minutes of a session never see one. Persisted across launches (lifetime play, sessions, last ad time).
//   credit += playMinutes / (baseMinutes x mood)      mood: recent win rate (good 1.0, mixed 1.5, rough 2.5)
//   show when credit >= 1 and every guard passes; then credit = 0.
export const PACING = Object.freeze({
  baseMinutes: 4,            // a happy player sees at most ~1 interstitial per 4 minutes of real play
  minGapMs: 180000,          // never two within 3 minutes (wall clock)
  newPlayerMinutes: 20,      // no interstitials until 20 minutes of total play ...
  newPlayerSessions: 2,      // ... and a second visit
  sessionGraceMinutes: 3,    // none in the first 3 minutes of play in a session
  sessionGapMs: 600000,      // away 10+ minutes = a new session
  resumeGraceMs: 60000,      // none within a minute of coming back to the app
  afterRewardedMs: 300000,   // watching a rewarded ad buys 5 ad-free minutes
  perSession: 4, perHour: 5, // hard caps
  recent: 6,                 // results remembered for the mood
  levelCapMs: 480000         // one level counts at most 8 minutes of play (idle phone on a level)
});
const KEY = 'dm.adpace.v1';
const memStore = () => { const m = {}; return { get: (k) => m[k] ?? null, set: (k, v) => { m[k] = v; } }; };
const lsStore = () => { try { const ls = globalThis.localStorage; if (!ls) return memStore(); return { get: (k) => { try { return ls.getItem(k); } catch { return null; } }, set: (k, v) => { try { ls.setItem(k, v); } catch { /* full / blocked */ } } }; } catch { return memStore(); } };

export function createAdPolicy({ rules = PACING, store = lsStore(), now = () => Date.now() } = {}) {
  const R = rules;
  let st = { playMs: 0, sessions: 0, lastSeen: 0, lastInter: 0, credit: 0, results: [], shownAt: [] };
  try { const raw = store.get(KEY); if (raw) st = { ...st, ...JSON.parse(raw) }; } catch { /* corrupt: start fresh */ }
  let sessionPlayMs = 0, sessionShown = 0, levelStartAt = 0, lastWin = false, rescued = false, lastRewarded = -Infinity, resumedAt = -Infinity;
  const save = () => store.set(KEY, JSON.stringify(st));
  const touch = (t) => { if (!st.lastSeen || t - st.lastSeen > R.sessionGapMs) { st.sessions++; sessionPlayMs = 0; sessionShown = 0; } st.lastSeen = t; };
  touch(now()); save();
  const winRate = () => (st.results.length ? st.results.filter(Boolean).length / st.results.length : 1);
  const mood = () => {
    const r = st.results, losing = r.length >= 2 && !r.at(-1) && !r.at(-2);
    if (losing) return Infinity;                      // two losses in a row: no interstitials until a win
    const w = winRate(); return w >= 0.75 ? 1 : w >= 0.5 ? 1.5 : 2.5;
  };
  return {
    state: () => ({ ...st, sessionPlayMs, sessionShown, mood: mood() }),
    onEvent(event, payload = {}, t = now()) {
      touch(t);
      if (event === AD_EVENTS.levelStart) { levelStartAt = t; rescued = false; }
      else if (event === AD_EVENTS.levelComplete || event === AD_EVENTS.levelFailed) {
        const won = event === AD_EVENTS.levelComplete;
        const played = levelStartAt ? Math.min(R.levelCapMs, Math.max(0, t - levelStartAt)) : 0;
        levelStartAt = 0; st.playMs += played; sessionPlayMs += played; lastWin = won;
        st.results = [...st.results, won].slice(-R.recent);
        const m = mood(); if (Number.isFinite(m)) st.credit += played / 60000 / (R.baseMinutes * m);
      } else if (event === AD_EVENTS.nearMiss) rescued = true;                 // offered extra moves: a tense moment
      else if (event === AD_EVENTS.rewardedCompleted) lastRewarded = t;
      save();
    },
    resumed(t = now()) { resumedAt = t; touch(t); save(); },
    rewardedShown(t = now()) { lastRewarded = t; },
    interstitialShown(t = now()) { st.lastInter = t; st.credit = 0; sessionShown++; st.shownAt = [...st.shownAt.filter((x) => t - x < 3600000), t]; save(); },
    // Why not (for tests and debugging): '' means allowed.
    blockReason(t = now()) {
      if (!lastWin) return 'not after a win';
      if (rescued) return 'level needed rescuing';
      if (st.playMs < R.newPlayerMinutes * 60000 || st.sessions < R.newPlayerSessions) return 'new player';
      if (sessionPlayMs < R.sessionGraceMinutes * 60000) return 'session warm-up';
      if (t - resumedAt < R.resumeGraceMs) return 'just came back';
      if (t - lastRewarded < R.afterRewardedMs) return 'watched a rewarded ad';
      if (!Number.isFinite(mood())) return 'losing streak';
      if (t - st.lastInter < R.minGapMs) return 'too soon';
      if (sessionShown >= R.perSession) return 'session cap';
      if (st.shownAt.filter((x) => t - x < 3600000).length >= R.perHour) return 'hourly cap';
      if (st.credit < 1) return 'not enough play';
      return '';
    },
    allowInterstitial(_level, t = now()) { return this.blockReason(t) === ''; }
  };
}

// Wrap the AdMob plugin (or a fake in tests). Never throws: a failed load or show is "no ad" (rewarded: not completed).
export function wrapAdMob(plugin, { live = false, now = () => Date.now(), policy = createAdPolicy({ now }), log = false } = {}) {
  const sent = [];
  const ids = { rewarded: live ? ADMOB.rewarded : ADMOB.testRewarded, interstitial: live ? ADMOB.interstitial : ADMOB.testInterstitial };
  const opts = (adId) => ({ adId, isTesting: !live });
  let ready = null, interLoaded = null;
  const init = () => (ready ??= (async () => {
    try {
      await plugin.initialize({ initializeForTesting: !live, tagForUnderAgeOfConsent: false, maxAdContentRating: 'ParentalGuidance' });
      // UMP consent (EEA/UK): ask once if required; ads can still be requested afterwards with whatever was chosen
      try {
        const info = await plugin.requestConsentInfo();
        if (info && info.isConsentFormAvailable && info.status === 'REQUIRED') await plugin.showConsentForm();
      } catch { /* consent service unreachable: carry on */ }
      return true;
    } catch { return false; }
  })());
  const preloadInterstitial = () => (interLoaded ??= init().then((ok) => ok && plugin.prepareInterstitial(opts(ids.interstitial)).then(() => true, () => false)).then((ok) => { if (!ok) interLoaded = null; return ok; }));
  return {
    sent, ids, init,
    report(event, payload = {}) {
      sent.push({ event, payload });
      if (log) console.debug('[ads]', event, payload);
      policy.onEvent(event, payload, now());
      if (event === AD_EVENTS.levelComplete || event === AD_EVENTS.levelFailed) preloadInterstitial();
    },
    async requestDecision(kind) { return { kind, show: kind === 'interstitial' ? policy.allowInterstitial(0, now()) : true }; },
    policy,
    async showRewarded() {
      if (!(await init())) return { completed: false };
      let rewarded = false;
      const handles = [];
      try {
        handles.push(await plugin.addListener('onRewardedVideoAdReward', () => { rewarded = true; }));
        await plugin.prepareRewardVideoAd(opts(ids.rewarded));
        const closed = new Promise((res) => {
          Promise.all([
            plugin.addListener('onRewardedVideoAdDismissed', res),
            plugin.addListener('onRewardedVideoAdFailedToShow', res)
          ]).then((hs) => handles.push(...hs));
        });
        const item = await plugin.showRewardVideoAd();
        if (item && (item.amount > 0 || item.type)) rewarded = true;
        await Promise.race([closed, new Promise((r) => setTimeout(r, 1500))]);
      } catch { /* no fill, offline, closed early */ }
      finally { for (const h of handles) try { h && h.remove && h.remove(); } catch { /* ignore */ } }
      if (rewarded) policy.rewardedShown(now());
      return { completed: rewarded };
    },
    // Call between levels. Resolves true if an interstitial was shown (after it closes), false straight away otherwise.
    async maybeInterstitial(level) {
      if (!policy.allowInterstitial(level, now())) return false;
      if (!(await preloadInterstitial())) return false;
      interLoaded = null;
      try { await plugin.showInterstitial(); policy.interstitialShown(now()); return true; } catch { return false; }
    }
  };
}

// The real port: only on a native Android build with the plugin present; the module is loaded lazily, so the web
// build and the tests never need it. Live ads only when the build sets VITE_ADS_LIVE=1 (repository variable ADS_LIVE).
export async function createAdMobPort({ live = false } = {}) {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('AdMob')) return null;
    const { AdMob } = await import('@capacitor-community/admob');
    const port = wrapAdMob(AdMob, { live });
    port.init();
    try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') port.policy.resumed(); }); } catch { /* no document */ }
    return port;
  } catch {
    return null;
  }
}

// What main.js uses: starts as the mock (so the first screens never wait) and switches to AdMob once it is available.
export function createAdPort({ live = false, mock = createMockAdPort(), load = createAdMobPort } = {}) {
  let real = null;
  const ready = Promise.resolve(load({ live })).then((p) => { real = p; return !!p; }, () => false);
  const port = () => real || mock;
  return {
    ready,
    get native() { return !!real; },
    report: (e, p) => port().report(e, p),
    requestDecision: (k) => port().requestDecision(k),
    showRewarded: () => port().showRewarded(),
    maybeInterstitial: (level) => (real ? real.maybeInterstitial(level) : Promise.resolve(false))
  };
}
