// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { findBackTarget, handleBack } from '../src/ui/backnav.js';

const page = (html) => { document.body.innerHTML = html; return document; };

describe('android back button', () => {
  it('dismisses Yuvi first', () => {
    const d = page('<main class="screen"><button id="back" aria-label="Back">b</button></main><div class="yuvi"><div class="yuvi__bubble">hi</div></div>');
    expect(findBackTarget(d).kind).toBe('yuvi');
  });
  it('closes the top dialog before leaving the screen', () => {
    const d = page('<main class="screen"><button id="isle-back">b</button></main><div class="scrim" role="dialog"><button class="kit-close" aria-label="Close">x</button></div>');
    const t = findBackTarget(d); expect(t.kind).toBe('dialog'); expect(t.el.className).toBe('kit-close');
  });
  it('a dialog with no way out swallows back (e.g. an ad loading)', () => {
    const d = page('<main class="screen"><button id="back">b</button></main><div class="scrim"><p>Loading ad</p></div>');
    expect(findBackTarget(d).kind).toBe('blocked');
  });
  it('on a screen presses its back button; hidden dialogs are ignored', () => {
    const d = page('<div class="scrim" hidden><button class="kit-close">x</button></div><main class="screen"><button id="isle-back">b</button></main>');
    const t = findBackTarget(d); expect(t.kind).toBe('screen'); expect(t.el.id).toBe('isle-back');
  });
  it('on the world map (nothing to go back to) minimises instead of quitting', () => {
    page('<main class="screen home map"><button id="play">Play</button></main>');
    const minimize = vi.fn();
    expect(handleBack({ minimize })).toBe('root'); expect(minimize).toHaveBeenCalled();
  });
  it('result popup: back = Home (its last secondary button)', () => {
    const d = page('<div class="scrim"><div class="dt-result"><button id="next" class="dt-btn dt-btn--primary">Next</button><button id="dig" class="dt-btn dt-btn--secondary">Dig</button><button id="home" class="dt-btn dt-btn--secondary">Home</button></div></div>');
    expect(findBackTarget(d).el.id).toBe('home');
  });
});
