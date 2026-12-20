// CSS Phase 4 G14e8 — small sheets tail audit (z / rgba /
// mono). The nine small sheets' z-index already rides
// tokens at all seven sites; the sole rgba is the
// bulk-collect no-color-mix focus-ring fallback and stays
// (a color-mix ride would defeat the fallback). Of the
// three literal mono stacks, the customer-import textarea
// stack equals the mono token named in G14d7 and rides it
// here; the two payments-inbox stacks do not match it
// exactly and stay pinned until a naming decision.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SHEETS = ['bulk-collect.css', 'customer-import.css',
  'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css',
  'ui-feedback.css'];
const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const perSheet = Object.fromEntries(SHEETS.map((s) => [s, read(s)]));
const css = SHEETS.map((s) => perSheet[s]).join('\n');
const tokens = read('tokens.css');
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);
const count = (text, re) => (text.match(re) || []).length;
const values = (prop) => decls.filter(([p]) => p === prop).map(([, v]) => v);

test('G14e8: z-index token-only at all seven sites, steps named once', () => {
  assert.deepEqual(values('z-index').sort(), [
    'var(--z-1030)', 'var(--z-2)', 'var(--z-20)', 'var(--z-5)',
    'var(--z-6)', 'var(--z-9)', 'var(--z-toast)',
  ]);
  for (const step of ['--z-1030', '--z-2', '--z-20', '--z-5',
    '--z-6', '--z-9', '--z-toast']) {
    assert.equal(count(tokens, new RegExp(`${step}:`, 'g')), 1, step);
  }
  // Four sheets carry no z at all; none carries a literal.
  for (const s of ['bulk-collect.css', 'customer-import.css',
    'field-view.css', 'new-customer-tag.css',
    'payments-inbox.css']) {
    assert.equal(count(perSheet[s], /z-index/g), 0, s);
  }
});

test('G14e8: sole rgba is the bulk no-color-mix fallback, stays', () => {
  assert.equal(count(css, /rgba\(/g), 1);
  assert.equal(count(css, /\brgb\(/g), 0);
  // Inside the @supports-not-color-mix guard, exact success
  // token at fourteen percent; riding color-mix here would
  // remove the ring in exactly the browsers it serves.
  assert.match(perSheet['bulk-collect.css'],
    /@supports not \(color: color-mix\(in srgb, red 50%, transparent\)\) \{[^}]*box-shadow: 0 0 0 3px rgba\(5, 150, 105, 0\.14\) !important;/);
  for (const s of SHEETS.filter((x) => x !== 'bulk-collect.css')) {
    assert.equal(count(perSheet[s], /rgba?\(/g), 0, s);
  }
});

test('G14e8: exact mono stack rides the token in customer-import', () => {
  assert.equal(count(css, /var\(--font-mono\)/g), 1);
  assert.match(perSheet['customer-import.css'],
    /font: 500 var\(--text-px-15\)\/var\(--leading-1-5\) var\(--font-mono\);/);
  assert.equal(count(perSheet['customer-import.css'], /monospace/g), 0);
  // The token value is the stack that was literal here.
  assert.match(tokens,
    /--font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;/);
  assert.equal(count(tokens, /--font-mono:/g), 1);
});

test('G14e8: payments-inbox mono stacks are not the token, stay', () => {
  // G14f2 re-pin: both stacks now ride the exact tokens
  // G14f0 named for them; no literal stack remains.
  assert.deepEqual(
    [...perSheet['payments-inbox.css']
      .matchAll(/font-family:\s*([^;]+);/g)].map((m) => m[1].trim()),
    ['var(--font-mono-extended)', 'var(--font-mono-short)']);
  assert.equal(count(tokens,
    /--font-mono-extended: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;/g), 1);
  assert.equal(count(tokens,
    /--font-mono-short: ui-monospace, monospace;/g), 1);
  assert.equal(count(perSheet['payments-inbox.css'],
    /var\(--font-mono\)/g), 0);
  // G14f2: payments-inbox included — literal mono is
  // gone from every small sheet.
  for (const s of SHEETS) {
    assert.equal(count(perSheet[s], /monospace/g), 0, s);
  }
});

test('G14e8: sheet fences unmoved by the audit', () => {
  assert.equal(count(css, /#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(css, /!important/g), 36); // QC contrast title flag
  assert.equal(count(css, /overflow-wrap: anywhere/g), 427);
  // G14f2: two more mono rides over the audit total.
  // QC dark/date-chip overrides in bulk-collect add eight var reads.
  assert.equal(count(css, /var\(--/g), 1923 /* customers-scroll-ship screen-router vars +5 on 1918 */ /* named-bug batch ui-feedback vars +8 on 1910 */); // Customers E ui-feedback +3 and F7 install disclosure +10 var reads; QC contrast nine + customers compact rows and stack disclosures twenty-one
});
