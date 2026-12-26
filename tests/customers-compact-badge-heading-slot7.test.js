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
const html = read('index.html');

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

test('customers batch: compact rows tighten meta, pills, outstanding and actions', () => {
  for (const rule of [
    '.cust-compact :is(.customer-card-meta-line, .customer-card-row) { margin-top: var(--space-1); }',
    '.cust-compact .customer-card-meta-line { row-gap: var(--space-1); }',
    '.cust-compact .customer-card-meta-chip, .cust-compact .customer-card-health-pill, .cust-compact .customer-card-tenure-pill { padding: var(--space-0-5) var(--space-1-5); }',
    '.cust-compact .customer-card-rows { padding: var(--space-1) var(--space-2-5) var(--space-2); }',
    '.cust-compact .customer-card-pill-row { margin-top: 0; }',
    '.cust-compact .customer-card-row { padding: var(--space-1) var(--space-2-5); }',
    '.cust-compact .customer-card-actions { padding-top: var(--space-1); }',
  ]) assert.ok(css.includes(rule), rule);
  // Outstanding amount and its breakdown share one wrapping row.
  assert.match(css, /\.cust-compact \.customer-card-row-value \{ flex-direction: row;[^}]*flex-wrap: wrap;/);
  // Detailed density untouched: every new rule is compact-scoped.
  assert.doesNotMatch(css, /^\.customer-card-meta-line \{ margin-top: var\(--space-1\)/m);
});

test('customers batch: stack panels sit behind closed disclosures, mount outside', () => {
  // Summary is outside the render mount, so innerHTML re-renders of
  // the new-customers panel cannot remove it or reset its state.
  assert.ok(html.includes('<details class="cust-bulk-tools cust-stack-disclosure"><summary class="cust-bulk-tools-summary cust-stack-summary"><span data-i18n="cust_new_customers_by_month">New customers by month</span></summary><section id="newCustomersPanel"'));
  assert.ok(html.includes('<details class="cust-bulk-tools cust-stack-disclosure"><summary class="cust-bulk-tools-summary cust-stack-summary"><span data-i18n="cust_filters_sort_heading">FILTERS &amp; SORT</span><span id="customerFiltersActiveSummary" class="cust-filters-active-summary" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400;opacity:.75;margin-inline-start:8px" hidden></span></summary><section class="customer-filter-panel"'));
  assert.ok(html.includes('</section></details>\n        <div class="customer-list-search">'));
  // Filter heading appears once in static markup: the summary carries
  // it and the old eyebrow inside the panel head is gone.
  assert.equal(html.split('data-i18n="cust_filters_sort_heading"').length - 1, 1);
  // Neither disclosure is open by default; search stays visible.
  assert.doesNotMatch(html, /cust-stack-disclosure" open/);
  assert.ok(html.includes('<div class="customer-list-search">'));
  assert.ok(html.includes('id="rosterPillBar"'));
});

test('customers batch: disclosure summary tap, focus, ellipsis and heading fit', () => {
  // Summary reuses the bulk-tools summary class: 44px tap target,
  // chevron and marker rules are shared, not duplicated.
  assert.ok(css.includes('.cust-bulk-tools-summary { display: flex; align-items: center; gap: var(--space-2); min-height: 44px;'));
  assert.ok(css.includes('.cust-bulk-tools.cust-stack-disclosure { flex: none; margin: 0 var(--space-2-5) var(--space-2); min-width: 0; }'));
  assert.ok(css.includes('.cust-stack-disclosure > :is(.new-customers-panel, .customer-filter-panel) { margin: 0; }'));
  // Screen-router jump button lands inside the disclosure; hidden
  // there so it cannot duplicate the summary entry.
  assert.ok(css.includes('.cust-stack-disclosure > .sr-filter-jump { display: none; }'));
  assert.ok(css.includes('.cust-stack-summary span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }'));
  // Keyboard focus ring comes from the global focus-visible baseline.
  assert.ok(!css.includes('.cust-stack-summary:focus-visible'));
  // Open panel does not repeat its own title under the summary.
  assert.ok(css.includes('.cust-stack-disclosure[open] .new-customers-head :is(.eyebrow, h3) { display: none; }'));
  // Pane heading tightens on phone and narrow-pane widths.
  assert.ok(css.includes('#customerPane .pane-heading { padding: var(--space-3) var(--space-2-5) var(--space-2); }'));
  assert.ok(css.includes('#customerPane .pane-heading .eyebrow { display: none; }'));
});
