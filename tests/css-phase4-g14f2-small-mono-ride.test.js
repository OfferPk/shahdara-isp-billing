// CSS Phase 4 G14f2 — small mono ride. The two literal
// mono stacks the small-sheet tail audit (G14e8) pinned
// in payments-inbox.css — the extended Monaco/Consolas
// stack on the transaction badge and the short
// ui-monospace stack on the phone number — ride the
// exact tokens G14f0 named for them. Each token is
// defined once in :root and never redefined for dark
// or print, so both sites render the identical stack
// in either theme. No visual change, no new hex,
// parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SHEETS = ['bulk-collect.css', 'customer-import.css',
  'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css',
  'ui-feedback.css'];
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const inbox = strip(read('payments-inbox.css'));
const css = SHEETS.map((s) => strip(read(s))).join('\n');
const count = (text, re) => (text.match(re) || []).length;

test('G14f2-1: both inbox sites ride their exact tokens', () => {
  assert.match(inbox,
    /\.col-txnid \.txnid-badge \{[^}]*font-family: var\(--font-mono-extended\);/);
  assert.match(inbox,
    /\.col-party \.phone-num \{[^}]*font-family: var\(--font-mono-short\);/);
  assert.equal(count(inbox, /var\(--font-mono-extended\)/g), 1);
  assert.equal(count(inbox, /var\(--font-mono-short\)/g), 1);
  // The plain mono token is not ridden here: neither
  // stack equals it, so fallback resolution is kept.
  assert.equal(count(inbox, /var\(--font-mono\)/g), 0);
  assert.equal(count(inbox, /var\(--font-mono-generic\)/g), 0);
});

test('G14f2-2: token values are the stacks that were literal', () => {
  assert.match(tokens,
    /--font-mono-extended: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;/);
  assert.match(tokens,
    /--font-mono-short: ui-monospace, monospace;/);
  assert.equal(count(tokens, /--font-mono-extended:/g), 1);
  assert.equal(count(tokens, /--font-mono-short:/g), 1);
});

test('G14f2-3: no literal mono stack remains in the small sheets', () => {
  for (const s of SHEETS) {
    assert.equal(count(strip(read(s)), /monospace/g), 0, s);
  }
  assert.deepEqual(
    [...inbox.matchAll(/font-family:\s*([^;]+);/g)].map((m) => m[1].trim()),
    ['var(--font-mono-extended)', 'var(--font-mono-short)']);
});

test('G14f2-4: var census gains exactly the two rides', () => {
  // QC dark/date-chip overrides in bulk-collect add eight var reads.
  assert.equal(count(css, /var\(--/g), 1923 /* customers-scroll-ship screen-router vars +5 on 1918 */ /* named-bug batch ui-feedback vars +8 on 1910 */); // Customers E ui-feedback +3 and F7 install disclosure +10 var reads; QC contrast nine + customers compact rows and stack disclosures twenty-one
  assert.equal(count(css, /var\(--font-mono-extended\)/g), 1);
  assert.equal(count(css, /var\(--font-mono-short\)/g), 1);
  assert.equal(count(css, /var\(--font-mono\)/g), 1);
});

test('G14f2-5: sheet fences unmoved by the ride', () => {
  assert.equal(count(css, /#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(css, /!important/g), 36); // QC contrast title flag
  assert.equal(count(css, /overflow-wrap: anywhere/g), 427);
  assert.equal(count(css, /rgba\(/g), 1);
});
