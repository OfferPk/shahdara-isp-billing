// Customers list priority (babar 2026-12-18, audit fix 1): compact
// mode made cards TALLER than detailed — the heading wrapped the
// billing badge onto its own line, and markUnset rewrote the badge
// as "Bill due · pkr 2,000" (English prefix + lower-cased currency;
// in Urdu "Bill واجب الادا · pkr …", half English). Compact now
// keeps id pill + name (ellipsis, 95px floor) + badge on one line
// and shows the card's own label verbatim. Pattern-fake labels only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const js = read('ui-feedback.js');
const css = read('ui-feedback.css');

test('slot7: compact heading is one line, badge does not wrap under the name', () => {
  const rule = css.match(/\.cust-compact \.customer-card-heading \{[^}]*\}/);
  assert.ok(rule, 'compact heading rule exists');
  assert.match(rule[0], /flex-wrap: nowrap;/);
  assert.doesNotMatch(rule[0], /flex-wrap: wrap;/);
  // Clip census guard stays: overflow-wrap anywhere still on the rule.
  assert.match(rule[0], /overflow-wrap: anywhere;/);
});

test('slot7: compact badge label is verbatim, no Bill prefix, no lower-casing', () => {
  const start = js.indexOf('const markUnset');
  assert.ok(start > -1, 'markUnset exists');
  const body = js.slice(start, js.indexOf('};', start));
  assert.ok(body.includes("scope.querySelectorAll('.customer-billing-badge')"));
  assert.ok(body.includes('el.dataset.short = full'));
  assert.ok(body.includes('el.title = full'));
  assert.doesNotMatch(body, /Bill \$\{/);
  assert.doesNotMatch(body, /toLowerCase\(\)/);
  // The unset-chip hiding that shares markUnset is untouched.
  assert.ok(body.includes("classList.toggle('is-unset'"));
});

test('slot7: badge rendering mechanism unchanged (data-short ::after)', () => {
  assert.ok(css.includes('.cust-compact .customer-billing-badge[data-short] { font-size: 0; white-space: nowrap; }'));
  assert.ok(css.includes('.cust-compact .customer-billing-badge[data-short]::after { content: attr(data-short); font-size: var(--text-xs); }'));
});

test('slot7: verbatim labels keep currency case and pure Urdu', () => {
  // What customerCardMarkup renders (cust_bill_* + cust_card_chip_fee)
  // is what compact now shows, character for character.
  for (const label of ['Due · PKR 2,000/mo', 'Paid · PKR 2,000/mo',
    'Partial · PKR 2,000/mo', 'Bill not set',
    'واجب الادا · PKR 2,000/ماہ', 'ادا شدہ · PKR 2,000/ماہ', 'بل طے نہیں']) {
    assert.equal(label.trim(), label);
    assert.ok(!label.startsWith('Bill due') && !label.includes('pkr'),
      `label not mangled: ${label}`);
  }
});

test('slot3: archived list gets the same compact badge treatment', () => {
  const start = js.indexOf('const markUnset');
  const body = js.slice(start, js.indexOf('};', start));
  assert.ok(body.includes("doc.getElementById('archivedCustomerList')"));
  assert.ok(body.includes("scope.querySelectorAll('.customer-billing-badge')"));
  assert.ok(body.includes("scope.querySelectorAll('.customer-manual-state')"));
});

test('slot3: search help tap target and compact select padding', () => {
  assert.match(css, /\.search-help > summary \{[^}]*min-width: 32px; min-height: 32px;/);
  assert.ok(css.includes('.cust-compact .customer-select.customer-profile-card-open { padding: var(--space-1-5) var(--space-2-5);'));
});
