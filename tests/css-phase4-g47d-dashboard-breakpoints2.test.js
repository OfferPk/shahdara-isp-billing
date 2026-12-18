// CSS Phase 4 G47d — dashboard breakpoint + container tail,
// second slice. Census at base: every dashboard width already
// sits on the de-facto breakpoint set (the 800 step joined it in
// G26), every scroll container already contains overscroll, and
// the long-list rows already skip offscreen rendering, so this
// slice takes what remained: the last bare viewport-height units
// (one 70 and four 90 modal caps) ride the dynamic unit like
// the worklist small-screen cap. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('G47d: no bare viewport-height unit remains in dashboard.css', () => {
  assert.ok(!/(?<!d)vh\b/.test(css), 'bare vh remains');
  assert.equal(css.split('max-height: 70dvh;').length - 1, 1);
  assert.equal(css.split('max-height: 90dvh;').length - 1, 4);
});

test('G47d: modal caps ride dvh in place', () => {
  for (const sel of ['#workListModal', '.worklist-modal-inner',
    '#staffPerformanceModal', '.staff-perf-modal-inner']) {
    const block = css.match(new RegExp(sel.replace('#', '#') + ' \\{[^}]*\\}'))[0];
    assert.ok(block.includes('max-height: 90dvh;'), sel);
  }
});

test('G47d: every width breakpoint sits on the de-facto set', () => {
  const widths = [...css.matchAll(/@media \(max-width: (\d+)px\)/g)].map((m) => Number(m[1]));
  assert.ok(widths.length > 0);
  for (const w of widths) assert.ok([380, 480, 620, 640, 700, 800, 900, 1150].includes(w), String(w));
});

test('G47d: every scroll container contains overscroll', () => {
  const blocks = css.match(/[^{}]+\{[^{}]*\}/g) || [];
  const scrollers = blocks.filter((b) => /overflow(-x|-y)?: (auto|scroll);/.test(b));
  assert.ok(scrollers.length > 0);
  for (const b of scrollers) assert.ok(b.includes('overscroll-behavior'), b.slice(0, 80));
});

test('G47d: long-list rows skip offscreen rendering with intrinsic size', () => {
  // .recent-payment-row dropped: 3 rows only, 24px reserve vs ~56px real height jumped on scroll.
  const rows = ['.worklist-item', '.power-outage-item',
    '.expired-hold-row', '.upsell-row', '.hwaudit-row', '.revleak-row',
    '.winback-row', '.advance-holder-row'];
  for (const sel of rows) {
    const block = css.match(new RegExp('\\' + sel + ' \\{[^}]*\\}'))[0];
    assert.ok(block.includes('content-visibility: auto;'), sel);
    assert.match(block, /contain-intrinsic-size: auto (?:\d+px|var\(--space-6\)|calc\(var\(--space-6\) \+ var\(--space-0-5\)\)|calc\(var\(--btn-min-h\) - var\(--space-0-25\)\)|calc\(var\(--space-8\) - var\(--space-0-25\)\)|calc\(var\(--space-8\) \+ var\(--space-1-5\)\));/, sel); // slot4 intrinsic rows: 38px reserve rides the scale sum
  }
});
