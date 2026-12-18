// Slot 4 dashboard intrinsic row reserve: the seven two-line
// dashboard rows (name 13px + sub 12px at body line-height 1.5
// + 1px gap = 38.5px content) reserved only 24-31px offscreen
// via contain-intrinsic-size, so each row grew 7.5-14.5px when
// first scrolled into view and everything below jumped. All
// seven now reserve calc(var(--space-8) + var(--space-1-5))
// = 38px. Space tokens are defined once and never flip for
// dark or print, so both themes reserve identically. The
// worklist item keeps its 43px reserve: its content is
// wrap-dependent (44px buttons on one line, two lines at
// 360px), so no single reserve is right at every width.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = read('tokens.css');

function rule(sel) {
  const i = css.indexOf(sel + ' {');
  assert.ok(i >= 0, sel + ' present');
  return css.slice(i, css.indexOf('}', i));
}

const ROWS = ['.power-outage-item', '.expired-hold-row', '.upsell-row',
  '.hwaudit-row', '.revleak-row', '.winback-row', '.advance-holder-row'];
const RESERVE = 'contain-intrinsic-size: auto calc(var(--space-8) + var(--space-1-5));';

test('slot4: seven two-line rows reserve their real content height', () => {
  for (const sel of ROWS) {
    const body = rule(sel);
    assert.ok(body.includes('content-visibility: auto;'), sel);
    assert.ok(body.includes(RESERVE), sel);
  }
  assert.equal((css.match(/contain-intrinsic-size: auto calc\(var\(--space-8\) \+ var\(--space-1-5\)\);/g) || []).length, 7);
});

test('slot4: under-reserves are gone, worklist reserve untouched', () => {
  assert.ok(!css.includes('contain-intrinsic-size: auto var(--space-6);'));
  assert.ok(!css.includes('contain-intrinsic-size: auto calc(var(--space-6) + var(--space-0-5));'));
  assert.ok(!css.includes('contain-intrinsic-size: auto calc(var(--space-8) - var(--space-0-25));'));
  assert.ok(rule('.worklist-item').includes(
    'contain-intrinsic-size: auto calc(var(--btn-min-h) - var(--space-0-25));'));
});

test('slot4: reserve tokens exact and theme-invariant', () => {
  for (const [name, value] of [['--space-8', '32px'], ['--space-1-5', '6px']]) {
    const defs = [...tokens.matchAll(new RegExp(`${name}\\s*:\\s*([^;]+);`, 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), value, name);
  }
});
