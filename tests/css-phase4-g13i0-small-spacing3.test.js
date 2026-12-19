// CSS Phase 4 G13i0 — small sheets spacing tail 3. The
// sheet-by-sheet spacing lane continues: every
// token-convertible spacing literal in payments-inbox.css
// and payments-list.css now uses the existing space tokens
// at identical values. Larger literals with no exact token
// stay. No new hex.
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

test('G13i0: half-step tokens carry the converted values', () => {
  const tokens = read('tokens.css');
  assert.ok(tokens.includes('--space-0-25: 1px'));
  assert.ok(tokens.includes('--space-0-5: 2px'));
  assert.ok(tokens.includes('--space-1-5: 6px'));
});

test('G13i0: both sheets use the half-step tokens', () => {
  const inbox = strip(read('payments-inbox.css'));
  const list = strip(read('payments-list.css'));
  assert.equal(inbox.split('var(--space-0-5)').length - 1, 4);
  assert.equal(inbox.split('var(--space-1-5)').length - 1, 10);
  assert.equal(list.split('var(--space-0-25)').length - 1, 2);
  assert.equal(list.split('var(--space-0-5)').length - 1, 5);
  assert.equal(list.split('var(--space-1-5)').length - 1, 13);
  assert.ok(list.includes('#transactionsList { display: grid; gap: var(--space-1-5);'));
});

test('G13i0: neither sheet has a convertible spacing literal left', () => {
  for (const f of ['payments-inbox.css', 'payments-list.css']) {
    const vals = spacingPx(f);
    assert.ok(vals.every((v) => !TOK.has(v)), f + ' ' + vals.join(','));
  }
  assert.equal(spacingPx('payments-inbox.css').length, 13);
  assert.equal(spacingPx('payments-list.css').length, 4); // slot6 RTL logical phone padding
});

test('G13i0: small-lane spacing census', () => {
  const all = SMALL.flatMap(spacingPx);
  assert.equal(all.length, 79) // F7 install fields gap; // G13i7 spacing 5: 99 - 17 converted; slot6 RTL: payments-list 5px + ui-feedback toolbar 17px pairs now count once
  assert.equal(all.filter((v) => TOK.has(v)).length, 0); // G13i7 spacing 5 converted the last 17 in ui-feedback
});

test('G13i0: important census unchanged, load-bearing kept', () => {
  const total = SMALL.reduce((n, f) =>
    n + strip(read(f)).split('!important').length - 1, 0);
  assert.equal(total, 36); // QC contrast title flag // G13u2: 8 toast/delete flags demoted; hidden guards, focus ring, button floors stay
});
