// CSS Phase 4 G47e — components breakpoint + container tail 2,
// components.css lane closure audit. Census at base: every media
// width already sat on the de-facto set (only the phone, tablet
// and lineman steps remain in this sheet), every scroll container
// already contained its overscroll, and the long-list rows already
// skip offscreen rendering. The one remaining tail was four bare
// viewport-height caps on scroll lists, which jump when the mobile
// browser chrome shows or hides; they now ride the dynamic unit
// the small lane already adopted. These pins close the lane.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('G47e: every components width sits on the de-facto breakpoint set', () => {
  const allowed = new Set([380, 480, 620, 640, 700, 900, 1150]);
  const css = strip(read('components.css'));
  const widths = [...css.matchAll(/@media[^{]*?(\d+)px/g)].map((m) => Number(m[1]));
  assert.ok(widths.length > 0);
  for (const w of widths) assert.ok(allowed.has(w), `components.css: off-set width ${w}`);
});

test('G47e: scroll-list caps ride the dynamic viewport unit', () => {
  const css = strip(read('components.css'));
  assert.ok(css.includes('.welcome-slip-preview { max-height: 46dvh;'));
  assert.ok(css.includes('.bci-rows { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); max-height: 50dvh;'));
  assert.ok(css.includes('.prelock-list { display: flex; flex-direction: column; gap: var(--space-2); max-height: 46dvh;'));
  assert.ok(css.includes('.speed-entry-rows { display: grid; gap: var(--space-2); max-height: 46dvh;'));
  assert.ok(!/(?<![a-z])\d+(?:\.\d+)?vh\b/.test(css), 'bare vh cap remains');
});

test('G47e: every scroll container contains its overscroll', () => {
  const css = strip(read('components.css'));
  let scrolls = 0;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/overflow(?:-[xy])?:\s*(?:auto|scroll)/.test(m[2])) {
      scrolls += 1;
      assert.ok(m[2].includes('overscroll-behavior'), `uncontained scroll: ${m[1].trim().slice(-60)}`);
    }
  }
  assert.ok(scrolls >= 16);
});

test('G47e: long-list rows skip offscreen rendering', () => {
  const css = strip(read('components.css'));
  for (const sel of ['.ticket-card', '.group-billing-member', '.bci-row', '.prelock-row',
    '.speed-entry-row', '.register-row', '.lineman-card', '.complaint-register-card',
    '.inventory-stock-card, .inventory-log-card']) {
    let found = false;
    for (let i = css.indexOf(sel + ' {'); i >= 0; i = css.indexOf(sel + ' {', i + 1)) {
      if (css.slice(i, css.indexOf('}', i)).includes('content-visibility: auto')) found = true;
    }
    assert.ok(found, sel);
  }
});

test('G47e: no new hex in components.css', () => {
  const css = strip(read('components.css'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css));
});
