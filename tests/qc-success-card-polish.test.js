import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { renderQuickCollectReceiptCardHtml } from '../nav-quick-collect.js';
import { renderSplitReceiptCardHtml } from '../split-tender-collect.js';
import { shortReceiptNumber } from '../receipt.js';
import { receiptShareDraftFor } from '../receipt-share-draft.js';

// QC SUCCESS CARD POLISH (2026-11-13, user spec 2026-11-12 ~15:46 PKT):
// (1) "Amount Collected" is one GREEN pill with the amount inside;
// (2) receipt numbers show as the one global sequence 1, 2, 3, ... in
// their own pill row in the same style (QC receipt numbering,
// 2026-11-20 — the stored number is unchanged; a receipt without a
// sequence falls back to its stored number);
// (3) customer number as a plain-digit orange badge ABOVE the
// "Customer" label, name GOLDEN with a KING 👑 at the END (QC success
// card number, 2026-12-02 — the user reversed the 2026-11-29 #N chip
// so a long name fits on one line; the crown stays at the end);
// (4) "Still owed" is HIDDEN entirely when fully paid;
// (5) the account's last 4 digits are a separate small pill beside the
// Sender name. Single + split cards, same rules where the split card
// has the row at all (it has no sender row, so item (5) is single-card
// only — documented in the PR body).

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const quickCollectSrc = read('nav-quick-collect.js');
const splitSrc = read('split-tender-collect.js');

function ruleBlock(src, selector) {
  const at = src.indexOf(selector);
  if (at < 0) return '';
  const open = src.indexOf('{', at);
  const close = src.indexOf('}', open);
  return src.slice(open + 1, close);
}

function baseReceipt(overrides = {}) {
  return {
    id: 'receipt-12',
    receiptNumber: 'RCPT-12-202611-01',
    amount: 3000,
    customerId: 'cust-37',
    customerName: 'Test Customer',
    customerNumber: 37,
    date: '2026-11-08',
    month: '2026-11',
    method: 'Cash',
    area: 'Sodaa',
    payableRemaining: 0,
    newTotalDues: 0,
    phone: '',
    ...overrides,
  };
}

function baseSplit(overrides = {}) {
  return {
    customerName: 'Test Customer',
    customerNumber: 37,
    area: 'Sodaa',
    totalReceived: 3000,
    balanceDueCents: 0,
    payableRemainingCents: 0,
    legs: [
      { leg: 1, method: 'Cash', amount: 2000, receiptNumber: 'RCPT-12-202611-01' },
      { leg: 2, method: 'Easypaisa', amount: 1000, receiptNumber: 'RCPT-12-202611-02' },
    ],
    ...overrides,
  };
}

// The amount pill div, or '' when the card has none. The card now
// carries EIGHT amount-style pills on the single card (Receipt No.,
// Amount Collected, then the six detail rows), so the helper can no
// longer take the LAST pill — that is Next due date now. It finds the
// Amount pill by its label; the split card has no 'Amount Collected'
// label, so it keeps the last-pill rule (its only pill is the Total
// Received pill).
function amountPillOf(html) {
  const labelAt = html.indexOf('Amount Collected');
  if (labelAt >= 0) {
    const start = html.lastIndexOf('<div', labelAt);
    const end = html.indexOf('</div>', labelAt);
    return html.slice(start, end);
  }
  const at = html.lastIndexOf('qc-amount-pill');
  if (at < 0) return '';
  const start = html.lastIndexOf('<div', at);
  const end = html.indexOf('</div>', at);
  return html.slice(start, end);
}

// --- (2) shortReceiptNumber: the display-only short form ---

test('shortReceiptNumber: RCPT-<cust>-<YYYYMM>-<seq> collapses to RCPT-<seq>', () => {
  assert.equal(shortReceiptNumber('RCPT-12-202611-01'), 'RCPT-1');
  assert.equal(shortReceiptNumber('RCPT-12-202611-03'), 'RCPT-3');
  assert.equal(shortReceiptNumber('RCPT-12-202611-12'), 'RCPT-12');
  assert.equal(shortReceiptNumber('RCPT-37-202611-01'), 'RCPT-1');
});

test('shortReceiptNumber: anything outside the RCPT pattern is returned as-is', () => {
  // The REC- fallback and plain book integers are not RCPT numbers —
  // the helper must never mangle them.
  assert.equal(shortReceiptNumber('REC-2611-0012-1001'), 'REC-2611-0012-1001');
  assert.equal(shortReceiptNumber('42'), '42');
  assert.equal(shortReceiptNumber(''), '');
  assert.equal(shortReceiptNumber(null), '');
  assert.equal(shortReceiptNumber(undefined), '');
  assert.equal(shortReceiptNumber('<script>alert(1)</script>'), '<script>alert(1)</script>');
});

// --- (1) Amount Collected: one green pill, amount inside ---

test('amount: the Amount row is one green pill with the label and amount inside it', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  const pill = amountPillOf(html);
  assert.ok(pill, 'card must carry an amount pill');
  assert.ok(pill.includes('Amount Collected'), 'pill must carry the label');
  assert.ok(pill.includes('PKR 3,000'), 'pill must carry the amount inside it');
  assert.equal((html.match(/Amount Collected/g) || []).length, 1, 'Amount Collected must appear once');
});

test('amount: the split card total is the same green pill', () => {
  const html = renderSplitReceiptCardHtml(baseSplit());
  const pill = amountPillOf(html);
  assert.ok(pill, 'split card must carry an amount pill');
  assert.ok(pill.includes('PKR 3,000'), 'pill must carry the total inside it');
});

test('amount: pill CSS — mint palette, pill radius, emerald label, no new hex', () => {
  const pill = ruleBlock(stylesSrc, '.qc-receipt-amount-row.qc-amount-pill {');
  assert.ok(pill.includes('background: var(--qc-mint-bg)'), 'pill must use the mint background token');
  assert.ok(pill.includes('border: 1px solid var(--qc-mint-border)'), 'pill must use the mint border token');
  assert.ok(pill.includes('border-radius: 999px'), 'pill must be fully rounded');
  assert.ok(pill.includes('padding: 2px 14px'), 'pill padding must stay 2px vertical (C4 compactness)');
  assert.ok(!/#[0-9a-fA-F]{3,8}/.test(pill), 'pill rule must carry no hex (tokens only)');
  const label = ruleBlock(stylesSrc, '.qc-receipt-amount-row.qc-amount-pill .qc-receipt-label {');
  assert.ok(label.includes('color: var(--qc-emerald-text)'), 'pill label must be emerald');
  assert.ok(label.includes('font-weight: 700'), 'pill label must be bold');
  const success = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-amount-row.qc-amount-pill {');
  assert.ok(success.includes('padding: 2px 14px'), 'success-open must pin the pill padding, not the plain row');
  const amount = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-amount {');
  assert.ok(amount.includes('font-size: 1.3rem'), 'amount must stay 1.3rem on success-open');
});

// --- (3) Customer: plain number, golden name, crown ---

test('customer: orange number badge above the label, golden name + crown last — single card', () => {
  // QC success card number (2026-12-02, user): the number leaves the
  // value line and becomes a plain-digit orange badge ABOVE the
  // "Customer" label, so a long name fits on one line — the 2026-11-29
  // #N chip (name + #N + crown) is reversed by the user's own ask,
  // so this pin is updated, not waived. Crown stays at the end of
  // the name (PR #1623).
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  assert.ok(html.includes('<span class="qc-num-badge">37</span>'), 'card must show the number as a plain-digit badge');
  assert.ok(!html.includes('<span class="qc-cust-num">#37</span>'), 'card must not show the old #N chip');
  assert.ok(html.includes('Test Customer 👑'), 'card must show name + crown last on the value line');
  assert.ok(!html.includes('👑 Test Customer'), 'crown must no longer lead the name');
  assert.ok(!html.includes('(#37)'), 'card must not show the old (#N) form');
  assert.ok(html.includes('qc-customer-golden'), 'name must carry the golden class');
  assert.ok(html.indexOf('qc-num-badge') < html.indexOf('>Customer<'), 'badge must precede the label in the DOM');
});

test('customer: orange number badge above the label, golden name + crown last — split card', () => {
  const html = renderSplitReceiptCardHtml(baseSplit());
  assert.ok(html.includes('<span class="qc-num-badge">37</span>'), 'split card must show the number as a plain-digit badge');
  assert.ok(!html.includes('<span class="qc-cust-num">#37</span>'), 'split card must not show the old #N chip');
  assert.ok(html.includes('Test Customer 👑'), 'split card must show name + crown last on the value line');
  assert.ok(!html.includes('👑 Test Customer'), 'split crown must no longer lead the name');
  assert.ok(!html.includes('(#37)'), 'split card must not show the old (#N) form');
  assert.ok(html.indexOf('qc-num-badge') < html.indexOf('>Customer<'), 'split badge must precede the label in the DOM');
});

test('customer: golden CSS reuses the ID-pill gold — no new hex', () => {
  const golden = ruleBlock(stylesSrc, '.qc-customer-golden {');
  assert.ok(golden.includes('color: #704600'), 'golden name must use the existing ID-pill gold');
  const hexes = golden.match(/#[0-9a-fA-F]{3,8}/g) || [];
  assert.deepEqual(hexes, ['#704600'], 'golden rule must carry no hex beyond the existing gold');
});

test('customer: number badge CSS — solid orange fill, white digit, no new hex', () => {
  // QC success card number (2026-12-02, user): the badge copies the
  // call-centres numbered-badge look (solid orange square, white
  // digit) with the billing app's own already-counted literals.
  const badge = ruleBlock(stylesSrc, '.qc-num-badge {');
  assert.ok(badge.includes('background: #d97706'), 'badge fill must be the existing amber literal (theme-stable)');
  assert.ok(badge.includes('color: #fff'), 'badge digit must be white');
  assert.ok(badge.includes('font-weight: 800'), 'badge digit must be weight 800 like the call-centres reference');
  assert.ok(badge.includes('border-radius: 6px'), 'badge must be a 6px-radius square like the reference');
  const hexes = badge.match(/#[0-9a-fA-F]{3,8}/g) || [];
  assert.deepEqual(hexes.sort(), ['#d97706', '#fff'], 'badge rule must carry no hex beyond the two already-counted ones');
  const stack = ruleBlock(stylesSrc, '.qc-cust-left {');
  assert.ok(stack.includes('flex-direction: column'), 'badge + label must stack vertically');
  assert.ok(stack.includes('align-items: flex-start'), 'stack must be left-aligned');
});

test('customer: long UPPERCASE name reads name + crown only on the value line — no chip eating the width', () => {
  // The user's report (2026-12-02): an 18-char uppercase name wrapped
  // because the #N chip + crown ate ~47px of the value's width. With
  // the number above the label, the value line carries only the name
  // + crown, so the same name fits on one line (the measured row
  // heights are pinned in tests/polish17-qc-success-fit.test.js).
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ customerName: 'TEST CUSTOMER NAME' }));
  assert.ok(html.includes('TEST CUSTOMER NAME 👑'), 'long uppercase name must read with the crown on the value line');
  assert.ok(!html.includes('qc-cust-num'), 'value line must carry no #N chip');
});

// --- (4) Still owed: hidden when fully paid, shown when anything is owed ---

test('still owed: the row is HIDDEN entirely on a fully-paid single card', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ payableRemaining: 0 }));
  assert.ok(!html.includes('Still owed'), 'fully-paid card must not carry a Still owed row');
  assert.ok(!html.includes('Fully paid'), 'fully-paid card must not carry a Fully paid row either — the settled state lives in the still-owes pill');
  assert.ok(!html.includes('PKR 0'), 'no PKR 0 text may appear');
});

test('still owed: the row is HIDDEN entirely on a fully-paid split card', () => {
  const html = renderSplitReceiptCardHtml(baseSplit({ payableRemainingCents: 0, balanceDueCents: 0 }));
  assert.ok(!html.includes('Still owed'), 'fully-paid split card must not carry a Still owed row');
  assert.ok(!html.includes('Fully paid'), 'fully-paid split card must not carry a Fully paid row either');
});

test('still owed: the row is SHOWN with the figure when anything is still owed', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ payableRemaining: 1000, newTotalDues: 1000 }));
  assert.ok(html.includes('Still owed'), 'partial card must keep the Still owed row');
  assert.ok(html.includes('PKR 1,000'), 'partial card must show the owed figure');
  const split = renderSplitReceiptCardHtml(baseSplit({ payableRemainingCents: 100000, balanceDueCents: 100000 }));
  assert.ok(split.includes('Still owed'), 'partial split card must keep the Still owed row');
  assert.ok(split.includes('PKR 1,000'), 'partial split card must show the owed figure');
});

test('still owed: charges pending keeps the charged label when the figure is > 0', () => {
  // Sharafat 2: a split that settles every bill while a charge is
  // pending still reads "Still owed" — the hide rule keys on the
  // canonical payable remainder, not on the bill dues alone.
  const html = renderQuickCollectReceiptCardHtml({ ...baseReceipt(), payableRemaining: 300, newTotalDues: 300, ticketChargesPending: 300 });
  assert.ok(html.includes('Still owed (incl. pending charges)'), 'charged label must appear when charges remain');
  assert.ok(html.includes('PKR 300'), 'charged figure must show');
});

// --- (2) Receipt number on the card: the global sequence in its own pill row (QC receipt numbering, 2026-11-20 — the QC-bottom D4
// full-number chip is retired: the number is 1, 2, 3, ... now, the same
// number the WhatsApp draft carries; the stored RCPT-/REC- numbers
// are unchanged) ---

test('receipt number: the card shows the global sequence in an Amount-Collected-style pill row', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ receiptSequence: 7 }));
  const rowAt = html.indexOf('qc-receipt-number-row');
  assert.ok(rowAt >= 0, 'card must carry a receipt-number pill row');
  const row = html.slice(html.lastIndexOf('<div', rowAt), html.indexOf('</div>', rowAt));
  assert.ok(row.includes('Receipt No.'), 'pill row must label the number');
  assert.ok(row.includes('>7<'), 'pill row must show the global sequence');
  assert.ok(row.includes('qc-amount-pill'), 'pill row must reuse the Amount Collected pill classes');
  assert.ok(!html.includes('>RCPT-12-202611-01<'), 'the long stored number must not be the visible card text');
  assert.ok(!html.includes('data-full-receipt-number'), 'the header ref chip is gone');
});

test('receipt number: a receipt without a sequence falls back to its stored number in the pill row', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  const rowAt = html.indexOf('qc-receipt-number-row');
  assert.ok(rowAt >= 0, 'card must carry a receipt-number pill row');
  const row = html.slice(html.lastIndexOf('<div', rowAt), html.indexOf('</div>', rowAt));
  assert.ok(row.includes('>RCPT-12-202611-01<'), 'legacy receipt shows its stored number, never blank');
});

test('receipt number: split legs show the short form', () => {
  const html = renderSplitReceiptCardHtml(baseSplit());
  assert.ok(html.includes('RCPT-1'), 'leg 1 must show RCPT-1');
  assert.ok(html.includes('RCPT-2'), 'leg 2 must show RCPT-2');
  assert.ok(!html.includes('RCPT-12-202611-01'), 'split legs must not show the full stored number');
  assert.ok(!html.includes('RCPT-12-202611-02'), 'split legs must not show the full stored number');
});

test('receipt number: the stored number is UNCHANGED — the draft carries the sequence when the receipt has one, the stored number otherwise', () => {
  // The card shows the sequence, but the payment's identity (search,
  // jump-to-receipt, reversal links, gap audit, reprints, offline
  // queue, VER) keeps the stored number. The draft is the proof — it
  // is built from the same receipt object: with a sequence it carries
  // the sequence, without one it carries the stored number.
  const sequenced = receiptShareDraftFor(baseReceipt({ receiptSequence: 7 }), 'share text');
  assert.ok(sequenced, 'draft must build from the receipt');
  assert.equal(sequenced.receiptNumber, '7', 'draft must carry the sequence when the receipt has one');
  const legacy = receiptShareDraftFor(baseReceipt(), 'share text');
  assert.ok(legacy, 'draft must build from the legacy receipt');
  assert.equal(legacy.receiptNumber, 'RCPT-12-202611-01', 'draft must carry the stored number when the receipt has no sequence');
});

// --- (5) Sender: last 4 digits as their own small pill ---

test('sender: title + digits pill beside the name; the bracketed form is gone', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({
    senderTitle: 'Hamza',
    senderDigits: '3310',
    senderLabel: 'Hamza (…3310)',
  }));
  assert.ok(html.includes('Hamza'), 'sender name must show');
  assert.ok(html.includes('<span class="qc-sender-digits-pill">…3310</span>'), 'last 4 must be their own pill');
  assert.ok(!html.includes('Hamza (…3310)'), 'the bracketed combined label must not appear on the card');
  assert.ok(html.includes('data-qc-receipt-sender'), 'sender row must be present');
});

test('sender: title-only shows no pill; digits-only shows the pill alone', () => {
  const titleOnly = renderQuickCollectReceiptCardHtml(baseReceipt({ senderTitle: 'Hamza', senderDigits: '' }));
  assert.ok(titleOnly.includes('Hamza'), 'title-only must show the name');
  assert.ok(!titleOnly.includes('qc-sender-digits-pill'), 'title-only must carry no digits pill');
  const digitsOnly = renderQuickCollectReceiptCardHtml(baseReceipt({ senderTitle: '', senderDigits: '3310' }));
  assert.ok(digitsOnly.includes('<span class="qc-sender-digits-pill">…3310</span>'), 'digits-only must show the pill');
  assert.ok(digitsOnly.includes('data-qc-receipt-sender'), 'digits-only must still show the row');
});

test('sender: a receipt with only the combined label falls back to it, pill-less', () => {
  // Older receipts carry senderLabel only — the row must still show
  // the name, with no pill and no duplication.
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ senderLabel: 'Hamza (…3310)' }));
  assert.ok(html.includes('Hamza (…3310)'), 'combined label must show as the fallback');
  assert.ok(!html.includes('qc-sender-digits-pill'), 'fallback must carry no digits pill');
});

test('sender: no sender at all hides the row', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  assert.ok(!html.includes('data-qc-receipt-sender'), 'no sender must mean no sender row');
});

test('sender: digits pill CSS — mint palette, small, no new hex', () => {
  const pill = ruleBlock(stylesSrc, '.qc-sender-digits-pill {');
  assert.ok(pill.includes('background: var(--qc-mint-bg)'), 'digits pill must use the mint background token');
  assert.ok(pill.includes('border: 1px solid var(--qc-mint-border)'), 'digits pill must use the mint border token');
  assert.ok(pill.includes('color: var(--qc-emerald-text)'), 'digits pill text must be emerald');
  assert.ok(pill.includes('border-radius: 999px'), 'digits pill must be fully rounded');
  assert.ok(pill.includes('font-size: 0.72rem'), 'digits pill must be small');
  assert.ok(!/#[0-9a-fA-F]{3,8}/.test(pill), 'digits pill rule must carry no hex (tokens only)');
});

// --- Wiring + fit arithmetic basis ---

test('wiring: the single card renders the global sequence in its pill row; split legs show their own sequences', () => {
  assert.ok(!quickCollectSrc.includes('shortReceiptNumber(receipt.receiptNumber)'), 'single card must not shorten the header number');
  assert.ok(quickCollectSrc.includes('qc-receipt-number-row'), 'single card must carry the receipt-number pill row');
  assert.ok(quickCollectSrc.includes('receipt.receiptSequence'), 'single card must render the sequence in the pill row');
  assert.ok(!quickCollectSrc.includes('data-full-receipt-number'), 'the header ref chip must be gone');
  assert.ok(quickCollectSrc.includes('paymentSenderTitle'), 'single-card file must split the sender title');
  assert.ok(quickCollectSrc.includes('paymentSenderDigits'), 'single-card file must split the sender digits');
  assert.ok(quickCollectSrc.includes('qc-amount-pill'), 'single card must carry the pill class');
  assert.ok(quickCollectSrc.includes('qc-customer-golden'), 'single card must carry the golden class');
  assert.ok(quickCollectSrc.includes('qc-sender-digits-pill'), 'single card must carry the digits pill');
  assert.ok(splitSrc.includes('shortReceiptNumber'), 'split-card file must import the helper');
  assert.ok(splitSrc.includes('leg.receiptSequence'), 'split legs must show their own sequence');
  assert.ok(splitSrc.includes('shortReceiptNumber(leg.receiptNumber)'), 'split legs without a sequence fall back to the short form');
  assert.ok(splitSrc.includes('qc-amount-pill'), 'split card must carry the pill class');
  assert.ok(splitSrc.includes('qc-customer-golden'), 'split card must carry the golden class');
  // The settled state left the card row: neither builder may reference
  // the FULLY_PAID text any more — the still-owes pill states it.
  assert.ok(!quickCollectSrc.includes('SUCCESS_NEXT_STEPS_FULLY_PAID_TEXT'), 'single-card file must not reference the Fully paid text');
  assert.ok(!splitSrc.includes('SUCCESS_NEXT_STEPS_FULLY_PAID_TEXT'), 'split-card file must not reference the Fully paid text');
});

test('fit basis: a fully-paid TAXED card has 0 half-width items — the six detail rows are pill rows', () => {
  // The hidden Still-owed row gives back one 43px grid row; the pill
  // border adds 2px to the amount row. The plan552 + polish17 fit
  // tests pin the derived totals; this test pins the structure they
  // derive from. QC success rows pill (user, 2026-11-21): Customer,
  // Mobile, Date & Method, Month, Area, Next due = 6 pill rows now,
  // 0 half-width items (was 6 items / 3 rows).
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ salesTaxCents: 4300 }));
  // Same counting as the plan552/polish17 fit tests: every
  // .qc-receipt-item minus the full-width ones (the tax row here).
  const all = (html.match(/<div class="qc-receipt-item/g) || []).length;
  const full = (html.match(/<div class="qc-receipt-item full-width/g) || []).length;
  const halfWidth = all - full;
  assert.equal(halfWidth, 0, 'fully-paid taxed card must have 0 half-width items');
  assert.equal(Math.ceil(halfWidth / 2), 0, 'fully-paid taxed card must lay out in 0 grid rows');
  const pills = (html.match(/qc-receipt-amount-row qc-amount-pill qc-receipt-detail-row/g) || []).length;
  assert.equal(pills, 6, 'fully-paid taxed card must have 6 detail pill rows');
});
