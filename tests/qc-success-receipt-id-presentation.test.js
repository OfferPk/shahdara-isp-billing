// QC success modal redesign (2026-12-03, D-hero (b)): the pill row is
// gone — the receipt badge REPLACES the Receipt No. row. The number
// lives in the hero as "Receipt #<sequence>" with a copy button; the
// full stored number stays stored (search, reprints, PNG, VER all read
// it) and is no longer the visible card text. Split legs show their own
// sequences, falling back to the short form when they have none.
// The stored number must NOT change (exact-match keys for
// reprints/search, the Plan 381 preview contract, numbers already on
// paper/PNG/drafts) — this fix is presentation-only.
//
// Pins (redesign):
//  - the hero badge carries "Receipt #<sequence>" (fallback: the full
//    stored number, escaped), with a copy button;
//  - the WhatsApp draft still reads "🧾 *Receipt No:*
//    RCPT-12-202611-01", and the PNG slip still reads "Receipt #:";
//  - the split card header is untouched (a title, not a number);
//  - the distinct-hex count in styles.css does not grow (zero new hex).
// Pattern-fake data only: Test Customer, RCPT-12-202611-01,
// 03012345678.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  renderQuickCollectReceiptCardHtml,
  formatQuickCollectWhatsAppReceipt,
} from '../nav-quick-collect.js';
import { renderSplitReceiptCardHtml } from '../split-tender-collect.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const pngSrc = read('png-receipt.js');

const RECEIPT_ID = 'RCPT-12-202611-01';

function baseReceipt(overrides = {}) {
  return {
    id: 'receipt-12',
    receiptNumber: RECEIPT_ID,
    amount: 1000,
    customerName: 'Test Customer',
    customerNumber: 12,
    date: '2026-11-08',
    month: '2026-11',
    method: 'Cash',
    area: 'Sodaa',
    payableRemaining: 0,
    newTotalDues: 0,
    ...overrides,
  };
}

const SPLIT_COMBINED = {
  splitGroupId: 'grp-1',
  customerId: '12',
  customerNumber: 12,
  customerName: 'Test Customer',
  customerNameUrdu: '',
  phone: '03012345678',
  area: 'Sodaa',
  month: '2026-11',
  date: '2026-11-08',
  package: '5 Mbps',
  legs: [
    { leg: 1, paymentId: 'pay-a', receiptNumber: 'RCPT-12-202611-01', method: 'Cash', amount: 500, transactionId: '', date: '2026-11-08', voided: false },
    { leg: 2, paymentId: 'pay-b', receiptNumber: 'RCPT-12-202611-02', method: 'Easypaisa', amount: 500, transactionId: 'TID-000001', date: '2026-11-08', voided: false },
  ],
  totalReceivedCents: 100000,
  totalReceived: 1000,
  balanceDueCents: 0,
  status: 'PAID',
};

// The hero receipt badge, from its opening tag to its closing
// </span> — the badge that carries "Receipt #<sequence>" + the copy
// button. (QC success modal redesign 2026-12-03: replaces the old
// .qc-receipt-number-row pill row — the badge is the number's home now.)
function receiptBadgeOf(html) {
  const start = html.indexOf('qc-receipt-badge');
  assert.ok(start >= 0, 'card must carry a receipt badge');
  const open = html.lastIndexOf('<span', start);
  const end = html.indexOf('</span>', start);
  return html.slice(open, end);
}

function ruleBlock(css, selectorWithBrace) {
  const start = css.indexOf(selectorWithBrace);
  assert.ok(start >= 0, `missing rule ${selectorWithBrace}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

test('REPRO: the hero badge carries "Receipt #" immediately before the sequence value', () => {
  const badge = receiptBadgeOf(renderQuickCollectReceiptCardHtml(baseReceipt({ receiptSequence: 7 })));
  assert.ok(badge.includes('Receipt #'), 'badge must label the number');
  // QC receipt numbering (2026-11-20): the header chip is gone — the
  // number lives in the hero badge as the one global sequence, with a
  // copy button. The full stored number stays stored (search, reprints,
  // PNG, VER all read it); it is no longer the visible card text.
  // Split legs show their own sequences, falling back to the short form
  // when they have none.
  // QC success modal redesign (2026-12-03, D-hero (b)): the badge
  // REPLACES the Receipt No. pill row — "Receipt #0007" in the hero, not
  // a "Receipt No." label + amount-style value in a pill row.
  assert.ok(badge.includes('Receipt #0007'), 'badge must show the global sequence');
  assert.ok(!badge.includes('RCPT-12-202611-01'), 'badge must not show the long stored number');
  assert.ok(!badge.includes('RCPT-12 · 202611 · 01'), 'id must never be respaced or regrouped');
  const labelAt = badge.indexOf('Receipt #');
  const idAt = badge.indexOf('7', labelAt);
  assert.ok(labelAt >= 0 && idAt > labelAt, 'label must sit immediately before the value');
  assert.ok(badge.includes('data-qc-copy="#0007"'), 'badge must carry the copy button for the sequence');
  // Numbering lands second (§0.4 empty-header rule): the header div is
  // gone entirely — the micro-polish removed the shared badge and
  // numbering removed the ref chip — so there is no header left to
  // carry the label or the number.
  const card = renderQuickCollectReceiptCardHtml(baseReceipt({ receiptSequence: 7 }));
  assert.ok(!card.includes('qc-receipt-header'), 'card must not carry a receipt header any more');
});

test('the label and value live inside one .qc-receipt-badge', () => {
  const badge = receiptBadgeOf(renderQuickCollectReceiptCardHtml(baseReceipt({ receiptSequence: 7 })));
  assert.equal((badge.match(/qc-receipt-badge/g) || []).length, 1, 'exactly one receipt badge on the card');
  // Match the label text, not the bare words — the hero comment above
  // the badge also mentions the number.
  const labelAt = badge.indexOf('Receipt #');
  const idAt = badge.indexOf('7', labelAt);
  assert.ok(labelAt >= 0 && idAt > labelAt, 'badge must open before the label and the value, label first');
  // QC success modal redesign (2026-12-03, D-hero (b)): the hero badge
  // replaces the Amount-Collected-style pill row — the badge carries the
  // number, the hero carries the amount. The pill-row classes are gone.
  assert.ok(!badge.includes('qc-amount-pill'), 'the badge must not reuse the Amount Collected pill classes');
  assert.ok(!badge.includes('qc-receipt-number-row'), 'the pill row must be gone');
});

test('the wrapper carries margin-inline-start: auto and lays the group out in one row', () => {
  const ref = ruleBlock(stylesSrc, '.qc-receipt-ref {');
  assert.ok(ref.includes('display: inline-flex'), 'wrapper must lay label + id out in one row');
  assert.ok(ref.includes('align-items: center'), 'wrapper must centre the label against the chip');
  assert.ok(ref.includes('gap: 6px'), 'wrapper gap must be 6px');
  assert.ok(ref.includes('white-space: nowrap'), 'wrapper must not wrap mid-number');
  // Sharafat 95: the wrapper's spacer is a logical margin now
  // (margin-inline-start: auto) so the group still right-aligns in Urdu mode.
  assert.ok(ref.includes('margin-inline-start: auto'), 'wrapper must right-align the group');
  // The success-open .qc-receipt-id rule is scoped to the split
  // card's direct-child title (the ordinary id is nested inside the
  // wrapper now, so the rule must not reach it — an auto margin on
  // the inner id would split the label and the chip apart).
  const idOverride = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-header > .qc-receipt-id {');
  assert.ok(idOverride.includes('white-space: nowrap'), 'split title must still not wrap on success');
  // Sharafat 95: the split title's spacer is a logical margin now
  // (margin-inline-start: auto) so it still right-aligns in Urdu mode.
  assert.ok(idOverride.includes('margin-inline-start: auto'), 'split title must stay right-aligned on success');
  assert.ok(!stylesSrc.includes('#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-id { white-space: nowrap; margin-left: auto; }'), 'the unscoped id rule must be gone — it would reach the wrapped id');
});

test('the id chip has a dark variant rule (the id had none of its own)', () => {
  const dark = ruleBlock(stylesSrc, '[data-theme="dark"] .qc-txnid-code {');
  assert.ok(dark.includes('background: rgb(51 65 85)'), 'dark chip background must exist'); // G42an dark7: same value, modern rgb spelling
  assert.ok(dark.includes('color: var(--color-slate-900)'), 'dark chip text must exist'); // G42ak: same dark value via the slate-900 step
});

test('the receipt number is HTML-escaped — a hostile stored value cannot break the badge', () => {
  // A legacy receipt without a sequence falls back to its stored
  // number in the hero badge, so the fallback value must be escaped
  // exactly like the chip value was. (A sequence itself is an
  // integer and can never carry markup.)
  // QC success modal redesign (2026-12-03, D-hero (b)): the badge
  // carries the fallback now, not the pill row.
  const badge = receiptBadgeOf(renderQuickCollectReceiptCardHtml(baseReceipt({ receiptNumber: '<script>alert(1)</script>' })));
  assert.ok(!badge.includes('<script>alert(1)</script>'), 'raw markup must never reach the badge');
  assert.ok(badge.includes('&lt;script&gt;'), 'fallback value must be escaped');
});

test('the WhatsApp draft still reads the labelled receipt number, byte-identical', () => {
  const { text } = formatQuickCollectWhatsAppReceipt(baseReceipt());
  assert.ok(text.includes(`🧾 *Receipt No:* ${RECEIPT_ID}`), 'draft must keep its labelled number');
});

test('the PNG slip still reads "Receipt #:" — the chip is card-only', () => {
  assert.ok(pngSrc.includes('Receipt #:'), 'PNG slip must keep its own label');
});

test('the split card header is untouched — it shows a title, not a number', () => {
  const split = renderSplitReceiptCardHtml(SPLIT_COMBINED);
  assert.ok(!split.includes('qc-receipt-ref'), 'split header must not gain the ordinary-card wrapper');
  assert.ok(!split.includes('Receipt No.'), 'split header must not gain the label');
  assert.ok(split.includes('qc-receipt-id'), 'split header must keep its id');
  // QC Success Card Polish (2026-11-13): the leg rows show the SHORT
  // form, same as the single card — the full stored numbers stay in
  // the stored leg data, the draft and the print sheet.
  assert.ok(split.includes('RCPT-1'), 'split leg 1 must show the short form');
  assert.ok(split.includes('RCPT-2'), 'split leg 2 must show the short form');
  assert.ok(!split.includes('RCPT-12-202611-01'), 'split legs must not show the full stored number');
  assert.ok(!split.includes('RCPT-12-202611-02'), 'split legs must not show the full stored number');
});

test('the distinct-hex count in styles.css does not grow — zero new hex', () => {
  // Recorded baseline in tests/design-tokens-230.test.js: 621.
  // Counted exactly the ratchet's way: comments stripped, 6- or
  // 3-digit hex only.
  const distinct = new Set(stylesSrc.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(distinct.size <= 621, `styles.css has ${distinct.size} distinct hex colours, baseline is 621`);
});
