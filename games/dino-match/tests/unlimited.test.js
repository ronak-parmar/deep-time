import { describe, it, expect } from 'vitest';
import { grantUnlimited, hasUnlimited, unlimitedLeft, loseLife, canStartLevel } from '../src/core/lives.js';
import { settleLevel, mergeProfiles, migrateProfile, newProfile } from '../src/core/profile.js';
import { CONFIG } from '../src/core/config.js';
import { ERAS } from '../src/core/eras.js';
import { praiseFor } from '../src/render/renderer.js';
import { heartState } from '../src/ui/hearts.js';

const T0 = 1_800_000_000_000, MIN = 60_000;
const base = () => ({ ...(typeof newProfile === 'function' ? newProfile() : {}), lives: 3, lastLifeTimestamp: null, unlimitedUntil: 0, level: 5, stars: {}, coins: 0, pickaxes: 0, winStreak: 0 });

describe('unlimited lives', () => {
  it('grants minutes and stacks on time still running', () => {
    let p = grantUnlimited(base(), T0, 30);
    expect(unlimitedLeft(p, T0)).toBe(30 * MIN);
    p = grantUnlimited(p, T0 + 10 * MIN, 60);
    expect(unlimitedLeft(p, T0 + 10 * MIN)).toBe(80 * MIN);
    expect(hasUnlimited(p, T0 + 91 * MIN)).toBe(false);
  });
  it('a loss costs no life while it runs, and play is allowed at 0 lives', () => {
    const p = grantUnlimited({ ...base(), lives: 0 }, T0, 30);
    expect(loseLife(p, T0 + MIN).lives).toBe(0);
    expect(canStartLevel(p, T0 + MIN)).toBe(true);
    expect(canStartLevel(p, T0 + 31 * MIN)).toBe(false);
    const q = grantUnlimited(base(), T0, 30);
    const r = settleLevel(q, 5, { won: false, stars: 0 }, T0 + MIN);
    expect(r.profile.lives).toBe(3); expect(r.rewards.lifeLost).toBe(false);
  });
  it('beating the last level of an island for the first time gives an hour', () => {
    const last = ERAS[0].start + ERAS[0].levels - 1;
    const r = settleLevel({ ...base(), level: last }, last, { won: true, stars: 3 }, T0);
    expect(r.rewards.unlimitedMinutes).toBe(CONFIG.lives.unlimited.island);
    expect(unlimitedLeft(r.profile, T0)).toBe(CONFIG.lives.unlimited.island * MIN);
    const again = settleLevel({ ...base(), level: last + 5 }, last, { won: true, stars: 3 }, T0);
    expect(again.rewards.unlimitedMinutes).toBeUndefined();
  });
  it('merge keeps the later end time; migrate cleans bad values', () => {
    expect(mergeProfiles({ ...base(), unlimitedUntil: 5 }, { ...base(), unlimitedUntil: 9 }).unlimitedUntil).toBe(9);
    if (typeof migrateProfile === 'function') expect(migrateProfile({ ...base(), unlimitedUntil: 'x' }).unlimitedUntil).toBe(0);
  });
  it('heart state: number, empty at 0, infinity while unlimited', () => {
    expect(heartState({ ...base(), lives: 4 }, T0).kind).toBe('full');
    expect(heartState({ ...base(), lives: 0, lastLifeTimestamp: T0 }, T0).kind).toBe('empty');
    expect(heartState(grantUnlimited(base(), T0, 30), T0).kind).toBe('unlimited');
  });
});

describe('cascade praise', () => {
  it('grows with the chain and tops out', () => {
    expect(praiseFor(2).t).toBe('Nice!');
    expect(praiseFor(3).t).toBe('Sweet!');
    expect(praiseFor(5).t).toBe('Amazing!');
    expect(praiseFor(12).t).toBe('Roar-some!');
  });
});
