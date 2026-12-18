// Slot6 (local prep during GitHub rate-limit; PR after #2697, the
// new-customer-tag patch and the customer-import patch):
// payments-inbox.css Urdu RTL logical sides. The KPI highlight and
// wallet-review accents were physical border-left, the inbox table
// was text-align:left, the wallet-review side column was pushed by
// margin-left:auto and the duplicate list indented with
// padding-left — in Urdu (dir=rtl) accents sat on the far edge and
// the side column hugged the start. All seven declarations are now
// logical; LTR values are unchanged. Tracked uppercase labels
// (kpi-label, table th, wallet-review h4) also drop English
// letter-spacing in RTL so WebKit keeps Urdu letter joins
// (eyebrow precedent, nav.css).
// Deliberate remainders, pinned: kpi-value letter-spacing:-0.3px
// (numeric amount tightening, no Urdu joins to break);
// text-align:center x1 (empty state); the two 135deg KPI tint
// gradients stay physical (4% decorative tint, the accent border
// carries the meaning; flipping needs duplicated colour-mix
// declarations — a later ride may revisit).
// Fixture data: none — pure CSS-source assertions.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../payments-inbox.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('slot6 inbox: no physical side remains in payments-inbox.css', () => {
  for (const bad of ['margin-left', 'margin-right', 'padding-left',
    'padding-right', 'border-left', 'border-right',
    'text-align: left', 'text-align: right']) {
    assert.ok(!css.includes(bad), `physical ${bad} remains`);
  }
  assert.ok(!/(?<![\w-])left\s*:/.test(css), 'physical left: remains');
  assert.ok(!/(?<![\w-])right\s*:/.test(css), 'physical right: remains');
});

test('slot6 inbox: accents ride inline-start, colours kept', () => {
  assert.ok(css.includes('.easypaisa-kpi-card.highlight-green {\n  border-inline-start: var(--border-width-5) solid var(--green);'));
  assert.ok(css.includes('.easypaisa-kpi-card.highlight-blue {\n  border-inline-start: var(--border-width-5) solid var(--color-slate-500);'));
  assert.ok(css.includes('border-inline-start: var(--border-width-5) solid var(--ds-brand);'));
  assert.equal((css.match(/border-inline-start/g) || []).length, 3);
});

test('slot6 inbox: table, side column and dup indent are logical', () => {
  assert.ok(css.includes('.easypaisa-table {\n  width: 100%;\n  border-collapse: collapse;\n  text-align: start;'));
  assert.ok(css.includes('margin-inline-start: auto;'));
  assert.ok(css.includes('padding-inline-start: 18px;'));
});

test('slot6 inbox: Urdu tracking reset, deliberate remainders pinned', () => {
  assert.ok(css.includes('[dir="rtl"] .easypaisa-kpi-card .kpi-label,\n[dir="rtl"] .easypaisa-table th,\n[dir="rtl"] .wallet-review-group h4 { letter-spacing: normal; }'));
  assert.equal((css.match(/letter-spacing: 0\.5px;/g) || []).length, 3);
  assert.equal((css.match(/letter-spacing: -0\.3px;/g) || []).length, 1);
  assert.equal((css.match(/text-align: center;/g) || []).length, 1);
  assert.equal((css.match(/linear-gradient\(135deg/g) || []).length, 2);
});
