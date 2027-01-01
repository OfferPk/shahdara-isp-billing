// QC receipt dark-name fix: dark-contrast twin for .qc-cust-fullname pinned at file end.
// G42c8: duplicate close minimum / splice print flags demoted; generic flagged close rule and later print rule still govern.
// G42t: dark-danger/success-bg literals ride tokens; ratchet re-pinned.
// G42s: danger-light/deep-green literals ride tokens; ratchet re-pinned.
// G42r: dues-zero pair literals ride phs-dues-zero tokens; ratchet re-pinned.
// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42i: short white literal rides the neutral token; pins assert token spelling, same value.
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// G35e: exact gap pins follow the space-token form (same values).
// QC SUCCESS MODAL REDESIGN (user, 2026-12-03 — 35 items): the pins for
// the new design. One container with compact rows, a hero amount, method
// badges with logo marks, Change pills, copy buttons, a VIP crown badge,
// a TID block and a merged banner — the 2026-11-21 pill rows (999px),
// the badge-above-label Customer stack, the 👑 emoji and the standalone
// Urdu callout are all superseded here. Parent decisions D1–D35 are
// accepted as recommended (see the prep file
// ~/workspace/qc-success-card-reorder-logos-prep.md); deviations from
// the user's spec are recorded where they occur (D-26 pill padding,
// D-28b label colour, D-23 crown SVG, the Cash badge's user-spec'd
// slate, the TID empty border).
// Pattern-fake data only: Test Customer, 03012345678 family.
// NOT a pinning file: no parity literals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderQuickCollectReceiptCardHtml } from '../nav-quick-collect.js';
import { renderSplitReceiptCardHtml } from '../split-tender-collect.js';
import { SALES_TAX_RECEIPT_LABEL } from '../package-sales-tax.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const tokensSrc = read('tokens.css');
const darkSrc = read('dark-contrast.css');
const pageSrc = read('index.html');
const quickCollectSrc = read('nav-quick-collect.js');
const splitSrc = read('split-tender-collect.js');

function ruleBlock(src, selector) {
  const at = src.indexOf(selector);
  if (at < 0) return '';
  const open = src.indexOf('{', at);
  const close = src.indexOf('}', open);
  return src.slice(open + 1, close);
}

const FAKE_PHONE = '03012345678';

function baseReceipt(overrides = {}) {
  return {
    id: 'receipt-12',
    receiptNumber: 'RCPT-12-202611-01',
    receiptSequence: 42,
    amount: 1195,
    customerId: 'cust-37',
    customerName: 'Test Customer',
    customerNumber: 42,
    date: '2026-11-08',
    month: '2026-11',
    method: 'Easypaisa',
    area: 'Sodaa',
    payableRemaining: 0,
    newTotalDues: 0,
    phone: FAKE_PHONE,
    transactionId: 'TXN123456',
    salesTaxCents: 19500,
    ...overrides,
  };
}

function cardHtml(receipt = baseReceipt(), opts = {}) {
  return renderQuickCollectReceiptCardHtml(receipt, {
    nextDueDateText: '05/01/2027',
    ...opts,
  });
}

/** The enclosing <div> around a label's first occurrence. */
function rowOf(html, label) {
  const at = html.indexOf(label);
  if (at < 0) return '';
  // Anchor on the row div itself: the Customer row nests its two lines
  // in inner divs (3 glitches, 2026-12-05), so the nearest '<div'
  // before the label is Line 1, not the row.
  const start = html.lastIndexOf('<div class="qc-receipt-amount-row', at);
  if (start < 0) return '';
  // Match the closing </div> by depth (the inner line divs nest).
  // Rows without nested divs return the same slice as before.
  let depth = 0;
  let i = start;
  while (i < html.length) {
    const open = html.indexOf('<div', i);
    const close = html.indexOf('</div>', i);
    if (close < 0) return '';
    if (open >= 0 && open < close) { depth++; i = open + 4; }
    else { depth--; if (depth === 0) return html.slice(start, close); i = close + 6; }
  }
  return '';
}

/** The TID block div (filled or empty) — the first qc-tid-block div. */
function tidBlockOf(html) {
  const at = html.indexOf('class="qc-tid-block');
  if (at < 0) return '';
  const start = html.lastIndexOf('<div', at);
  const end = html.indexOf('</div>', at);
  if (start < 0 || end < 0) return '';
  return html.slice(start, end);
}

test('redesign: row order — hero, Customer, Date & Method, Next due, Mobile, Month, Area, leftovers, TID block (terms gone)', () => {
  // D-hero (b): the hero REPLACES the Amount Collected + Receipt No.
  // rows (no duplication); the six detail rows follow in the prep's
  // order, then the grid leftovers in their old order, then exactly
  // one TID block. Receipt-instructions move (2026-12-05): the terms
  // note is NO LONGER last in the card — it left the modal entirely
  // (it renders only on the canvas receipt image now, plan576 G10).
  const html = cardHtml();
  const order = [
    'qc-hero',
    '>Customer<',
    'Date &amp; Method',
    // Chief 2027-01-01 tartib: Next due directly under Date & Method.
    'Next due date',
    'Mobile Number',
    '>Month<',
    'Area / Location',
    SALES_TAX_RECEIPT_LABEL,
    'qc-tid-block',
  ];
  let last = -1;
  for (const marker of order) {
    const at = html.indexOf(marker);
    assert.ok(at > last, `card must carry ${marker} after the previous block`);
    last = at;
  }
  assert.ok(!html.includes('receipt-urdu-notice'), 'card must not carry the terms note any more (moved to the receipt image)');
  assert.ok(html.indexOf('qc-hero') < html.indexOf('qc-summary-container'), 'hero must sit before the container');
  assert.ok(!html.includes('qc-receipt-grid'), 'the two-column grid must be gone');
});

test('redesign: logo marks — Easypaisa "E" #047857, JazzCash "J" #dc2626, Cash/other no mark; marks hold in dark mode', () => {
  // D-16: the marks are LITERALS, never the vars (the vars flip in
  // dark mode). The mark rules carry no dark override, so they render
  // identically in both themes.
  const easy = cardHtml(baseReceipt({ method: 'Easypaisa' }));
  assert.ok(easy.includes('<span class="qc-method-mark qc-method-mark--easypaisa" aria-hidden="true">E</span>'), 'Easypaisa must show the "E" mark');
  const jazz = cardHtml(baseReceipt({ method: 'JazzCash' }));
  assert.ok(jazz.includes('<span class="qc-method-mark qc-method-mark--jazzcash" aria-hidden="true">J</span>'), 'JazzCash must show the "J" mark');
  const cash = cardHtml(baseReceipt({ method: 'Cash' }));
  assert.ok(!cash.includes('qc-method-mark'), 'Cash must show no mark');
  const other = cardHtml(baseReceipt({ method: 'NayaPay' }));
  assert.ok(!other.includes('qc-method-mark'), 'other methods must show no mark');
  const easyMark = ruleBlock(stylesSrc, '.qc-method-mark--easypaisa {');
  assert.ok(easyMark.includes('background: var(--color-emerald-dark)'), 'Easypaisa mark must be the literal #047857');
  const jazzMark = ruleBlock(stylesSrc, '.qc-method-mark--jazzcash {');
  assert.ok(jazzMark.includes('background: #dc2626'), 'JazzCash mark must be the literal #dc2626');
  const mark = ruleBlock(stylesSrc, '.qc-method-mark {');
  assert.ok(mark.includes('width: 18px') && mark.includes('height: 18px'), 'mark must be 18x18');
  assert.ok(mark.includes('color: var(--color-neutral-0)'), 'mark letter must be white');
  assert.ok(!darkSrc.includes('qc-method-mark'), 'no dark override for the marks — they hold in dark mode');
});

test('redesign: method badges — colours from the .method-chip palettes (Cash is the user-spec’d slate)', () => {
  // D-16: the badge colours come verbatim from the .method-chip
  // palettes — EXCEPT Cash. The user spec item 16 names Cash as
  // "soft slate/blue", so the Cash badge is the slate #f1f5f9 /
  // #475569 (the .other palette), not the chip's green #dcfce7 /
  // #166534. The user spec wins for Cash alone.
  const cases = [
    ['Easypaisa', 'easypaisa', 'var(--color-success-bg)', 'var(--roster-all-active)'],
    ['JazzCash', 'jazzcash', 'var(--ds-danger-bg)', 'var(--ds-danger)'], // G14j2 danger-ink-deep ride
    ['Cash', 'cash', '#f1f5f9', 'var(--color-slate-600)'],
    ['Raast', 'raast', 'var(--color-warning-bg)', 'var(--color-warning)'] /* G14g4 hex8: exact token pair */,
    ['Bank Transfer', 'bank', 'var(--color-info-soft)', 'var(--color-info-dark)'], // G42q info tokens
    ['NayaPay', 'other', '#f1f5f9', 'var(--color-slate-600)'],
  ];
  for (const [method, key, bg, fg] of cases) {
    const html = cardHtml(baseReceipt({ method }));
    assert.ok(html.includes(`qc-method-badge--${key}`), `${method} must render the ${key} badge`);
    const badge = ruleBlock(stylesSrc, `.qc-method-badge--${key} {`);
    assert.ok(badge.includes(`background: ${bg}`), `${key} badge background must be ${bg}`);
    assert.ok(badge.includes(`color: ${fg}`), `${key} badge text must be ${fg}`);
  }
  // The badge CONTAINS the mark (D-method-badge) — one badge, not
  // a mark beside a badge. (The mark span closes before the method
  // name, so slice to the badge's own closing tag, not the first
  // </span>.)
  const easy = cardHtml(baseReceipt({ method: 'Easypaisa' }));
  const badgeAt = easy.indexOf('qc-method-badge--easypaisa');
  const badge = easy.slice(easy.lastIndexOf('<span', badgeAt), easy.indexOf('Easypaisa</span>', badgeAt) + 'Easypaisa</span>'.length);
  assert.ok(badge.includes('qc-method-mark--easypaisa'), 'badge must contain the mark');
  assert.ok(badge.includes('Easypaisa'), 'badge must contain the method name');
  // The chip palettes themselves are the source of truth for the
  // five non-Cash colours.
  const chipEasy = ruleBlock(stylesSrc, '.method-chip.easypaisa {');
  assert.ok(chipEasy.includes('background: var(--color-success-bg)') && chipEasy.includes('color: var(--roster-all-active)'), 'chip palette must agree with the Easypaisa badge');
  const chipJazz = ruleBlock(stylesSrc, '.method-chip.jazzcash {');
  assert.ok(chipJazz.includes('background: #fee2e2') && chipJazz.includes('color: var(--color-danger-ink-deep)'), 'chip palette must agree with the JazzCash badge');
});

test('redesign: Change pills — all three Change controls + the split card’s two are .qc-change-pill (22px visual, 44px hit area)', () => {
  const html = cardHtml();
  for (const attr of ['data-qc-edit-datemethod', 'data-qc-edit-phone', 'data-qc-edit-nextdue']) {
    const at = html.indexOf(attr);
    assert.ok(at >= 0, `single card must carry ${attr}`);
    const btn = html.slice(html.lastIndexOf('<button', at), html.indexOf('</button>', at) + '</button>'.length);
    assert.ok(btn.includes('qc-change-pill'), `${attr} must carry the Change-pill class`);
    assert.ok(btn.includes('>Change<'), `${attr} must read "Change"`);
  }
  const split = renderSplitReceiptCardHtml({
    customerName: 'Test Customer', customerNumber: 42, area: 'Sodaa',
    totalReceived: 3000, balanceDueCents: 0, payableRemainingCents: 0,
    legs: [{ leg: 1, method: 'Cash', amount: 3000, receiptNumber: 'RCPT-12-202611-01' }],
    date: '2026-11-08',
  }, '', { nextDueDateText: '05/01/2027', canEdit: true });
  for (const attr of ['data-qc-edit-split-date', 'data-qc-edit-nextdue']) {
    const at = split.indexOf(attr);
    assert.ok(at >= 0, `split card must carry ${attr}`);
    const btn = split.slice(split.lastIndexOf('<button', at), split.indexOf('</button>', at) + '</button>'.length);
    assert.ok(btn.includes('qc-change-pill'), `split ${attr} must carry the Change-pill class`);
  }
  const pill = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-change-pill {');
  assert.ok(pill.includes('background: var(--phs-dues-zero-bg)'), 'Change pill background must be dues-zero token (G42r)');
  assert.ok(pill.includes('color: var(--color-success)'), 'Change pill text must be #059669');
  assert.ok(pill.includes('border: 1px solid var(--phs-dues-zero-border)'), 'Change pill border must be dues-zero token (G42r)');
  assert.ok(pill.includes('border-radius: 6px'), 'Change pill radius must be 6px');
  assert.ok(pill.includes('padding: 2px var(--space-2)'), 'Change pill padding must be 2px 8px');
  assert.ok(pill.includes('font-size: 12px'), 'Change pill text must be 12px');
  assert.ok(pill.includes('font-weight: 600'), 'Change pill text must be weight 600');
  assert.ok(pill.includes('min-height: 22px'), 'Change pill visual height must be 22px');
  assert.ok(pill.includes('overflow: visible'), 'Change pill must be overflow visible (the ::before hit area needs it)');
  const before = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-change-pill::before {');
  assert.ok(before.includes('inset: -11px -5px'), 'Change pill hit area must extend 11px vertical / 5px horizontal (44px tall)');
  // QC success modal 3 glitches (2026-12-05, glitch 2): the stale
  // override singled out the phone Change (underline + squeezed
  // padding) — it is deleted, so the shared pill rule covers all
  // three buttons identically. The phone Change text colour moves
  // from var(--qc-emerald-text) (#047857) to the pill's #059669 —
  // that is the point (100% identical), not a regression.
  assert.ok(!stylesSrc.includes('[data-qc-edit-phone]'), 'no style rule may single out the phone Change button (the stale underline override is gone)');
  assert.ok(pill.includes('text-decoration: none'), 'Change pill must carry no underline');
});

test('redesign: container — one clean card, compact rows, hairline dividers, no border on the last row', () => {
  const container = ruleBlock(stylesSrc, '.qc-summary-container {');
  assert.ok(container.includes('background: var(--color-neutral-0)'), 'container background rides the neutral-0 token (G42h, same white)');
  assert.ok(container.includes('border: 1px solid var(--color-success-bg)'), 'container border rides the success-bg token (G42t, same value)');
  assert.ok(container.includes('border-radius: var(--radius-md)'), 'container radius must be 14px');
  // G38f: 4px spacing component rides --space-1, value-identical.
  assert.ok(container.includes('padding: var(--space-1) 14px'), 'container padding must be 4px 14px');
  const row = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container .qc-receipt-amount-row {');
  assert.ok(row.includes('padding: var(--space-2-5) 0'), 'container rows must be 10px 0');
  assert.ok(row.includes('border-bottom: 1px solid #f1f5f9'), 'container rows must divide with 1px #f1f5f9');
  assert.ok(row.includes('gap: var(--space-2)'), 'container rows must gap 8px');
  const last = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container .qc-receipt-amount-row:last-child {');
  assert.ok(last.includes('border-bottom: 0'), 'last container row must carry no divider');
  const html = cardHtml();
  assert.ok(html.includes('qc-summary-container'), 'card must carry the container');
  assert.ok(!html.includes('qc-amount-pill'), 'no pill rows may remain on the single card');
});

test('redesign: no orphaned dot — the Date & Method value has no " · " separator', () => {
  const html = cardHtml(baseReceipt({ method: 'Easypaisa' }));
  const row = rowOf(html, 'Date &amp; Method');
  assert.ok(row, 'card must carry a Date & Method row');
  assert.ok(row.includes('08/11/2026'), 'row must show the date');
  assert.ok(row.includes('qc-method-badge--easypaisa'), 'row must show the method badge');
  assert.ok(!row.includes(' · '), 'no orphaned dot after the date (the method is a badge now)');
  assert.ok(!row.includes(' ·'), 'no trailing dot anywhere in the row value');
});

test('redesign: Area gap — 12px label-to-select gap, select radius 8px, padding 6px 28px 6px 10px, chevron present', () => {
  // Item 5 spec'd 12px for the Area row: the row gap is 8px and the
  // select wrapper adds a 4px margin (no :has()). D-24: the select
  // padding is 6px 28px 6px 10px — the spec's verbatim 6px 10px
  // would clobber the 26px chevron clearance.
  const row = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container .qc-receipt-amount-row {');
  assert.ok(row.includes('gap: var(--space-2)'), 'row gap must be 8px');
  const pill = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container .qc-area-pill {');
  // G38f: 4px spacing component rides --space-1, value-identical.
  assert.ok(pill.includes('margin-inline-start: var(--space-1)'), 'Area pill margin must add the remaining 4px (8 + 4 = 12px)');
  const select = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-area-select {');
  assert.ok(select.includes('appearance: none'), 'Area select must normalise its native arrow away (appearance: none)');
  // The compact padding/radius live in the LATER rule for the same
  // selector (the redesign block overrides the 999px pill) — assert
  // the full rule text, since ruleBlock returns the first occurrence.
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .qc-receipt-card .qc-area-select { min-height: 30px; height: 30px; padding-block: 6px; padding-inline: var(--space-2-5) var(--space-7); border-radius: var(--radius-xs); }'), 'Area select must be 30px, radius 8px, logical padding 6px block / 10px-28px inline (RTL chevron clearance, same sizes)');
  const html = cardHtml();
  const areaRow = rowOf(html, 'Area / Location');
  assert.ok(areaRow.includes('<select id="quickCollectAreaSelect"'), 'Area row must keep the select');
  assert.ok(areaRow.includes('qc-area-chevron'), 'Area row must keep the custom chevron');
  // dsIcon renders an inline SVG (not the string "ChevronDown").
  assert.ok(areaRow.includes('<svg'), 'chevron must render the ChevronDown SVG');
  // QC success modal 3 glitches (2026-12-05, glitch 3): an Unassigned
  // area carries a soft amber tint (tokens, not literals) via a
  // :has() rule on the selected empty-value option — zero JS, live
  // on every change, covers the single + split cards (shared select).
  const tint = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-area-select:has(option[value=""]:checked) {');
  assert.ok(tint.includes('background: var(--qc-amber-soft-bg)'), 'Unassigned area tint background must be the amber soft token (#fffbeb light)');
  assert.ok(tint.includes('border-color: var(--ds-warning-border)'), 'Unassigned area tint border must be the warning border token (#fde68a light)');
  assert.ok(tint.includes('color: var(--ds-warning)'), 'Unassigned area tint text must be the warning token (#b45309 light)');
  const unassigned = cardHtml(baseReceipt({ area: 'Unassigned' }));
  assert.ok(unassigned.includes('<option value="" selected>Unassigned</option>'), 'an Unassigned receipt must select the empty-value placeholder option (the tint hook)');
});

test('redesign: header grouping — (i) + (X) grouped right with gap 8px; title chip 28x28', () => {
  const actionsAt = pageSrc.indexOf('class="qc-header-actions"');
  assert.ok(actionsAt >= 0, 'header actions group must exist');
  const infoAt = pageSrc.indexOf('help-info-btn', actionsAt);
  const closeAt = pageSrc.indexOf('closeQuickCollectModalBtn', actionsAt);
  assert.ok(infoAt > actionsAt, '(i) button must sit inside the header actions group');
  assert.ok(closeAt > infoAt, '(X) button must sit after (i) in the group');
  const group = ruleBlock(stylesSrc, '#quickCollectModal .qc-header-actions {');
  assert.ok(group.includes('display: flex'), 'header actions must be a flex group');
  assert.ok(group.includes('gap: var(--space-2)'), 'header actions gap must be 8px');
  const chip = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-title-icon {');
  assert.ok(chip.includes('width: 28px'), 'title chip must be 28px wide');
  assert.ok(chip.includes('height: 28px'), 'title chip must be 28px tall');
  assert.ok(chip.includes('background: var(--phs-dues-zero-bg)'), 'title chip background must be dues-zero token (G42r)');
  assert.ok(chip.includes('color: var(--color-success)'), 'title chip icon must be #059669');
  assert.ok(chip.includes('border-radius: var(--radius-xs)'), 'title chip radius must be 8px');
  assert.ok(pageSrc.includes('data-ds-icon="Zap"'), 'title chip must carry the lightning icon');
  // The .modal-heading selector occurs four times in the sheet — pin
  // the redesign rule by its full text, not the first occurrence.
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .modal-heading { flex-shrink: 0; border-bottom: 1px solid #f1f5f9; margin-bottom: 0; padding-bottom: var(--space-2-5); }'), 'header must be fixed (flex-shrink 0) with the 1px #f1f5f9 bottom border');
});

test('redesign: colour hierarchy — labels #475569/500, values #0f172a/600, green only on the hero amount + success status', () => {
  // D-28b: labels are #475569 (the user's own muted-text minimum),
  // superseding the 16:18 spec's #64748b. The Change pill's #059669
  // is a CONTROL affordance, not a value.
  const label = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container .qc-receipt-label {');
  assert.ok(label.includes('color: var(--color-slate-600)'), 'row labels must be #475569');
  assert.ok(label.includes('font-weight: 500'), 'row labels must be weight 500');
  assert.ok(!label.includes('#64748b'), 'row labels must not be the lighter #64748b');
  const value = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container .qc-meta-val {');
  assert.ok(value.includes('color: #0f172a'), 'row values must be #0f172a');
  assert.ok(value.includes('font-weight: 600'), 'row values must be weight 600');
  const hero = ruleBlock(stylesSrc, '.qc-hero-amount {');
  assert.ok(hero.includes('color: var(--color-success)'), 'hero amount must be the green value');
  const pill = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-change-pill {');
  assert.ok(pill.includes('color: var(--color-success)'), 'Change pill text is green as a control affordance');
  const html = cardHtml();
  assert.ok(!html.includes('qc-customer-golden'), 'single-card name must be charcoal, not golden');
});

test('redesign: hero — 1.75rem/800 amount + receipt badge; the Amount/Receipt rows are gone (no duplication)', () => {
  const html = cardHtml();
  assert.ok(html.includes('qc-hero'), 'card must carry the hero');
  const heroAt = html.indexOf('qc-hero');
  const hero = html.slice(html.lastIndexOf('<div', heroAt), html.indexOf('</div>', heroAt));
  assert.ok(hero.includes('<strong class="qc-hero-amount">PKR 1,195</strong>'), 'hero must show the collected amount');
  assert.ok(hero.includes('qc-receipt-badge'), 'hero must carry the receipt badge');
  assert.ok(hero.includes('Receipt #0042'), 'badge must show the global sequence');
  assert.ok(hero.includes('data-qc-copy="#0042"'), 'badge must carry the receipt copy button');
  const amount = ruleBlock(stylesSrc, '.qc-hero-amount {');
  assert.ok(amount.includes('font-size: 1.75rem'), 'hero amount must be 1.75rem');
  assert.ok(amount.includes('font-weight: 800'), 'hero amount must be weight 800');
  const badge = ruleBlock(stylesSrc, '.qc-receipt-badge {');
  assert.ok(badge.includes('font-size: 12px'), 'badge text must be 12px');
  assert.ok(badge.includes('font-weight: 600'), 'badge text must be weight 600');
  assert.ok(badge.includes('border-radius: var(--radius-xs)'), 'badge radius must be 8px');
  assert.ok(!html.includes('Amount Collected'), 'Amount Collected row must be gone (replaced by the hero)');
  assert.ok(!html.includes('qc-receipt-number-row'), 'Receipt No. row must be gone (replaced by the badge)');
  assert.ok(!html.includes('RCPT-12-202611-01'), 'the long stored number must not be the visible card text');
});

test('redesign: 3-part layout — fixed header, scrollable body, sticky footer with WhatsApp + Done', () => {
  const card = ruleBlock(stylesSrc, '#quickCollectModal .quick-collect-card {');
  assert.ok(card.includes('display: flex'), 'modal card must be a flex column');
  assert.ok(card.includes('flex-direction: column'), 'modal card must lay out header/body/footer vertically');
  // The .modal-heading selector occurs four times — the first is an
  // older align-items rule, so pin the redesign rule by full text.
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .modal-heading { flex-shrink: 0; border-bottom: 1px solid #f1f5f9; margin-bottom: 0; padding-bottom: var(--space-2-5); }'), 'header must not shrink (fixed) and must carry the bottom border');
  const body = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-step--scroll {');
  assert.ok(body.includes('flex: 1'), 'body must take the remaining space');
  assert.ok(body.includes('overflow-y: auto'), 'body must scroll');
  assert.ok(body.includes('overscroll-behavior: contain'), 'body must contain overscroll (no background scroll / pull-to-refresh)');
  const footer = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-footer {');
  assert.ok(footer.includes('flex-shrink: 0'), 'footer must not shrink (sticky)');
  assert.ok(footer.includes('display: flex'), 'footer must lay its buttons out in a row');
  const footerAt = pageSrc.indexOf('class="qc-success-footer"');
  assert.ok(footerAt >= 0, 'sticky footer must exist');
  assert.ok(pageSrc.indexOf('id="quickCollectWhatsAppBtn"', footerAt) > footerAt, 'WhatsApp button must live in the footer');
  assert.ok(pageSrc.indexOf('id="quickCollectDoneCloseBtn"', footerAt) > footerAt, 'Done button must live in the footer');
  assert.ok(pageSrc.indexOf('class="qc-success-footer"') > pageSrc.indexOf('id="quickCollectStepSuccess"'), 'footer must sit after the success step');
  const hidden = ruleBlock(stylesSrc, '#quickCollectModal:not(.qc-success-open) .qc-success-footer {');
  assert.ok(hidden.includes('display: none'), 'footer must hide on the pick/form steps');
});

test('redesign: banner badge — circular check left of the title; two white chips', () => {
  const rowAt = pageSrc.indexOf('class="qc-success-heading-row"');
  assert.ok(rowAt >= 0, 'banner heading row must exist');
  const checkAt = pageSrc.indexOf('qc-success-check', rowAt);
  const titleAt = pageSrc.indexOf('quickCollectSuccessHeading', rowAt);
  assert.ok(checkAt > rowAt && checkAt < titleAt, 'circular check must sit left of the title');
  const check = ruleBlock(stylesSrc, '.qc-success-check {');
  assert.ok(check.includes('border-radius: 50%'), 'check badge must be circular');
  const checkOpen = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-check {');
  assert.ok(checkOpen.includes('width: 24px') && checkOpen.includes('height: 24px'), 'check badge must be 24px on success');
  // The pills-row selectors occur twice (the S2 compact rule first)
  // — pin the redesign white-chip rules by their full text.
  // G42b8 demoted the pill background flags (ID selectors outrank
  // the tint/dark rivals); white chip + border intent unchanged.
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .qc-success-pills-row .sow-still-owes { background: var(--color-neutral-0); border: 1px solid var(--color-success-border-soft); }'), 'still-owes chip must be white with a success border');
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .qc-success-pills-row .osb-saved-badge { background: var(--color-neutral-0); border: 1px solid var(--color-success-border-soft); }'), 'saved chip must be white with a success border');
});

test('redesign: copy buttons — receipt badge + Mobile + Urdu; toast feedback; hidden in the no-number state', () => {
  // D-copy-helper: ONE shared helper, toast feedback (not an inline
  // text swap). The Urdu copy uses the STORED message string, not
  // the <p>'s textContent (the button's glyph would leak in).
  const html = cardHtml();
  assert.ok(html.includes('data-qc-copy="#0042"'), 'receipt badge must carry its copy button');
  const phoneRow = rowOf(html, 'Mobile Number');
  assert.ok(phoneRow.includes(`data-qc-copy="${FAKE_PHONE}"`), 'Mobile row must carry its copy button');
  assert.ok(phoneRow.includes('qc-phone-link'), 'Mobile row must carry the tel: link');
  const copyBtn = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-copy-btn {');
  assert.ok(copyBtn.includes('width: 28px') && copyBtn.includes('height: 28px'), 'copy buttons must be 28x28');
  assert.ok(copyBtn.includes('min-height: 28px'), 'copy buttons must beat the 44px floor via the modal-scoped rule');
  assert.ok(quickCollectSrc.includes("onToast('Copied ✓'"), 'copy feedback must be a toast reading Copied ✓');
  assert.ok(quickCollectSrc.includes('copyQcSuccessText'), 'one shared copy helper must serve the copy buttons');
  // Receipt-instructions move (2026-12-05): the Urdu copy button is
  // gone with the message — the shared helper serves the Receipt No.
  // + Mobile copy buttons only now.
  assert.ok(!quickCollectSrc.includes('qc-urdu-copy'), 'no Urdu copy button wiring may remain');
  assert.ok(!quickCollectSrc.includes('data-qc-copy-urdu'), 'no Urdu copy hook may remain');
  // No-number state: no value to copy, so no Mobile copy button —
  // but the "Add number" button must stay (the only way to add one).
  const noPhone = cardHtml(baseReceipt({ phone: '' }));
  const noPhoneRow = rowOf(noPhone, 'Mobile Number');
  assert.ok(noPhoneRow.includes('Not saved'), 'no-number row must read Not saved');
  assert.ok(!noPhoneRow.includes('data-qc-copy'), 'no-number row must carry no copy button');
  assert.ok(noPhoneRow.includes('data-qc-add-phone'), 'Add number must stay for the no-number case');
});

test('redesign: tabular numerals — on values, hero amount, receipt badge and TID value', () => {
  for (const [selector, what] of [
    ['#quickCollectModal.qc-success-open .qc-summary-container .qc-meta-val {', 'row values'],
    ['.qc-hero-amount {', 'hero amount'],
    ['.qc-receipt-badge {', 'receipt badge'],
    ['.qc-tid-value {', 'TID value'],
  ]) {
    const block = ruleBlock(stylesSrc, selector);
    assert.ok(block.includes('font-variant-numeric: tabular-nums'), `${what} must use tabular numerals`);
  }
});

test('redesign: TID container — filled monospace + empty dashed state; long TID wraps without overflow', () => {
  const block = ruleBlock(stylesSrc, '.qc-tid-block {');
  assert.ok(block.includes('background: var(--color-slate-50)'), 'TID block background rides the slate-50 token (G14g8 hex9, root #f8fafc)');
  assert.ok(block.includes('border: 1px solid var(--ds-line)'), 'TID block border rides the ds-line token (G14g8 hex9, root #e2e8f0)');
  assert.ok(block.includes('border-radius: var(--radius-xs)'), 'TID block radius must be 8px');
  assert.ok(block.includes('padding: var(--space-2) var(--space-3)'), 'TID block padding must be 8px 12px');
  const value = ruleBlock(stylesSrc, '.qc-tid-value {');
  assert.ok(value.includes('font-family: ui-monospace'), 'TID value must be monospace');
  assert.ok(value.includes('overflow-wrap: anywhere'), 'TID value must break a long token instead of overflowing');
  const filled = cardHtml();
  assert.ok(filled.includes('<code class="qc-tid-value">TXN123456</code>'), 'filled TID must render in the monospace code element');
  assert.ok(filled.includes('data-qc-receipt-txnid'), 'filled TID block must keep the txnid hook');
  // QC success modal 6 fixes (2026-12-05, bug 5): the filled TID
  // block carries the same compact one-tap copy button as the Receipt
  // badge, the Mobile row and the Urdu box — value + button share one
  // flex row, and the delegated [data-qc-copy] handler serves it.
  assert.ok(filled.includes('data-qc-copy="TXN123456"'), 'filled TID must carry its copy button');
  assert.ok(filled.includes('aria-label="Copy transaction ID"'), 'TID copy button must be labelled Copy transaction ID');
  assert.ok(filled.includes('qc-tid-value-row'), 'TID value + button must share a flex row');
  const valueRow = ruleBlock(stylesSrc, '.qc-tid-value-row {');
  assert.ok(valueRow.includes('display: flex'), 'TID value row must be flex (value left, button right)');
  assert.ok(valueRow.includes('justify-content: space-between'), 'TID value row must space the value and the button apart');
  assert.ok(valueRow.includes('align-items: center'), 'TID value row must centre the button vertically');
  const longTid = cardHtml(baseReceipt({ transactionId: 'TXN1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890ABCD' }));
  assert.ok(longTid.includes('TXN1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890ABCD'), 'long TID must render in full (no truncation)');
  const empty = cardHtml(baseReceipt({ transactionId: '' }));
  const emptyBlock = ruleBlock(stylesSrc, '.qc-tid-block--empty {');
  assert.ok(emptyBlock.includes('border-style: dashed'), 'empty TID block must be dashed');
  assert.ok(emptyBlock.includes('border-color: var(--color-slate-300)'), 'empty TID border must be the spec’d #cbd5e1');
  const emptyText = ruleBlock(stylesSrc, '.qc-tid-empty {');
  assert.ok(!emptyText.includes('font-style: italic'), 'empty TID placeholder: dead italic deleted in G33h (no italic face, rendered upright)');
  assert.ok(emptyText.includes('color: var(--color-slate-600)'), 'empty TID placeholder must be muted #475569');
  assert.ok(empty.includes('Optional Txn ID / Ref...'), 'empty TID must show the placeholder text');
  assert.ok(!empty.includes('<code class="qc-tid-value">'), 'empty TID must carry no value element');
  // QC success modal 6 fixes (2026-12-05, bug 5): the empty block
  // carries no copy button — there is nothing to copy.
  assert.ok(!tidBlockOf(empty).includes('data-qc-copy'), 'empty TID block must carry no copy button');
});

test('redesign: backdrop + animation — blurred backdrop, deep shadow, 0.22s slide-up fade-in', () => {
  const backdrop = ruleBlock(stylesSrc, '#quickCollectModal::backdrop {');
  assert.ok(backdrop.includes('background: rgba(15, 23, 42, 0.55)'), 'backdrop must be rgba(15,23,42,0.55)');
  assert.ok(backdrop.includes('backdrop-filter: blur(4px)'), 'backdrop must blur 4px');
  // The success-open card selector occurs three times (max-height
  // first) — pin the shadow/animation rule by its full text.
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .quick-collect-card { box-shadow: 0 20px 45px rgba(0, 0, 0, 0.22); animation: qc-modal-enter 0.22s ease-out; }'), 'card must carry the deep shadow + 0.22s enter animation');
  assert.ok(stylesSrc.includes('@keyframes qc-modal-enter { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }'), 'qc-modal-enter must slide up from 12px while fading in');
});

test('redesign: touch targets — (i) 36px / (X) 34px; Change pills 22px visual / 36px hit area; :active scale', () => {
  // D-15: 36px wins over the app's 44px norm for the (i) button
  // (user-spec'd) — recorded as a deviation in the PR body. The (X)
  // close is sweep-owned: the global close-button sweep (2026-12-06,
  // rebased 2026-12-10) unified it from 36px to the standard 34px.
  const info = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .help-info-btn {');
  assert.ok(info.includes('width: 36px') && info.includes('height: 36px'), '(i) button must be 36x36');
  assert.ok(info.includes('min-height: 36px'), '(i) button min-height must be 36px');
  // P3-9: the duplicated one-line 34px rule was removed; pin the
  // governing 34px block (with background/color) by its full text.
  // G42b4: sizing/background demoted from the important tier
  // (ID selector wins); min-height stays flagged vs the button floor.
  assert.ok(stylesSrc.includes('#quickCollectModal #closeQuickCollectModalBtn {\n  width: 34px;\n  height: 34px;\n  min-width: 34px;\n  min-height: 34px;\n  background: var(--color-slate-100);'), '(X) button must be 34x34');
  const pill = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-change-pill {');
  assert.ok(pill.includes('height: 22px'), 'Change pill visual height must be 22px');
  assert.ok(pill.includes('-webkit-tap-highlight-color: transparent'), 'Change pill must suppress the tap highlight');
  const active = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-change-pill:active {');
  assert.ok(active.includes('transform: scale(0.96)'), 'Change pill must give tactile feedback (scale 0.96 on :active)');
  assert.ok(active.includes('transition: transform 0.1s ease'), 'tactile feedback must ease over 0.1s');
  const copyActive = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-copy-btn:active {');
  assert.ok(copyActive.includes('transform: scale(0.96)'), 'copy buttons must give the same tactile feedback');
});

test('redesign: long-name no-break — a 28-char single-token name renders in full, no horizontal overflow', () => {
  // Item 17: labels never shrink (flex-shrink: 0), values read
  // end-aligned. The probe measured a 28-char single-token name with
  // no horizontal overflow and a 69px Customer row at 360px — the
  // node test pins the render + the guards; the pixel measure lives
  // in the probe (measure-*.json in the prep scratch dir).
  // QC success modal 3 glitches (2026-12-05): the Customer row is
  // now two lines (label + badges / full name) with the row gap reset
  // to 0 — re-measured in real headless Chromium (real modal shell,
  // 266px slot): the 28-char token fits one line, row 73px at 360px.
  const token = 'Abcdefghijklmnopqrstuvwxyzab';
  assert.equal(token.length, 28, 'fixture must be exactly 28 chars');
  const html = cardHtml(baseReceipt({ customerName: token }));
  assert.ok(html.includes(token), 'long token name must render in full (no truncation)');
  const row = rowOf(html, '>Customer<');
  assert.ok(row, 'Customer row must exist for the long-token name');
  assert.ok(row.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'long-name Customer row must stay a container row');
  const label = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container .qc-receipt-label {');
  assert.ok(label.includes('flex-shrink: 0'), 'row labels must never shrink (item 17)');
});

test('redesign: header chip — lightning chip 28x28 (dues-zero token / #059669 / 8px), gap 8px, header bottom border', () => {
  const chip = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-title-icon {');
  assert.ok(chip.includes('width: 28px') && chip.includes('height: 28px'), 'lightning chip must be 28x28');
  assert.ok(chip.includes('background: var(--phs-dues-zero-bg)'), 'lightning chip background must be dues-zero token (G42r)');
  assert.ok(chip.includes('color: var(--color-success)'), 'lightning chip icon must be #059669');
  assert.ok(chip.includes('border-radius: var(--radius-xs)'), 'lightning chip radius must be 8px');
  const group = ruleBlock(stylesSrc, '#quickCollectModal .qc-header-actions {');
  assert.ok(group.includes('gap: var(--space-2)'), 'header actions gap must be 8px');
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .modal-heading { flex-shrink: 0; border-bottom: 1px solid #f1f5f9; margin-bottom: 0; padding-bottom: var(--space-2-5); }'), 'header bottom border must be 1px #f1f5f9');
  assert.ok(pageSrc.includes('<span class="qc-title-icon" data-ds-icon="Zap"'), 'title chip must carry the Zap icon');
});

test('redesign: footer shadow + safe-area padding + compact 380px padding', () => {
  const footer = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-footer {');
  assert.ok(footer.includes('box-shadow: 0 -4px 12px rgba(15, 23, 42, 0.06)'), 'footer top shadow must be 0 -4px 12px rgba(15,23,42,0.06)');
  assert.ok(footer.includes('padding: var(--space-2-5) 0 max(14px, env(safe-area-inset-bottom))'), 'footer must pad max(14px, safe-area-inset-bottom) at the bottom');
  assert.ok(footer.includes('background: var(--color-neutral-0)'), 'footer background rides the neutral-0 token (G42h, same white)');
  const mediaAt = stylesSrc.lastIndexOf('@media (max-width: 380px) {');
  assert.ok(mediaAt >= 0, '380px breakpoint must exist');
  const media = stylesSrc.slice(mediaAt, stylesSrc.indexOf('}', mediaAt));
  // G13z3: the symmetric pair rides padding-inline at the same 12px.
  assert.ok(media.includes('padding-inline: var(--space-3)'), 'small screens must compact the modal to 12px horizontal padding');
});

test('redesign: focus ring — emerald ring on the inline editors; compact Save/Cancel', () => {
  // D-22: the ring is verbatim (#10b981 + rgba(16,185,129,0.18) +
  // 8px) — the rgba is the ONLY new value in the whole design.
  const focus = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-input:focus {');
  assert.ok(focus.includes('border-color: var(--color-emerald)'), 'editor focus border must be #10b981');
  assert.ok(focus.includes('box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.18)'), 'editor focus ring must be 3px rgba(16,185,129,0.18)');
  assert.ok(focus.includes('border-radius: var(--radius-xs)'), 'editor focus radius must be 8px');
  const save = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-phone-actions .secondary-button,\n#quickCollectModal.qc-success-open .qc-phone-actions .text-button {');
  assert.ok(save.includes('min-height: 22px'), 'editor Save/Cancel must be compact 22px like the Change pills');
  assert.ok(save.includes('background: var(--phs-dues-zero-bg)'), 'editor Save/Cancel must carry the Change-pill look');
});

test('redesign: VIP badge — crown SVG alone (no "VIP" text, no emoji); renders for every customer', () => {
  // D-23: the crown is unconditional (every customer), so the word
  // "VIP" would be false. A deliberate change to the blessed
  // #1623/#1635 crown detail, recorded in the PR body.
  const withNumber = cardHtml();
  assert.ok(withNumber.includes('<span class="qc-vip-badge"'), 'VIP badge must render');
  // QC success modal 6 fixes (2026-12-05, item 6) + 3 glitches
  // (2026-12-05, glitch 1): the pencil sits in Line 1 with the
  // number badge, before the crown badge — the name moved to Line 2,
  // so it is no longer adjacent to the pencil.
  assert.ok(!withNumber.includes('Test Customer <button type="button" class="qc-change-pill change-btn qc-name-edit-btn" data-qc-edit-customer-name'), 'the name must no longer sit next to the pencil (Line 2 holds the name, Line 1 the pencil)');
  assert.ok(withNumber.indexOf('data-qc-edit-customer-name') < withNumber.indexOf('qc-vip-badge'), 'pencil must sit before the crown badge');
  const row = rowOf(withNumber, '>Customer<');
  assert.ok(row, 'Customer row must exist');
  assert.ok(row.includes('data-qc-edit-customer-name'), 'Line 1 must carry the name pencil');
  assert.ok(row.includes('qc-vip-badge'), 'Line 1 must carry the crown badge');
  assert.ok(row.includes('<div class="qc-cust-fullname">Test Customer</div>'), 'Line 2 must carry the full name on its own line');
  assert.ok(!withNumber.includes('👑'), 'no crown emoji anywhere on the card');
  assert.ok(!withNumber.includes('VIP'), 'no "VIP" text anywhere on the card');
  const withoutNumber = cardHtml(baseReceipt({ customerNumber: undefined }));
  assert.ok(withoutNumber.includes('<span class="qc-vip-badge"'), 'VIP badge must render even without a customer number');
  const badge = ruleBlock(stylesSrc, '.qc-vip-badge {');
  assert.ok(badge.includes('background: var(--color-warning-bg)'), 'VIP badge background rides the warning-bg token (G14g8 hex9, root #fef3c7)');
  assert.ok(badge.includes('color: var(--ds-warning)'), 'VIP badge text rides the warning token (G14g8 hex9, root #b45309)');
  assert.ok(badge.includes('border: 1px solid var(--ds-warning-border)'), 'VIP badge border rides the warning-border token (G14g8 hex9, root #fde68a)');
  assert.ok(badge.includes('border-radius: 6px'), 'VIP badge radius must be 6px');
  assert.ok(badge.includes('padding: 2px 6px'), 'VIP badge padding must be 2px 6px');
  assert.ok(badge.includes('font-size: 11px'), 'VIP badge text must be 11px');
  assert.ok(badge.includes('font-weight: 700'), 'VIP badge text must be weight 700');
  const svg = ruleBlock(stylesSrc, '.qc-vip-badge svg {');
  assert.ok(svg.includes('width: 12px') && svg.includes('height: 12px'), 'crown SVG must be 12x12');
  assert.ok(quickCollectSrc.includes("dsIcon('Crown', 12)"), 'crown must be the dsIcon Crown at 12px');
});

test('redesign: select chevron — appearance none, custom ChevronDown SVG, padding-right 28px', () => {
  const select = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-area-select {');
  assert.ok(select.includes('appearance: none'), 'Area select must hide the native arrow');
  assert.ok(select.includes('-webkit-appearance: none'), 'Area select must hide the native arrow on WebKit too');
  assert.ok(select.includes('padding-inline-end: 26px'), 'Area select must clear the chevron (26px inline-end in the base rule)');
  assert.ok(stylesSrc.includes('padding-inline: var(--space-2-5) var(--space-7)'), 'Area select padding must keep 28px on the inline-end (D-24, logical so RTL mirrors)');
  const html = cardHtml();
  assert.ok(html.includes('<span class="qc-area-chevron" aria-hidden="true">'), 'Area row must carry the chevron span');
  // dsIcon renders an inline SVG (not the string "ChevronDown").
  assert.ok(html.includes('<svg'), 'chevron must render the ChevronDown SVG');
});

test('redesign: tooltip — 260px popover, right-aligned, closes on outside tap without closing the modal', () => {
  // D-25: the (i) opens a NEW 260px popover (not the shared
  // #helpGuideDialog); content is a short summary (~2 lines).
  // The probe measured the popover 260px wide at x=179 on a 360px
  // viewport (right-aligned, fits) and fitting at 320px too.
  const popover = ruleBlock(stylesSrc, '.qc-help-popover {');
  assert.ok(popover.includes('max-width: 260px'), 'popover must be at most 260px wide');
  assert.ok(popover.includes('inset-inline-end: 0'), 'popover must be right-aligned to the header');
  assert.ok(popover.includes('background: #0f172a'), 'popover must be the dark high-contrast card');
  assert.ok(popover.includes('color: #f8fafc'), 'popover text must be #f8fafc');
  assert.ok(popover.includes('border-radius: var(--radius-sm)'), 'popover radius must be 10px');
  assert.ok(popover.includes('padding: var(--space-2-5) var(--space-3)'), 'popover padding must be 10px 12px');
  assert.ok(popover.includes('font-size: 12px'), 'popover text must be 12px');
  assert.ok(popover.includes('box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2)'), 'popover shadow must be 0 10px 25px rgba(0,0,0,0.2)');
  const popoverAt = pageSrc.indexOf('id="qcSuccessHelpPopover"');
  assert.ok(popoverAt >= 0, 'popover element must exist in the modal');
  assert.ok(pageSrc.includes('class="qc-help-popover" id="qcSuccessHelpPopover"'), 'popover must carry its class + id');
  assert.ok(pageSrc.indexOf('id="qcSuccessHelpPopover"') > pageSrc.indexOf('class="modal-heading"'), 'popover must sit inside the modal heading (position: relative)');
  assert.ok(quickCollectSrc.includes('event.stopPropagation()'), 'popover open must stop propagation (or the document handler closes the modal)');
  assert.ok(quickCollectSrc.includes("docEvent.target?.closest?.('#qcSuccessHelpPopover')"), 'outside-tap closer must ignore taps inside the popover');
  assert.ok(quickCollectSrc.includes('qc_success_help_summary'), 'popover content must use the short summary key');
  // QC success modal 6 fixes (2026-12-05, bug 3): the empty hidden
  // popover rendered anyway — the `.modal-heading > div` flex rules
  // (display: flex !important) beat the UA [hidden] rule in the
  // cascade, so it showed as a stray dark-navy pill under the (X).
  // The guard out-specifies both flex rules (1,3,1 vs 1,2,1), so the
  // hidden popover stays hidden on the success AND the pick/form
  // steps; the bare `.qc-help-popover[hidden]` selector would LOSE
  // (0,2,0), so the guard needs the modal-heading context.
  assert.ok(stylesSrc.includes('#quickCollectModal .modal-heading > div.qc-help-popover[hidden] { display: none !important; }'), 'hidden popover must be forced display:none by a guard that out-specifies the > div flex rules');
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .modal-heading > div {'), 'success header flex rule must still exist (the guard only exempts the popover)');
  assert.ok(stylesSrc.includes('#quickCollectModal:not(.qc-success-open) .modal-heading > div {'), 'pick/form header flex rule must still exist (the guard only exempts the popover)');
});

test('redesign: blue pill — Next-due value #eff6ff / #1d4ed8 via tokens; payment date stays charcoal/tabular', () => {
  // D-26: the pill padding is 2px 6px, NOT the spec's 2px 8px
  // (measured: the value is 150px in a 147px slot).
  const pill = ruleBlock(stylesSrc, '.qc-nextdue-pill {');
  assert.ok(pill.includes('background: var(--qc-blue-bg)'), 'Next-due pill background must be the --qc-blue-bg token');
  assert.ok(pill.includes('color: var(--qc-blue-text)'), 'Next-due pill text must be the --qc-blue-text token');
  assert.ok(pill.includes('border-radius: 6px'), 'Next-due pill radius must be 6px');
  assert.ok(pill.includes('padding: 2px 6px'), 'Next-due pill padding must be 2px 6px (measured deviation from the spec 2px 8px)');
  assert.ok(!pill.includes('padding: 2px var(--space-2)'), 'Next-due pill must not use the spec 2px 8px');
  assert.ok(tokensSrc.includes('--qc-blue-bg: #eff6ff'), 'token --qc-blue-bg must be #eff6ff');
  assert.ok(tokensSrc.includes('--qc-blue-text: #1d4ed8'), 'token --qc-blue-text must be #1d4ed8');
  const html = cardHtml();
  const dueRow = rowOf(html, 'Next due date');
  assert.ok(dueRow.includes('<span class="qc-nextdue-pill">05/01/2027</span>'), 'Next-due value must read as the blue pill');
  const dmRow = rowOf(html, 'Date &amp; Method');
  assert.ok(dmRow.includes('08/11/2026'), 'payment date must still read on the Date & Method row');
  assert.ok(!dmRow.includes('qc-nextdue-pill'), 'payment date must not carry the blue pill (only the next due date does)');
});

test('redesign: overscroll + colour-scheme + muted text + reduced motion', () => {
  const body = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-step--scroll {');
  assert.ok(body.includes('overscroll-behavior: contain'), 'scrollable body must contain overscroll');
  assert.ok(body.includes('scrollbar-width: thin'), 'scrollable body must use a thin scrollbar');
  // D-28a: the root declares BOTH (a literal light on the root would
  // INVITE Android force-dark); light applies to editor inputs and
  // selects only. The bare root selector occurs three times — pin by
  // full rule text.
  assert.ok(stylesSrc.includes('#quickCollectModal { color-scheme: light dark; }'), 'modal root must declare color-scheme light dark');
  assert.ok(!stylesSrc.includes('#quickCollectModal { color-scheme: light; }'), 'modal root must not declare a literal light scheme');
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .qc-receipt-card .qc-input,'), 'editor inputs must carry the light scheme');
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .qc-receipt-card select { color-scheme: light; }'), 'editor selects must carry the light scheme');
  // D-28b: labels are #475569 (the user's own muted-text minimum),
  // never the lighter #64748b.
  const label = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container .qc-receipt-label {');
  assert.ok(label.includes('color: var(--color-slate-600)'), 'labels must be at least #475569');
  // Reduced motion must kill the new 0.22s animation (the global
  // rule kills transitions only — the :active scale is a transition,
  // so it is already covered there). The reduced-motion query occurs
  // five times in the sheet — pin the modal's block by exact text.
  assert.ok(stylesSrc.includes('@media (prefers-reduced-motion: reduce) {\n  #quickCollectModal.qc-success-open .quick-collect-card { animation: none; }\n}'), 'reduced motion must kill qc-modal-enter');
});

test('redesign: tel: link — digits-only href, wa.me icon, row composes at 360px', () => {
  // D-29: the number itself dials (tel:); the MessageCircle icon
  // beside it opens WhatsApp. The probe measured the row composing
  // at 360px (70px tall, no overflow).
  const html = cardHtml();
  const phoneRow = rowOf(html, 'Mobile Number');
  assert.ok(phoneRow.includes('<a class="qc-phone-link" href="tel:+923012345678" dir="ltr">03012345678</a>'), 'phone must be a tel: link with digits only (no spaces)');
  assert.ok(phoneRow.includes('<a class="qc-wa-icon" href="https://wa.me/923012345678"'), 'WhatsApp icon must link to wa.me/<digits>');
  assert.ok(!phoneRow.includes('tel:+92 312'), 'tel: href must carry no spaces');
  assert.ok(!phoneRow.includes('wa.me/+92'), 'wa.me href must carry no + sign');
  const intl = cardHtml(baseReceipt({ phone: '+92 312 5543830' }));
  assert.ok(intl.includes('href="tel:+923125543830"'), '+92-form numbers must normalise to the same digits');
  const link = ruleBlock(stylesSrc, '.qc-phone-link {');
  assert.ok(link.includes('color: inherit'), 'phone link must keep the value look (no blue)');
  assert.ok(link.includes('text-decoration: none'), 'phone link must not underline');
});

test('redesign: dvh — max-height 90vh first, then 90dvh', () => {
  const card = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .quick-collect-card {');
  assert.ok(card.includes('max-height: 90vh'), 'card max-height must fall back to 90vh');
  assert.ok(card.includes('max-height: 90dvh'), 'card max-height must then use 90dvh (visual viewport, virtual keyboard)');
  assert.ok(card.indexOf('max-height: 90vh') < card.indexOf('max-height: 90dvh'), '90vh must come first (fallback), 90dvh second');
});

test('redesign: user-select — chrome none, data values text', () => {
  // D-31: header, labels, badges and buttons must not highlight on
  // a long-press; receipt number, name, phone and TID stay selectable.
  for (const selector of [
    '.modal-heading',
    '.qc-receipt-label',
    '.qc-num-badge',
    '.qc-method-badge',
    '.qc-change-pill',
    '.qc-copy-btn',
    '.qc-success-banner',
    '.qc-vip-badge',
  ]) {
    assert.ok(stylesSrc.includes(`#quickCollectModal.qc-success-open ${selector},`) || stylesSrc.includes(`#quickCollectModal.qc-success-open ${selector} {`), `chrome selector ${selector} must be in the none list`);
  }
  const noneAt = stylesSrc.indexOf('#quickCollectModal.qc-success-open .modal-heading,');
  const noneBlock = stylesSrc.slice(noneAt, stylesSrc.indexOf('}', noneAt));
  assert.ok(noneBlock.includes('user-select: none'), 'chrome list must set user-select none');
  const textAt = stylesSrc.indexOf('#quickCollectModal.qc-success-open .qc-meta-val,');
  const textBlock = stylesSrc.slice(textAt, stylesSrc.indexOf('}', textAt));
  assert.ok(textBlock.includes('user-select: text'), 'values list must set user-select text');
  for (const selector of ['.qc-meta-val', '.qc-hero-amount', '.qc-receipt-badge', '.qc-tid-value']) {
    assert.ok(stylesSrc.includes(`#quickCollectModal.qc-success-open ${selector},`) || stylesSrc.includes(`#quickCollectModal.qc-success-open ${selector} {`), `value selector ${selector} must be in the text list`);
  }
});

test('redesign: empty state — TID empty block only when no TID; exactly one TID block, filled OR empty', () => {
  // Trap 8: exactly ONE TID block renders — never both.
  const filled = cardHtml();
  assert.equal((filled.match(/<div class="qc-tid-block/g) || []).length, 1, 'filled card must carry exactly one TID block');
  assert.ok(filled.includes('data-qc-receipt-txnid'), 'filled block must carry the txnid hook');
  const empty = cardHtml(baseReceipt({ transactionId: '' }));
  assert.equal((empty.match(/<div class="qc-tid-block/g) || []).length, 1, 'empty card must carry exactly one TID block');
  assert.ok(empty.includes('qc-tid-block--empty'), 'empty block must carry the empty class');
  assert.ok(empty.includes('Optional Txn ID / Ref...'), 'empty block must show the placeholder');
  assert.ok(!empty.includes('data-qc-receipt-txnid'), 'empty block must carry no txnid hook');
  const noTid = cardHtml(baseReceipt({ transactionId: undefined }));
  assert.equal((noTid.match(/<div class="qc-tid-block/g) || []).length, 1, 'missing TID must render the empty block, never zero blocks');
});

test('redesign: Account-ID pill — monospace digits, #fffbeb / #b45309 / #fde68a, radius 6px, digits only', () => {
  // D-33: digits only ("42", not "#42") — it reads as an account
  // number, not an alert counter.
  const html = cardHtml();
  assert.ok(html.includes('<span class="qc-num-badge">42</span>'), 'Account-ID pill must show digits only');
  assert.ok(!html.includes('<span class="qc-num-badge">#42</span>'), 'Account-ID pill must not carry a # prefix');
  const pill = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-num-badge {');
  assert.ok(pill.includes('font-family: ui-monospace'), 'Account-ID digits must be monospace');
  assert.ok(pill.includes('background: var(--qc-amber-soft-bg)'), 'Account-ID background rides the amber-soft token (G14g8 hex9, root #fffbeb)');
  assert.ok(pill.includes('color: var(--ds-warning)'), 'Account-ID text rides the warning token (G14g8 hex9, root #b45309)');
  assert.ok(pill.includes('border: 1px solid var(--ds-warning-border)'), 'Account-ID border rides the warning-border token (G14g8 hex9, root #fde68a)');
  const base = ruleBlock(stylesSrc, '.qc-num-badge {');
  assert.ok(base.includes('border-radius: 6px'), 'Account-ID radius must be 6px');
  assert.ok(base.includes('font-weight: 800'), 'Account-ID digits must be weight 800');
});

test('redesign: grabber — 36x4px #cbd5e1 999px, mobile only (<=480px), visual only', () => {
  // D-34: visual only — the modal has no drag-to-dismiss today, and
  // none is added.
  assert.ok(pageSrc.includes('<div class="qc-modal-grabber" aria-hidden="true"></div>'), 'grabber element must exist at the top of the card');
  const grabberAt = pageSrc.indexOf('qc-modal-grabber');
  const cardAt = pageSrc.indexOf('class="quick-collect-card"');
  assert.ok(grabberAt > cardAt, 'grabber must sit inside the card');
  const base = ruleBlock(stylesSrc, '.qc-modal-grabber {');
  assert.ok(base.includes('display: none'), 'grabber must hide by default (desktop)');
  // G13v8: 500 aligned to the 480 scale step, which already has
  // earlier blocks — anchor on the grabber block itself, not the
  // first 480 in the sheet.
  const mediaAt = stylesSrc.indexOf('@media (max-width: 480px) {\n  #quickCollectModal.qc-success-open .qc-modal-grabber');
  assert.ok(mediaAt >= 0, 'grabber must show only at <=480px (G13v8 scale alignment)');
  const media = stylesSrc.slice(mediaAt, stylesSrc.indexOf('}', mediaAt) + 1);
  assert.ok(media.includes('width: 36px'), 'grabber must be 36px wide');
  assert.ok(media.includes('height: 4px'), 'grabber must be 4px tall');
  assert.ok(media.includes('background: var(--color-slate-300)'), 'grabber must be #cbd5e1');
  assert.ok(media.includes('border-radius: var(--radius-pill)'), 'grabber must be fully rounded');
  assert.ok(media.includes('display: block'), 'grabber must show at <=480px');
  assert.ok(!quickCollectSrc.includes('qc-modal-grabber'), 'no drag handler may exist (visual only)');
});

test('redesign: capture/print hiding — .is-capturing + @media print hide the four chrome controls', () => {
  // D-35: .is-capturing is PREPARATORY (no DOM-capture path exists
  // today — the share PNG is canvas-generated); the @media print
  // rule is live.
  for (const hook of ['.change-btn', '.copy-btn', '.info-btn', '.modal-close']) {
    assert.ok(stylesSrc.includes(`#quickCollectModal.qc-success-open.is-capturing ${hook},`) || stylesSrc.includes(`#quickCollectModal.qc-success-open.is-capturing ${hook} {`), `.is-capturing must hide ${hook}`);
    assert.ok(stylesSrc.includes(`#quickCollectModal.qc-success-open ${hook},`) || stylesSrc.includes(`#quickCollectModal.qc-success-open ${hook} {`), `@media print must hide ${hook}`);
  }
  const captureAt = stylesSrc.indexOf('#quickCollectModal.qc-success-open.is-capturing .change-btn,');
  const captureBlock = stylesSrc.slice(captureAt, stylesSrc.indexOf('}', captureAt));
  // G42b9: hide demoted from the important tier; ID-scoped list
  // still outranks every display rule for these controls.
  assert.ok(captureBlock.includes('display: none;'), '.is-capturing must hide with display none');
  // G19 appended its own @media print block after this one, so the
  // QC print block is no longer the last in the file: find the print
  // block that actually carries the QC chrome-hiding rule.
  let printAt = -1;
  for (let at = stylesSrc.indexOf('@media print {'); at >= 0;
       at = stylesSrc.indexOf('@media print {', at + 1)) {
    if (stylesSrc.slice(at, at + 600)
        .includes('#quickCollectModal.qc-success-open .change-btn')) {
      printAt = at;
      break;
    }
  }
  assert.ok(printAt >= 0, 'print block must exist');
  const printBlock = stylesSrc.slice(printAt, printAt + 600);
  assert.ok(printBlock.includes('#quickCollectModal.qc-success-open .change-btn'), 'print block must hide .change-btn');
  assert.ok(printBlock.includes('#quickCollectModal.qc-success-open .copy-btn'), 'print block must hide .copy-btn');
  assert.ok(printBlock.includes('#quickCollectModal.qc-success-open .info-btn'), 'print block must hide .info-btn');
  assert.ok(printBlock.includes('#quickCollectModal.qc-success-open .modal-close'), 'print block must hide .modal-close');
  assert.ok(printBlock.includes('display: none;'), 'print block must hide with display none');
  // The hook classes must exist on the real markup (trap 15).
  assert.ok(pageSrc.includes('help-info-btn info-btn'), '(i) button must carry the .info-btn hook');
  assert.ok(pageSrc.includes('close-button modal-close'), '(X) button must carry the .modal-close hook');
  assert.ok(quickCollectSrc.includes('qc-change-pill change-btn'), 'Change buttons must carry the .change-btn hook');
  assert.ok(quickCollectSrc.includes('qc-copy-btn copy-btn'), 'copy buttons must carry the .copy-btn hook');
});

test('redesign: customer full name stays readable in dark mode', () => {
  // The base rule in styles.css hard-codes a near-black colour for
  // light mode; without a dark twin the name vanished on the dark
  // nested summary container. The dark rule must ride the existing
  // dark ink token (no new hex literal in dark-contrast.css).
  const base = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-cust-fullname {');
  assert.ok(base.includes('color: #0f172a'), 'light-mode full name colour stays the hard-coded near-black');
  const dark = ruleBlock(darkSrc, '[data-theme="dark"] #quickCollectModal.qc-success-open .qc-cust-fullname {');
  assert.ok(dark.includes('color: var(--dk-ink)'), 'dark-mode full name must ride the dk-ink token like .qc-meta-val');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(dark), 'dark full-name rule carries no hex literal');
});
