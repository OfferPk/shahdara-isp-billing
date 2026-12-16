// Fast Customer Search 5 fixes (user decision 2026-12-06, BIG WHALE).
// Parent decisions D1–D7 (see ~/workspace/fast-customer-search-5-fixes-prep.md):
//   D1 — the 3 crushed filter rows: flex-shrink: 0 + min-height:
//   fit-content + scrollbar-width: none (NOT the spec's literal 36px —
//   36px IS the clipped height; the chips are 44px).
//   D2 — the close is a 34px soft-slate ✕ (shared X SVG, reused from the
//   Field Mode header) id-scoped to #closeMobileCustomerSearchModalBtn,
//   carries the shared X SVG (data-ds-icon="X") — a conforming close, so the
//   global close-button sweep needs no exception for it (the exception map
//   + both skip lists are deleted by the sweep).
//   D3 — the #ID avatar moves INTO the name row before the name, freeing
//   ~55px for the phone / Last-payment lines (name truncation unchanged).
//   D4 — the CTA label becomes "Collect"; the NOT SET variant keeps
//   'Collect / Set Fee'.
//   D5 — CTA icons are dsIcon SVGs (Zap / User / MessageCircle); User is
//   new (Lucide user) — ds0 pin 97 -> 98 (User only).
//   D6 — the 38px CTA row needs a modal-scoped defeater + R6c update.
//   D7 — modal only; the builder is module-local.
// All figures below are PATTERN-FAKE (FIELD ALI / FIELD BILAL / FIELD
// CHAND, phones 0300-000000x) — nothing from the user's screenshot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const read = (rel) => readFileSync(path.resolve(`./${rel}`), 'utf8');

const PATTERN_CUSTOMERS = [
  {
    id: 'cust-field-ali',
    customerNumber: 20,
    name: 'FIELD ALI',
    phone: '0300-0000001',
    area: 'CHARYAA',
    billingStatus: 'paid',
    totalDues: 0,
    accountStatusLabels: ['Paid up'],
    lastPaymentDate: '2026-12-05',
  },
  {
    id: 'cust-field-bilal',
    customerNumber: 111,
    name: 'FIELD BILAL',
    phone: '0300-0000002',
    area: 'GANGALL',
    billingStatus: 'pending',
    totalDues: 3000,
    accountStatusLabels: ['Due'],
    lastPaymentDate: '2026-11-05',
  },
  {
    id: 'cust-field-chand',
    customerNumber: 112,
    name: 'FIELD CHAND',
    phone: '',
    area: 'BARRIAN',
    billingStatus: '',
    totalDues: 0,
    accountStatusLabels: [],
    lastPaymentDate: '',
  },
];

test('FCS 5 fixes D1: the three filter rows stop shrinking (flex-shrink 0 + fit-content + no scrollbar)', () => {
  const styles = read('styles.css');
  const block = styles.match(/\.fcs-filter-row \{[^}]*\}/s);
  assert.ok(block, '.fcs-filter-row rule exists');
  assert.ok(block[0].includes('flex-shrink: 0;'), 'rows do not shrink below their content');
  assert.ok(block[0].includes('min-height: fit-content;'), 'rows size to the 44px chips');
  assert.ok(block[0].includes('scrollbar-width: none;'), 'no horizontal scrollbar under the rows');
  assert.ok(!block[0].includes('min-height: 36px'), '36px would bless the clip — never pinned');
});

test('FCS 5 fixes fix 2: the mohalla select can shrink below its min-content width', () => {
  const styles = read('styles.css');
  const block = styles.match(/\.fcs-mohalla-select \{[^}]*\}/s);
  assert.ok(block, '.fcs-mohalla-select rule exists');
  assert.ok(block[0].includes('min-width: 0;'), 'select shrinks inside the flex row instead of clipping past it');
});

test('FCS 5 fixes fix 3: the recents title no longer repeats the count (the badge carries it once)', () => {
  const src = read('nav-customer-search.js');
  assert.ok(src.includes("sectionTitle.textContent = 'Recent Customers';"), 'title is the bare label');
  assert.ok(!src.includes('Recent Customers (${'), 'no count interpolated into the title');
  assert.ok(src.includes("countBadge.textContent = `${recents.length} recent`"), 'the badge still carries the count once');
});

test('FCS 5 fixes D3+D4+D5: the builder moves #ID inline and ships SVG CTAs (no emoji literals)', async () => {
  const { renderFastCustomerSearchResultsHtml } = await import('../nav-customer-search.js');
  const html = renderFastCustomerSearchResultsHtml(PATTERN_CUSTOMERS);

  // D3: the avatar lives inside the name row, before the name — the two
  // meta rows gain the avatar's ~55px.
  const nameRowAt = html.indexOf('fcs-name-row');
  const avatarAt = html.indexOf('fcs-avatar');
  const nameAt = html.indexOf('fcs-name">FIELD ALI');
  assert.ok(nameRowAt !== -1 && avatarAt !== -1 && nameAt !== -1, 'name row, avatar and name all render');
  assert.ok(nameRowAt < avatarAt && avatarAt < nameAt, 'avatar sits inside the name row before the name');
  assert.ok(html.indexOf('fcs-avatar') > html.indexOf('fcs-info'), 'avatar is no longer a direct child of the card main row');
  assert.ok(html.includes('#20') && html.includes('#111') && html.includes('#112'), 'all three #IDs render');

  // D5: crisp SVG icons, no emoji literals on any CTA.
  assert.ok(!html.includes('⚡') && !html.includes('👤') && !html.includes('💬'), 'no emoji literals left on the CTA row');
  assert.ok(html.includes('<svg'), 'CTA icons are inline SVGs');
  assert.ok(html.includes('Collect') && html.includes('Profile') && html.includes('WhatsApp'), 'all three CTA labels render');

  // D4: the label shortens to "Collect" — and the NOT SET variant keeps
  // its two-action label.
  assert.ok(!html.includes('Quick Collect'), '"Quick Collect" is gone from the cards');
  assert.ok(html.includes('Collect / Set Fee'), 'NOT SET still says Collect / Set Fee');
});

test('FCS 5 fixes D2: the close is a 34px soft-slate ✕ (shared X SVG), a conforming close with no exception needed', () => {
  const html = read('index.html');
  const btn = html.match(/<button id="closeMobileCustomerSearchModalBtn"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(btn, 'FCS close button exists');
  assert.ok(btn[1].includes('data-ds-icon="X"'), 'close carries the shared X SVG');
  assert.ok(!btn[1].includes('↩'), 'the red ↩ glyph is gone from this button');
  assert.ok(btn[0].includes('aria-label="Close search sheet"'), 'Close aria-label kept');

  const styles = read('styles.css');
  const closeRule = styles.match(/#closeMobileCustomerSearchModalBtn \{[^}]*\}/s);
  assert.ok(closeRule, 'id-scoped close rule exists');
  // G42b5 demoted the ID close flags; value unchanged.
  assert.ok(closeRule[0].includes('width: 34px;'), 'close is 34px wide');
  assert.ok(closeRule[0].includes('min-height: 34px;'), 'close 34px; generic flagged close defeater beats floor (G42c8)');
  assert.ok(closeRule[0].includes('background: var(--color-slate-100)'), 'soft-slate background (token, dark-safe)');
  assert.ok(closeRule[0].includes('color: var(--color-slate-700)'), 'soft-slate glyph colour (token, dark-safe)');

  const audit = read('tests/modal-close-audit.test.js');
  assert.ok(!audit.includes('DIALOG_CLOSE_EXCEPTIONS'), 'the sweep deleted the exception map — no exception is registered for this close');
  assert.ok(audit.includes('/data-ds-icon="X"/'), 'the audit svg check recognises the data-ds-icon="X" hook as an SVG X');
  const redesign = read('tests/modal-close-redesign.test.js');
  assert.ok(!redesign.includes("id === 'closeMobileCustomerSearchModalBtn'"), 'the redesign skip list is deleted — no skip for this id');
});

test('FCS 5 fixes D6: the 38px CTA row has a modal-scoped defeater (recorded deviation)', () => {
  const styles = read('styles.css');
  const actionRule = styles.match(/\.fcs-action-btn \{[^}]*\}/s);
  assert.ok(actionRule, '.fcs-action-btn rule exists');
  assert.ok(actionRule[0].includes('flex: 1;'), 'the three CTAs share the row equally');
  assert.ok(actionRule[0].includes('white-space: nowrap;'), 'CTA labels stay on one line');
  assert.match(styles, /#mobileCustomerSearchModal \.fcs-action-btn \{[^}]*min-height: 38px !important;/s, '38px defeater present');
});

test('FCS 5 fixes D5: User and X join the shared icon set', async () => {
  const { DS_ICON_NAMES, isDsIconName, dsIcon } = await import('../ds-icons.js');
  assert.ok(isDsIconName('User'), 'User is a known icon name');
  assert.ok(isDsIconName('X'), 'X is a known icon name');
  assert.ok(DS_ICON_NAMES.includes('User') && DS_ICON_NAMES.includes('X'), 'both names are exported');
  assert.ok(dsIcon('User', 16).startsWith('<svg '), 'User renders an inline SVG');
  assert.ok(dsIcon('X', 16).startsWith('<svg '), 'X renders an inline SVG');
});
