// CSS Phase 4 G13h4 — small sheets spacing tail 1. The clip
// tail is exhausted except the G48a fence, so the small lane
// moves to spacing: every token-convertible spacing literal in
// bulk-collect.css (the half-step values) now uses the existing
// space tokens at identical values. Larger literals with no
// exact token stay. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const TOK = new Set([1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32]);
const spacingPx = (f) => {
  const css = strip(read(f)); const vals = [];
  for (const m of css.matchAll(/(?:^|[;{}])\s*([a-z-]+)\s*:\s*([^;{}]+)/g)) {
    const p = m[1];
    if (!(p === 'margin' || p === 'padding' || p === 'gap' ||
      p === 'row-gap' || p === 'column-gap' || p === 'inset' ||
      p === 'top' || p === 'right' || p === 'bottom' || p === 'left' ||
      /^(margin|padding|inset)-[a-z-]+$/.test(p))) continue;
    for (const x of m[2].matchAll(/(-?[\d.]+)px/g)) vals.push(Number(x[1]));
  }
  return vals;
};

test('G13h4: half-step tokens carry the converted values', () => {
  const tokens = read('tokens.css');
  assert.ok(tokens.includes('--space-0-5: 2px'));
  assert.ok(tokens.includes('--space-1-5: 6px'));
});

test('G13h4: bulk-collect spacing uses the half-step tokens', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.equal(bc.split('var(--space-1-5)').length - 1, 19);
  assert.equal(bc.split('var(--space-0-5)').length - 1, 15);
  assert.ok(bc.includes('.bc-mohalla-pills { display: flex; gap: var(--space-1-5);'));
  assert.ok(bc.includes('.bc-badge { display: inline-block; padding: var(--space-0-5) var(--space-2);'));
});

test('G13h4: bulk-collect has no convertible spacing literal left', () => {
  const vals = spacingPx('bulk-collect.css');
  assert.equal(vals.length, 4); // G13h4: 38 spacing px, 34 converted
  assert.ok(vals.every((v) => !TOK.has(v)), vals.join(','));
});

test('G13h4: small-lane spacing census', () => {
  const all = SMALL.flatMap(spacingPx);
  assert.equal(all.length, 79) // F7 install fields gap; // G13i7 spacing 5: 99 - 17 converted; slot6 RTL: payments-list 5px + ui-feedback toolbar 17px pairs now count once
  assert.equal(all.filter((v) => TOK.has(v)).length, 0); // G13i7 spacing 5 converted the last 17 in ui-feedback
});

test('G13h4: important census unchanged, load-bearing kept', () => {
  const total = SMALL.reduce((n, f) =>
    n + strip(read(f)).split('!important').length - 1, 0);
  assert.equal(total, 36); // QC contrast title flag // G13u2: 8 toast/delete flags demoted; hidden guards, focus ring, button floors stay
});
