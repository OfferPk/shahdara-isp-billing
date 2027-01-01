// G42u: dark-amber/deep-amber literals ride tokens; ratchet re-pinned.
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { renderQuickCollectReceiptCardHtml } from '../nav-quick-collect.js';
import { renderSplitReceiptCardHtml } from '../split-tender-collect.js';
import { shortReceiptNumber } from '../receipt.js';
import { receiptShareDraftFor } from '../receipt-share-draft.js';

// QC SUCCESS CARD POLISH (2026-11-13, user spec 2026-11-12 ~15:46 PKT),
// as redesigned 2026-12-03 (Thread Z, 35-item QC success modal
// redesign, D-hero (b)):
// (1) the collected amount is a 1.75rem HERO figure at the top of the
// summary card, with the Receipt # badge beside it (the "Amount
// Collected" green pill row and the Receipt No. pill row are gone —
// the hero REPLACES them, no duplication);
// (2) receipt numbers show as the one global sequence 1, 2, 3, ... in
// the hero badge (QC receipt numbering, 2026-11-20 — the stored
// number is unchanged; a receipt without a sequence falls back to
// its stored number in the badge);
// (3) single card: Customer row is ONE row — label left, orange
// Account-ID pill + name + crown-SVG badge grouped right, name
// charcoal (not golden). Split card keeps the badge-above-label
// stack and the golden name (D-split minimal scope); both cards
// carry the crown as a SVG badge now (D-23 — the 👑 emoji is gone,
// SVG alone, no "VIP" text);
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

// The hero, or '' when the card has none. The card now carries the
// collected amount as a 1.75rem hero figure (the Amount Collected
// pill row is gone — D-hero (b), 2026-12-03) and the receipt badge
// beside it. The split card has no hero — it keeps its Total
// Received pill, so the last-pill rule still finds it there.
function amountPillOf(html) {
  const heroAt = html.indexOf('qc-hero');
  if (heroAt >= 0) {
    const start = html.lastIndexOf('<div', heroAt);
    const end = html.indexOf('</div>', heroAt);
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

// --- (1) Amount Collected: the hero figure now (the green pill row is gone) ---

test('amount: the hero carries the collected amount as a 1.75rem figure (the Amount Collected pill row is gone)', () => {
  // QC success modal redesign (2026-12-03, D-hero (b)): the Amount
  // Collected pill row is GONE — the hero REPLACES it (no duplication):
  // a 1.75rem amount figure at the top of the summary card, with the
  // Receipt # badge beside it.
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  const hero = amountPillOf(html);
  assert.ok(hero, 'card must carry the hero');
  assert.ok(hero.includes('PKR 3,000'), 'hero must carry the amount inside it');
  assert.ok(hero.includes('qc-hero-amount'), 'hero amount must carry its class');
  assert.ok(hero.includes('qc-receipt-badge'), 'hero must carry the receipt badge beside the amount');
  assert.ok(!html.includes('Amount Collected'), 'the Amount Collected pill row must be gone (replaced by the hero)');
  assert.equal((html.match(/Amount Collected/g) || []).length, 0, 'Amount Collected must appear nowhere on the card');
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
  assert.ok(pill.includes('border-radius: var(--radius-pill)'), 'pill must be fully rounded');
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

test('customer: orange Account-ID pill + name + crown badge grouped right — single card', () => {
  // QC success modal redesign (2026-12-03, D-23 + D-33 + 16:15 item
  // 3): the number badge no longer sits above the label — the
  // Customer row is ONE row (label left; badge + name + crown badge
  // grouped right), the name is charcoal per the colour hierarchy
  // (not golden), and the 👑 emoji is a styled crown-SVG badge (SVG
  // alone, no "VIP" text — the crown is unconditional, so the word
  // "VIP" would be false). A deliberate change to the blessed
  // #1623/#1635 crown detail, recorded in the PR body.
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  assert.ok(html.includes('<span class="qc-num-badge">37</span>'), 'card must show the number as a plain-digit badge');
  assert.ok(!html.includes('<span class="qc-cust-num">#37</span>'), 'card must not show the old #N chip');
  // QC success modal 6 fixes (2026-12-05, item 6) + 3 glitches
  // (2026-12-05, glitch 1): the pencil sits in Line 1 with the
  // number badge, before the crown badge — the name moved to Line 2.
  assert.ok(html.includes('<div class="qc-cust-fullname">Test Customer</div>'), 'Line 2 must carry the full name on its own line');
  assert.ok(!html.includes('Test Customer <button type="button" class="qc-change-pill change-btn qc-name-edit-btn" data-qc-edit-customer-name'), 'the name must no longer sit next to the pencil');
  assert.ok(html.indexOf('data-qc-edit-customer-name') < html.indexOf('qc-vip-badge'), 'pencil must sit before the crown badge');
  assert.ok(!html.includes('👑'), 'card must carry no crown emoji (SVG badge instead)');
  assert.ok(!html.includes('(#37)'), 'card must not show the old (#N) form');
  assert.ok(!html.includes('qc-customer-golden'), 'single-card name must no longer be golden (charcoal per the colour hierarchy)');
  assert.ok(html.indexOf('>Customer<') < html.indexOf('qc-num-badge'), 'label must precede the badge in the DOM (label left, badge right)');
});

test('customer: orange number badge above the label, golden name + crown badge last — split card', () => {
  // D-split (2026-12-03): the split card gets the Change pills ONLY
  // — its Customer row keeps the badge-above-label stack and the
  // golden name; only the 👑 emoji becomes the crown-SVG badge.
  const html = renderSplitReceiptCardHtml(baseSplit());
  assert.ok(html.includes('<span class="qc-num-badge">37</span>'), 'split card must show the number as a plain-digit badge');
  assert.ok(!html.includes('<span class="qc-cust-num">#37</span>'), 'split card must not show the old #N chip');
  assert.ok(html.includes('Test Customer <span class="qc-vip-badge"'), 'split card must show name + crown badge last on the value line');
  assert.ok(!html.includes('👑'), 'split card must carry no crown emoji (SVG badge instead)');
  assert.ok(!html.includes('(#37)'), 'split card must not show the old (#N) form');
  assert.ok(html.includes('qc-customer-golden'), 'split name must keep the golden class (D-split minimal scope)');
  assert.ok(html.indexOf('qc-num-badge') < html.indexOf('>Customer<'), 'split badge must precede the label in the DOM');
});

test('customer: golden CSS reuses the ID-pill gold — no new hex', () => {
  const golden = ruleBlock(stylesSrc, '.qc-customer-golden {');
  assert.ok(golden.includes('color: var(--color-pending-ink)'), 'golden name must use the existing ID-pill gold (G14j5 pending-ink ride)');
  const hexes = golden.match(/#[0-9a-fA-F]{3,8}/g) || [];
  assert.deepEqual(hexes, [], 'golden rule must carry no hex; the gold rides pending-ink (G14j5)');
});

test('customer: number badge CSS — solid orange fill, white digit, no new hex', () => {
  // QC success card number (2026-12-02, user): the badge copies the
  // call-centres numbered-badge look (solid orange square, white
  // digit) with the billing app's own already-counted literals.
  const badge = ruleBlock(stylesSrc, '.qc-num-badge {');
  assert.ok(badge.includes('background: var(--td-risk-moderate-deep)'), 'badge fill rides the deep-amber token (G42u, same value, theme-stable)');
  assert.ok(badge.includes('color: var(--color-neutral-0)'), 'badge digit must be white');
  assert.ok(badge.includes('font-weight: 800'), 'badge digit must be weight 800 like the call-centres reference');
  assert.ok(badge.includes('border-radius: 6px'), 'badge must be a 6px-radius square like the reference');
  const hexes = badge.match(/#[0-9a-fA-F]{3,8}/g) || [];
  assert.deepEqual(hexes.sort(), [], 'badge rule must carry no hex (G42u: amber fill rides the deep-amber token; G42i: white digit rides the neutral token)');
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
  // QC success modal redesign (2026-12-03, D-23): the crown is a
  // crown-SVG badge now, not the 👑 emoji.
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ customerName: 'TEST CUSTOMER NAME' }));
  // QC success modal 6 fixes (2026-12-05, item 6) + 3 glitches
  // (2026-12-05, glitch 1): the pencil sits in Line 1 with the
  // number badge — the long name moved to Line 2, full width.
  assert.ok(html.includes('<div class="qc-cust-fullname">TEST CUSTOMER NAME</div>'), 'long uppercase name must read on its own full-width line');
  assert.ok(!html.includes('TEST CUSTOMER NAME <button type="button" class="qc-change-pill change-btn qc-name-edit-btn" data-qc-edit-customer-name'), 'the long name must no longer sit next to the pencil');
  assert.ok(!html.includes('👑'), 'long uppercase name must carry no crown emoji (SVG badge instead)');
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

test('receipt number: the card shows the global sequence in the hero badge', () => {
  // QC success modal redesign (2026-12-03, D-hero (b)): the Receipt
  // No. pill row is GONE — the sequence lives in the hero badge
  // (with its copy button), not in an Amount-Collected-style row.
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ receiptSequence: 7 }));
  assert.ok(html.includes('qc-hero'), 'card must carry the hero');
  const badgeAt = html.indexOf('qc-receipt-badge');
  assert.ok(badgeAt >= 0, 'card must carry the receipt badge');
  const badge = html.slice(html.lastIndexOf('<div', badgeAt), html.indexOf('</div>', badgeAt));
  assert.ok(badge.includes('Receipt #0007'), 'badge must show the global sequence');
  assert.ok(badge.includes('data-qc-copy="#0007"'), 'badge must carry the receipt copy button');
  assert.ok(!html.includes('qc-receipt-number-row'), 'the Receipt No. pill row must be gone (replaced by the hero badge)');
  assert.ok(!html.includes('RCPT-12-202611-01'), 'the long stored number must not be the visible card text');
  assert.ok(!html.includes('data-full-receipt-number'), 'the header ref chip is gone');
});

test('receipt number: a receipt without a sequence falls back to its stored number in the hero badge', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  const badgeAt = html.indexOf('qc-receipt-badge');
  assert.ok(badgeAt >= 0, 'card must carry the receipt badge');
  const badge = html.slice(html.lastIndexOf('<div', badgeAt), html.indexOf('</div>', badgeAt));
  assert.ok(badge.includes('RCPT-12-202611-01'), 'legacy receipt shows its stored number in the badge, never blank');
  assert.ok(badge.includes('data-qc-copy="RCPT-12-202611-01"'), 'legacy badge still carries the copy button (it copies the stored number)');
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
  assert.equal(sequenced.receiptNumber, '#0007', 'draft must carry the sequence when the receipt has one');
  const legacy = receiptShareDraftFor(baseReceipt(), 'share text');
  assert.ok(legacy, 'draft must build from the legacy receipt');
  assert.equal(legacy.receiptNumber, 'RCPT-12-202611-01', 'draft must carry the stored number when the receipt has no sequence');
});

// --- (5) Sender: last 4 digits as their own small pill ---

test('sender: title + digits pill beside the name; the bracketed form is gone', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({
    senderTitle: 'Hamza',
    senderDigits: '3310',
    senderLabel: 'Hamza · Account last 4 digit: 3310',
  }));
  assert.ok(html.includes('Hamza'), 'sender name must show');
  assert.ok(html.includes('<span class="qc-sender-digits-pill" dir="ltr"><bdi>Account last 4 digit: 3310</bdi></span>'), 'last 4 must be their own plain-words pill');
  assert.ok(!html.includes('Hamza · Account last 4 digit: 3310'), 'the combined label must not appear on the card (name + pill instead)');
  assert.ok(html.includes('data-qc-receipt-sender'), 'sender row must be present');
});

test('sender: title-only shows no pill; digits-only shows the pill alone', () => {
  const titleOnly = renderQuickCollectReceiptCardHtml(baseReceipt({ senderTitle: 'Hamza', senderDigits: '' }));
  assert.ok(titleOnly.includes('Hamza'), 'title-only must show the name');
  assert.ok(!titleOnly.includes('qc-sender-digits-pill'), 'title-only must carry no digits pill');
  const digitsOnly = renderQuickCollectReceiptCardHtml(baseReceipt({ senderTitle: '', senderDigits: '3310' }));
  assert.ok(digitsOnly.includes('<span class="qc-sender-digits-pill" dir="ltr"><bdi>Account last 4 digit: 3310</bdi></span>'), 'digits-only must show the plain-words pill');
  assert.ok(digitsOnly.includes('data-qc-receipt-sender'), 'digits-only must still show the row');
});

test('sender: a receipt with only the combined label falls back to it, pill-less', () => {
  // Older receipts carry senderLabel only — the row must still show
  // the name, with no pill and no duplication.
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ senderLabel: 'Hamza · Account last 4 digit: 3310' }));
  assert.ok(html.includes('Hamza · Account last 4 digit: 3310'), 'combined label must show as the fallback');
  assert.ok(!html.includes('qc-sender-digits-pill'), 'fallback must carry no digits pill');
});

test('sender: no sender at all hides the row', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  assert.ok(!html.includes('data-qc-receipt-sender'), 'no sender must mean no sender row');
});

test('sender: label capped at 45% and value never splits mid-word', () => {
  // QC success modal 6 fixes (2026-12-05, bug 2): the long label
  // hogged ~55-60% of the row and the modal inherits overflow-wrap:
  // anywhere, which permits a break at ANY point inside a word —
  // that is what split a sender name mid-word. The label is capped
  // at 45% (it wraps instead of hogging the row) and the value
  // carries word-break: normal + overflow-wrap: break-word, so a
  // name wraps only at spaces from here on. No label rename: the
  // label is the shared spay_sender_name_label key (the form inputs
  // and the profile payment form use it too), so a rename would need
  // a new key — the CSS-only path keeps the parity total unchanged.
  const label = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container [data-qc-receipt-sender] .qc-receipt-label {');
  assert.ok(label.includes('max-width: 45%'), 'sender label must be capped at 45% of the row');
  const value = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-summary-container [data-qc-receipt-sender] .qc-meta-val {');
  assert.ok(value.includes('word-break: normal'), 'sender value must not break inside a word');
  assert.ok(value.includes('overflow-wrap: break-word'), 'sender value must wrap only at spaces (overriding the inherited anywhere)');
  assert.ok(quickCollectSrc.includes("t('spay_sender_name_label')"), 'sender label must stay the shared key (no rename, no new key)');
  // A two-word name with the capped label still renders both words
  // in full, in order, on the row.
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ senderTitle: 'Hamza', senderDigits: '3310' }));
  assert.ok(html.includes('Hamza'), 'sender name must still show');
  assert.ok(html.indexOf('Hamza') < html.indexOf('Account last 4 digit: 3310'), 'name must precede the digits pill');
});

test('sender: digits pill CSS — mint palette, small, no new hex', () => {
  const pill = ruleBlock(stylesSrc, '.qc-sender-digits-pill {');
  assert.ok(pill.includes('background: var(--qc-mint-bg)'), 'digits pill must use the mint background token');
  assert.ok(pill.includes('border: 1px solid var(--qc-mint-border)'), 'digits pill must use the mint border token');
  assert.ok(pill.includes('color: var(--qc-emerald-text)'), 'digits pill text must be emerald');
  assert.ok(pill.includes('border-radius: var(--radius-pill)'), 'digits pill must be fully rounded');
  assert.ok(pill.includes('font-size: 0.72rem'), 'digits pill must be small');
  assert.ok(!/#[0-9a-fA-F]{3,8}/.test(pill), 'digits pill rule must carry no hex (tokens only)');
});

// --- Wiring + fit arithmetic basis ---

test('wiring: the single card renders the global sequence in the hero badge; split legs show their own sequences', () => {
  // QC success modal redesign (2026-12-03, D-hero (b)): the single
  // card's pill rows are gone — the sequence lives in the hero badge,
  // the amount is the hero figure, the name is charcoal (no golden
  // class on the single card any more) and the crown is a SVG badge.
  assert.ok(!quickCollectSrc.includes('shortReceiptNumber(receipt.receiptNumber)'), 'single card must not shorten the header number');
  assert.ok(!quickCollectSrc.includes('qc-receipt-number-row'), 'single card must not carry the receipt-number pill row (replaced by the hero badge)');
  assert.ok(quickCollectSrc.includes('qc-hero'), 'single card must carry the hero');
  assert.ok(quickCollectSrc.includes('qc-receipt-badge'), 'single card must carry the receipt badge');
  assert.ok(quickCollectSrc.includes('formatReceiptDisplayNumber(receipt)'), 'single card must render the sequence in the hero badge');
  assert.ok(!quickCollectSrc.includes('data-full-receipt-number'), 'the header ref chip must be gone');
  assert.ok(quickCollectSrc.includes('paymentSenderTitle'), 'single-card file must split the sender title');
  assert.ok(quickCollectSrc.includes('paymentSenderDigits'), 'single-card file must split the sender digits');
  assert.ok(!quickCollectSrc.includes('qc-amount-pill'), 'single card must not carry the pill class any more (the pill rows are gone; the split card keeps it)');
  assert.ok(!quickCollectSrc.includes('qc-customer-golden'), 'single card must not carry the golden class any more (charcoal per the colour hierarchy; the split card keeps it)');
  assert.ok(quickCollectSrc.includes('qc-vip-badge'), 'single card must carry the crown badge');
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

test('fit basis: a fully-paid TAXED card has 0 half-width items — the six detail rows are container rows', () => {
  // The hidden Still-owed row gives back one 43px grid row; the pill
  // border adds 2px to the amount row. The plan552 + polish17 fit
  // tests pin the derived totals; this test pins the structure they
  // derive from. QC success rows pill (user, 2026-11-21): Customer,
  // Mobile, Date & Method, Month, Area, Next due = 6 detail rows,
  // 0 half-width items (was 6 items / 3 rows). QC success modal
  // redesign (2026-12-03): the 999px pills are gone — the six detail
  // rows are compact container rows now, and the grid itself is gone
  // (its leftovers are container rows too).
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ salesTaxCents: 4300 }));
  // Same counting as the plan552/polish17 fit tests: every
  // .qc-receipt-item minus the full-width ones (the tax row here).
  const all = (html.match(/<div class="qc-receipt-item/g) || []).length;
  const full = (html.match(/<div class="qc-receipt-item full-width/g) || []).length;
  const halfWidth = all - full;
  assert.equal(halfWidth, 0, 'fully-paid taxed card must have 0 half-width items');
  assert.equal(Math.ceil(halfWidth / 2), 0, 'fully-paid taxed card must lay out in 0 grid rows');
  const rows = (html.match(/qc-receipt-amount-row qc-receipt-detail-row/g) || []).length;
  assert.equal(rows, 7, 'fully-paid taxed card must have 7 detail container rows (six detail + tax)');
});
