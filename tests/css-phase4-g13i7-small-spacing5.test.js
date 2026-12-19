// CSS Phase 4 G13i7 — small sheets spacing tail 5. The
// last token-convertible spacing literals in the small
// lane, all in ui-feedback.css, now use the existing
// half-step space tokens at identical values. Larger
// literals with no exact token stay. No new hex.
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

test('G13i7: half-step tokens carry the converted values', () => {
  const tokens = read('tokens.css');
  assert.ok(tokens.includes('--space-0-5: 2px'));
  assert.ok(tokens.includes('--space-1-5: 6px'));
});

test('G13i7: ui-feedback uses the half-step tokens', () => {
  const ui = strip(read('ui-feedback.css'));
  assert.equal(ui.split('var(--space-0-5)').length - 1, 6) // F7 badge padding; // customers chip/pill padding
  assert.equal(ui.split('var(--space-1-5)').length - 1, 15); // customers compact select + chip/pill padding
});

test('G13i7: no convertible spacing literal left in ui-feedback', () => {
  const vals = spacingPx('ui-feedback.css');
  assert.ok(vals.every((v) => !TOK.has(v)), vals.join(','));
  assert.equal(vals.length, 22); // F7 install fields gap // slot6 RTL: toolbar 17px pair is one padding-inline decl
});

test('G13i7: small-lane spacing census exhausted', () => {
  const all = SMALL.flatMap(spacingPx);
  assert.equal(all.length, 79); // F7 install fields gap // G13i7 spacing 5: 99 - 17 converted; slot6 RTL: payments-list 5px + ui-feedback toolbar 17px pairs now count once
  assert.equal(all.filter((v) => TOK.has(v)).length, 0);
});

test('G13i7: important census by sheet, load-bearing kept', () => {
  const bySheet = SMALL.map((f) =>
    strip(read(f)).split('!important').length - 1);
  // bulk-collect focus ring, inbox hidden guard, payments-list
  // compact floor, screen-router hidden/clip guards and
  // ui-feedback hidden/button-floor/delete/invalid guards:
  // audited per family, every flag stays load-bearing.
  assert.deepEqual(bySheet, [5, 0, 0, 0, 1, 2, 0, 16, 12]); // QC contrast title flag in bulk // G13u2: ui-feedback 20 -> 12
  assert.equal(bySheet.reduce((n, c) => n + c, 0), 36); // G13u2
});
