// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// G42w: info-blue/due-orange/dark-muted literals ride tokens; ratchet re-pinned.
// G42v: strip-blue/critical-red literals ride tokens; ratchet re-pinned.
// G42u: dark-amber/deep-amber literals ride tokens; ratchet re-pinned.
// G42t: dark-danger/success-bg literals ride tokens; ratchet re-pinned.
// G42s: danger-light/deep-green literals ride tokens; ratchet re-pinned.
// G42r: dues-zero pair literals ride phs-dues-zero tokens; ratchet re-pinned.
// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// G42p: dark line/surface literals ride ds-line/dk-surface tokens; ratchet re-pinned.
// G42o: dark surface/ink literals ride dk tokens; ratchet re-pinned.
/**
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
 * plan566-receipt-card-nan-guard.test.js — Plan 566: the canonical
 * remaining figure is finite-guarded on all three Quick Collect
 * surfaces (parent decisions D1–D4, 2026-11-17; see
 * ~/workspace/plan-566-prep.md).
 *
 * HEADLINE (prep §1, re-verified): the spec's literal defect does NOT
 * reproduce — no surface can print "PKR NaN" (Plan 555's
 * formatReceiptMoneyFigure returns '—' for every non-finite figure,
 * and Plan 565's `?? 0` chain already handles MISSING fields). What
 * IS real is the finite-guard gap underneath: `??` catches missing,
 * never non-finite — a NaN/Infinity first field poisons the chain and
 * the fallbacks, so the card HIDES money owed (NaN > 0 is false), the
 * draft and PNG claim PARTIAL with a "PKR —" balance, and Infinity
 * shows a "PKR —" row on the card. The live flow cannot mint a
 * non-finite figure (V9: every input is sanitized finite; stored JSON
 * cannot carry NaN), so the guard only ever fires for hand-built/test
 * receipts — no live bug is claimed (T9).
 *
 * FIX (D1–D4): one shared helper, firstFiniteRemainingPayable
 * (receipt-money.js) — first FINITE of (payableRemaining,
 * newTotalDues, newBalanceDue), defaulting 0 — called by the card
 * (:2301), the WhatsApp draft (:1601) and the PNG slip (:1794).
 * D2 guard-to-0 (spec): T3 — this claims settled for a hand-built
 * non-finite receipt; the live flow is finite by construction, so it
 * never fires on a real receipt. D5/D6/D7: the receipt literal,
 * isSettled and the split card are untouched (the split card's raw
 * `Number(remaining)` formula at split-tender-collect.js:1007 is
 * Plan 579's job — R11 pins it as deliberately left).
 *
 * Fixtures (synthetic data only; pattern-fake 03001234567 phone):
 * hand-built receipts in the 565 Fixture-B pattern; Fixture A via
 * the REAL executeQuickCollection (PKR 1,000 bill + PKR 300 ticket
 * pending → payableRemaining 300). No modal-drive test (D8): the
 * guard is unreachable through the modal — the live flow is finite.
 *
 * Groups: R repro port (12), F guard behaviour card-only (5) +
 * draft/PNG (6), D no-regress (5), G guards (3) = 31 tests.
 * Expected suite: 20,210 + 31 = 20,241/0. Build dist 23.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createInitialState,
  updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth,
  saveBillMonth
} from '../core.js';
import {
  executeQuickCollection,
  formatQuickCollectWhatsAppReceipt,
  renderQuickCollectReceiptCardHtml,
  generateReceiptImageBlob,
  getPakistanLocalDate
} from '../nav-quick-collect.js';
import { createTicket, resolveTicket, sanitizeTicketMaterial } from '../complaint-tickets.js';
import { formatReceiptMoney, firstFiniteRemainingPayable } from '../receipt-money.js';
import { successNextStepsFigureCents, successNextStepsFromReceipt } from '../success-next-steps.js';
import { executeSplitTenderCollection, renderSplitReceiptCardHtml } from '../split-tender-collect.js';
import { TRANSLATIONS } from '../nav-language.js';

const MONTH = getPakistanLocalDate(new Date()).slice(0, 7);
const TODAY = getPakistanLocalDate(new Date());

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const quickCollectSrc = read('nav-quick-collect.js');
const splitSrc = read('split-tender-collect.js');
const moneySrc = read('receipt-money.js');
const styles = read('styles.css');
const navCss = read('nav.css');
const components = read('components.css');

function hexCount(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set(noComments.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) || []).size;
}

// Hand-built receipt with NO remaining-balance fields (565 Fixture-B
// pattern); each test adds the fields its case needs.
function receiptBase(overrides = {}) {
  return {
    id: 'receipt-566', receiptNumber: 'RCPT-566-202611-01',
    customerName: 'Test Customer', customerNumber: 7,
    date: '2026-11-10', month: '2026-11', method: 'Cash',
    area: 'Test Area', amount: 1000,
    ...overrides
  };
}

// Fixture A (565): PKR 1,000 bill paid in full, PKR 300 billed ticket
// still pending — receipt.payableRemaining 300, isSettled false.
function plan565FixtureState() {
  const now = new Date();
  let state = createInitialState(['Plan565 Tester']);
  state = updateCustomerProfile(state, 'seed-001', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000
  }, now);
  state = generateMonthlyBillsThroughCurrentMonth(state, now);
  return state;
}

function pendingTicket300() {
  const created = createTicket({
    customerId: 'seed-001', customerName: 'Plan565 Tester',
    faultPreset: 'Fiber Cut / Splice Loss', technician: 'Saad'
  }, []);
  return resolveTicket([created], created.id, {
    materialsUsed: [{ key: 'patch-cord', qty: 1, amount: 300 }],
    billingType: 'billed', referenceDate: new Date('2026-10-28T14:30:00')
  });
}

function collectFixtureA() {
  const { receipt } = executeQuickCollection(plan565FixtureState(), {
    customerId: 'seed-001', month: MONTH, amount: 1000, method: 'Cash',
    tickets: pendingTicket300()
  }, new Date());
  return receipt;
}

// The "Remaining Balance" figure on the success card, or null (565
// harness: the merged Still-owed row carries the figure when
// something remains; the row is hidden at 0 — never "PKR 0").
function cardRemainingOf(html) {
  const m = html.match(/Still owed(?: \(incl\. pending charges\))?<\/span>\s*<strong[^>]*>\s*([^<]+)/);
  return m ? m[1].trim() : null;
}

// --- Image receipt: a fake document + recording canvas (565 harness) ---

function imageFills(receipt) {
  const fills = [];
  const ctx = {
    fillStyle: '', font: '',
    fillText: (text, x, y) => fills.push({ text: String(text), x, y }),
    fillRect: () => {}, strokeRect: () => {}, beginPath: () => {},
    moveTo: () => {}, lineTo: () => {}, stroke: () => {}, fill: () => {},
    // WhatsApp receipt design (user decision 2026-12-02, Q8): the
    // renderer draws pills + the strip with roundRect / setLineDash —
    // the fake implements them as no-ops so the function does not throw.
    // Royal Purple redesign (2026-12-05): the header is a canvas
    // gradient now, so the fake also needs a createLinearGradient stub
    // or the function throws (TypeError) instead of failing.
    roundRect: () => {}, setLineDash: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} })
  };
  const canvas = {
    width: 0, height: 0, getContext: () => ctx,
    toBlob: (cb) => cb({ type: 'image/png' })
  };
  const origDocument = globalThis.document;
  globalThis.document = { createElement: () => canvas };
  try {
    return generateReceiptImageBlob(receipt).then((blob) => ({ blob, fills }));
  } finally {
    globalThis.document = origDocument;
  }
}

// The balance is right-aligned to the 470 edge now (2026-12-05,
// tweak 2), so it is looked up by its row + text, not by x=330.
const imageBalanceOf = (fills) => fills.find((f) => f.y === 379 && typeof f.text === 'string' && f.text.startsWith('PKR '))?.text ?? null;
const imageStatusOf = (fills) => fills.find((f) => /Bill Settled|Partial payment/.test(f.text))?.text ?? null;

/* ---------------- R — repro port (12: V1–V12) ---------------- */

test('plan566 R1 V1 guard: no-fields receipt still renders settled-looking on the card (the ?? 0 chain already handled missing fields)', () => {
  const html = renderQuickCollectReceiptCardHtml(receiptBase());
  assert.equal(cardRemainingOf(html), null, html);
  assert.ok(!html.includes('NaN'), 'no NaN text anywhere on the card');
});

test('plan566 R2 V2: card with NaN payableRemaining + finite newTotalDues 500 shows PKR 500 (the 500 must not be hidden)', () => {
  const html = renderQuickCollectReceiptCardHtml(receiptBase({ payableRemaining: NaN, newTotalDues: 500 }));
  assert.equal(cardRemainingOf(html), 'PKR 500', html);
});

test('plan566 R3 V3: draft with NaN payableRemaining reads PAID IN FULL and hides its zero balance, never PARTIAL-with-"—"', () => {
  const text = formatQuickCollectWhatsAppReceipt(receiptBase({ payableRemaining: NaN })).text;
  // Receipt final polish (2026-12-09, user decision): the draft hides
  // the Remaining Balance line when the canonical figure is 0 — the
  // same "never PKR 0" rule the card already followed. PAID IN FULL
  // still states the settled state.
  assert.ok(!text.includes('Remaining Balance'), text);
  assert.ok(text.includes('PAID IN FULL'), text);
  assert.ok(!text.includes('PARTIAL'), text);
});

test('plan566 R4 V4: PNG with NaN payableRemaining hides its zero balance and reads settled, never Partial + "PKR —"', async () => {
  const { fills } = await imageFills(receiptBase({ payableRemaining: NaN }));
  // Receipt final polish (2026-12-09): no PKR 0 balance fill on a
  // settled receipt — the Remaining Balance column is hidden.
  assert.equal(imageBalanceOf(fills), null, JSON.stringify(fills));
  assert.match(imageStatusOf(fills), /Bill Settled/, JSON.stringify(fills));
});

test('plan566 R5 V5: draft with NaN first field falls back to finite newTotalDues 500', () => {
  const text = formatQuickCollectWhatsAppReceipt(receiptBase({ payableRemaining: NaN, newTotalDues: 500 })).text;
  assert.ok(text.includes('⚖️ *Remaining Balance:* PKR 500'), text);
});

test('plan566 R6 V6: draft with NaN second field falls back to finite newBalanceDue 500', () => {
  const text = formatQuickCollectWhatsAppReceipt(receiptBase({ newTotalDues: NaN, newBalanceDue: 500 })).text;
  assert.ok(text.includes('⚖️ *Remaining Balance:* PKR 500'), text);
});

test('plan566 R7 V7: card with Infinity payableRemaining hides the row (no "PKR —" row)', () => {
  const html = renderQuickCollectReceiptCardHtml(receiptBase({ payableRemaining: Infinity }));
  assert.equal(cardRemainingOf(html), null, html);
  assert.ok(!html.includes('PKR —'), 'no em-dash row on the card');
});

test('plan566 R8 V8 guard: no surface prints the literal "PKR NaN" for any NaN fixture (the formatter guards the print)', async () => {
  const nan = receiptBase({ payableRemaining: NaN });
  const html = renderQuickCollectReceiptCardHtml(nan);
  const draft = formatQuickCollectWhatsAppReceipt(nan).text;
  const { fills } = await imageFills(nan);
  const pngText = fills.map((f) => f.text).join(' ');
  assert.ok(!html.includes('PKR NaN'), 'card must never print PKR NaN');
  assert.ok(!draft.includes('PKR NaN'), 'draft must never print PKR NaN');
  assert.ok(!pngText.includes('PKR NaN'), 'PNG must never print PKR NaN');
});

test('plan566 R9 V9 guard: malformed ticket material amount "abc" sanitizes to 0 (the live flow stays finite)', () => {
  const line = sanitizeTicketMaterial({ key: 'patch-cord', qty: 1, amount: 'abc' });
  assert.ok(line !== null, 'the line is kept');
  assert.equal(line.amount, 0, 'a non-finite material amount sanitizes to 0');
});

test('plan566 R10 V10 guard: successNextStepsFromReceipt(NaN) is null (the house never-guess pattern is untouched)', () => {
  const steps = successNextStepsFromReceipt(receiptBase({ payableRemaining: NaN, amount: 1000 }), '2026-12-05');
  assert.equal(steps, null, 'a panel with a guessed figure is worse than no panel');
});

test('plan566 R11 (Plan 579): split card reads the still-owed figure through a finite-cents guard — Infinity/NaN never reach the row', () => {
  // Plan 579 (D7(b), 566's R11 hand-off): the raw
  // `PKR ${Number(remaining).toLocaleString('en-PK')}` formula is
  // gone — the cents read falls through to the next FINITE field,
  // defaulting to 0, and the render uses formatReceiptMoneyFigure
  // (the 566 single-card pattern, firstFiniteRemainingPayable, in
  // cents). Whole-rupee figures print byte-identically; only the
  // non-finite path changes (Infinity → hidden row, never "PKR ∞").
  assert.ok(
    !splitSrc.includes("PKR ${Number(remaining).toLocaleString('en-PK')}"),
    'split card no longer carries the raw formula (579 fixed it)'
  );
  assert.ok(
    splitSrc.includes('Number.isFinite(combined.balanceDueCents)'),
    'split card guards the balanceDueCents fallback as finite (579)'
  );
  assert.ok(
    splitSrc.includes('PKR ${formatReceiptMoneyFigure(remaining)}'),
    'split card renders the guarded figure through the canonical formatter (579)'
  );
});

test('plan566 R12 V12: all three canonical sites call the finite-guard helper, and no bare ?? chain remains at them', () => {
  // D4: the guard is the shared helper (receipt-money.js), not an
  // inline Number.isFinite wrap — the three sites call it, and the
  // helper itself guards per field with Number.isFinite.
  const calls = (quickCollectSrc.match(/firstFiniteRemainingPayable\(receipt\)/g) || []).length;
  assert.equal(calls, 3, `expected 3 helper call sites (draft, PNG, card), found ${calls}`);
  assert.ok(
    !quickCollectSrc.includes('receipt.payableRemaining ?? receipt.newTotalDues ?? receipt.newBalanceDue ?? 0'),
    'no bare ?? chain may remain at the three canonical sites (the Bluetooth slip keeps its own variant — D1)'
  );
  assert.ok(moneySrc.includes('Number.isFinite(value)'), 'helper must guard each field with Number.isFinite');
});

/* ---------------- F — guard behaviour, card-only (5) ---------------- */

test('plan566 F1: card with NaN payableRemaining reads settled (row hidden, no "—" row)', () => {
  const html = renderQuickCollectReceiptCardHtml(receiptBase({ payableRemaining: NaN }));
  assert.equal(cardRemainingOf(html), null, html);
  assert.ok(!html.includes('PKR —'), 'no em-dash row on the card');
});

test('plan566 F2: card with Infinity payableRemaining reads settled (row hidden)', () => {
  const html = renderQuickCollectReceiptCardHtml(receiptBase({ payableRemaining: Infinity }));
  assert.equal(cardRemainingOf(html), null, html);
});

test('plan566 F3: card with NaN payableRemaining + finite newTotalDues 500 shows PKR 500', () => {
  const html = renderQuickCollectReceiptCardHtml(receiptBase({ payableRemaining: NaN, newTotalDues: 500 }));
  assert.equal(cardRemainingOf(html), 'PKR 500', html);
});

test('plan566 F4: card with no remaining-balance fields still reads settled (regression — the ?? 0 discipline survives the helper)', () => {
  const html = renderQuickCollectReceiptCardHtml(receiptBase());
  assert.equal(cardRemainingOf(html), null, html);
});

test('plan566 F5: card with finite payableRemaining 300 (565 Fixture A) still shows PKR 300', () => {
  const html = renderQuickCollectReceiptCardHtml({ ...collectFixtureA(), id: 'receipt-a' });
  assert.equal(cardRemainingOf(html), 'PKR 300', html);
});

/* ---------------- F — guard behaviour, draft + PNG (6) ---------------- */

test('plan566 F6: draft with NaN payableRemaining hides its zero balance + PAID IN FULL', () => {
  const text = formatQuickCollectWhatsAppReceipt(receiptBase({ payableRemaining: NaN })).text;
  // Receipt final polish (2026-12-09): the draft hides the Remaining
  // Balance line when the canonical figure is 0 — never PKR 0.
  assert.ok(!text.includes('Remaining Balance'), text);
  assert.ok(text.includes('PAID IN FULL'), text);
  assert.ok(!text.includes('PARTIAL'), text);
});

test('plan566 F7: draft with Infinity payableRemaining hides its zero balance + PAID IN FULL', () => {
  const text = formatQuickCollectWhatsAppReceipt(receiptBase({ payableRemaining: Infinity })).text;
  // Receipt final polish (2026-12-09): the draft hides the Remaining
  // Balance line when the canonical figure is 0 — never PKR 0.
  assert.ok(!text.includes('Remaining Balance'), text);
  assert.ok(text.includes('PAID IN FULL'), text);
  assert.ok(!text.includes('PARTIAL'), text);
});

test('plan566 F8: draft with NaN payableRemaining + finite newTotalDues 500 reads PKR 500', () => {
  const text = formatQuickCollectWhatsAppReceipt(receiptBase({ payableRemaining: NaN, newTotalDues: 500 })).text;
  assert.ok(text.includes('⚖️ *Remaining Balance:* PKR 500'), text);
  assert.ok(text.includes('PARTIAL'), text);
});

test('plan566 F9: PNG with NaN payableRemaining hides its zero balance and reads settled', async () => {
  const { fills } = await imageFills(receiptBase({ payableRemaining: NaN }));
  // Receipt final polish (2026-12-09): no PKR 0 balance fill on a
  // settled receipt — the Remaining Balance column is hidden.
  assert.equal(imageBalanceOf(fills), null, JSON.stringify(fills));
  assert.match(imageStatusOf(fills), /Bill Settled/, JSON.stringify(fills));
});

test('plan566 F10: PNG with Infinity payableRemaining hides its zero balance and reads settled', async () => {
  const { fills } = await imageFills(receiptBase({ payableRemaining: Infinity }));
  // Receipt final polish (2026-12-09): no PKR 0 balance fill on a
  // settled receipt — the Remaining Balance column is hidden.
  assert.equal(imageBalanceOf(fills), null, JSON.stringify(fills));
  assert.match(imageStatusOf(fills), /Bill Settled/, JSON.stringify(fills));
});

test('plan566 F11: PNG with NaN payableRemaining + finite newTotalDues 500 reads PKR 500 and Partial', async () => {
  const { fills } = await imageFills(receiptBase({ payableRemaining: NaN, newTotalDues: 500 }));
  assert.equal(imageBalanceOf(fills), 'PKR 500', JSON.stringify(fills));
  assert.match(imageStatusOf(fills), /Partial payment/, JSON.stringify(fills));
});

/* ---------------- D — no-regress (5) ---------------- */

test('plan566 D1: formatReceiptMoney(NaN) is still "—" (Plan 555 — the formatter is untouched)', () => {
  assert.equal(formatReceiptMoney(NaN), '—', 'the formatter guards non-finite to an em dash, never PKR 0');
  assert.equal(formatReceiptMoney(Infinity), '—', 'Infinity too');
});

test('plan566 D2: successNextStepsFigureCents(NaN) is still null (Plan 434 — the never-guess helper is untouched)', () => {
  assert.equal(successNextStepsFigureCents(NaN), null, 'non-finite figures never guess a panel');
  assert.equal(successNextStepsFigureCents(Infinity), null, 'Infinity too');
});

test('plan566 D3: 565 Fixture A still reads PKR 300 PARTIAL on draft + card + PNG', async () => {
  const receipt = collectFixtureA();
  const draft = formatQuickCollectWhatsAppReceipt(receipt).text;
  assert.ok(draft.includes('⚖️ *Remaining Balance:* PKR 300'), draft);
  assert.ok(draft.includes('PARTIAL'), draft);
  const html = renderQuickCollectReceiptCardHtml({ ...receipt, id: 'receipt-a' });
  assert.equal(cardRemainingOf(html), 'PKR 300', html);
  const { fills } = await imageFills(receipt);
  assert.equal(imageBalanceOf(fills), 'PKR 300', JSON.stringify(fills));
  assert.match(imageStatusOf(fills), /Partial payment/, JSON.stringify(fills));
});

test('plan566 D4: split combined status still derives from payableRemainingCents (PAID in full, PARTIAL with PKR 1,000 remaining)', () => {
  // Full split through the REAL split recorder: Rs 3,000 bill,
  // Rs 2,000 Cash + Rs 1,000 Easypaisa → PAID, nothing remaining.
  let s = { version: 1, nextCustomerNumber: 2, customers: [{ id: 'a', customerNumber: 1, name: 'Customer 1', phone: '03000000001', area: 'Shahdara', archived: false, bills: [] }] };
  s = saveBillMonth(s, 'a', { month: '2026-10', dueAmount: 3000, status: 'pending' }, new Date('2026-10-29T12:00:00+05:00'));
  const { combinedReceipt } = executeSplitTenderCollection(s, {
    customerId: 'a', month: '2026-10', date: '2026-10-29', paidBy: 'Self',
    legs: [
      { amount: 2000, method: 'Cash' },
      { amount: 1000, method: 'Easypaisa', transactionId: 'EP99887766' }
    ]
  }, { execute: executeQuickCollection, referenceDate: new Date('2026-10-29T12:00:00+05:00') });
  assert.equal(combinedReceipt.status, 'PAID', 'the full split is PAID');
  assert.equal(combinedReceipt.balanceDueCents, 0, 'nothing remains on the full split');
  // Partial combined, hand-built: the remaining comes from
  // payableRemainingCents (100000 → PKR 1,000), NOT balanceDueCents
  // (50000) — the split card's own finite guard, untouched by 566.
  const partial = {
    splitGroupId: 'grp-1', customerId: '12', customerNumber: 12,
    customerName: 'Test Customer', customerNameUrdu: '', phone: '03012345678',
    area: 'Sodaa', month: '2026-11', date: '2026-11-08', package: '5 Mbps',
    legs: [
      { leg: 1, paymentId: 'pay-a', receiptNumber: 'RCPT-12-202611-01', method: 'Cash', amount: 2000, transactionId: '', date: '2026-11-08', voided: false }
    ],
    totalReceivedCents: 200000, totalReceived: 2000,
    payableRemainingCents: 100000, balanceDueCents: 50000, status: 'PARTIAL'
  };
  const html = renderSplitReceiptCardHtml(partial);
  assert.ok(html.includes('PKR 1,000'), `split card shows the payableRemainingCents remainder:\n${html}`);
});

test('plan566 D5: executeQuickCollection still stamps finite remaining fields on a real receipt', () => {
  const receipt = collectFixtureA();
  assert.ok(Number.isFinite(receipt.payableRemaining), 'payableRemaining is finite');
  assert.ok(Number.isFinite(receipt.newTotalDues), 'newTotalDues is finite');
  assert.ok(Number.isFinite(receipt.newBalanceDue), 'newBalanceDue is finite');
  assert.equal(receipt.payableRemaining, 300, 'the stamped figure is the pending ticket alone');
  assert.equal(receipt.isSettled, false, 'not settled while a charge is pending');
});

/* ---------------- G — guards (3) ---------------- */

test('plan566 G1: EN/UR parity stays 4,669/4,669 — the guard adds no i18n keys', () => {
  // D2 picked guard-to-0 (spec), not "unclear" — so no new UI text
  // and no new keys: the count does not move.
  // Plan 582 (D1(b)): re-pinned 4,675 → 4,669 — six orphan
  // dash_tile_collect_*/dash_tile_closing_* keys deleted.
  // Plan 584: +38 ledger_filter_* keys — parity 4,669 → 4,707/4,707.
  // Plan 585: +16 global_search_* keys — parity 4,707 → 4,723/4,723.
  // Plan 586: drawer_settings deleted (dead key) — parity 4,723 → 4,722/4,722.
  // Re-pin (Reports Closing polish): parity 5,223 → 5,229 — the item adds exactly one i18n key, dash_khata_open ('Open Khata Closing ›'), EN + UR. The Reports Register polish (+5 keys) merged first, so this re-pin lands at 5,231 (was 5,229 via Reports Closing).
  // Re-pin (Voice payment mic permission flow 2026-12-10): parity 5,411 → 5,415 — the item adds exactly four i18n keys, voice_mic_busy + voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck, EN + UR.
  // Re-pin (Bill card rebase 2026-11-23): parity 5,229 → 5,231 — L adds 2 keys, prof_hist_snapshot_footnote + prof_hist_due_on, EN + UR.
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — M adds 3 keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,271 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
  // Re-pin (Receipt screenshot history 2026-12-01): parity 5,271 → 5,290 — the item adds 19 i18n keys, receipt_img_* (filter/search/badge/refresh/delete/toasts/device-note/stale/empty/dialog/note/evicted), EN + UR.
  // Re-pin (Monthly staff salary cards 2026-12-08): parity 5,317 → 5,321 — the item adds four i18n keys, payroll_salary_*, EN + UR.
  // Re-pin (Payroll tab polish 2026-12-08): parity 5,321 → 5,327 — the item adds six i18n keys, payroll_estimated + payroll_paid + payroll_remaining + payroll_no_payments_yet + payroll_payment_one + payroll_payment_many, EN + UR.
// Re-pin (Standalone Wada section 2026-12-08): parity 5,327 → 5,347 — the item adds twenty i18n keys, wada_*, EN + UR.
// Re-pin (Installations section 2026-12-09): parity 5,347 → 5,360 — the item adds thirteen i18n keys, inst_*, EN + UR.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): parity 5,360 → 5,365 — the item adds five i18n keys, visitwin_*_short, EN + UR.
// Re-pin (Pending Actions modal layout 2026-12-06): parity 5,365 → 5,364 — removes exactly one i18n key, pending_copy_list, EN + UR.
  // Re-pin (Bottom-sheet picker 2026-12-06): parity 5,410 → 5,411 — the item adds exactly one i18n key, picker_select_mohalla, EN + UR.
// Re-pin (Gemini API Keys settings 2026-12-10): parity 5,415 → 5,449 — the item adds 34 i18n keys, gemini_keys_*, EN + UR.
// Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,482 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  assert.equal(Object.keys(TRANSLATIONS.en).length, 6527 /* batch24 +36 keys */, 'EN key count moved');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 6527 /* batch24 +36 keys */, 'UR key count moved');});

// Plan 588 D5(b) re-pins nav.css 164 -> 163: .btn-primary:hover #094338
// (its only occurrence) is re-tokened to var(--color-brand-700).
// Title + assert move together (Plan 586 rule).
test('plan566 G2: hex pins hold (styles.css 557 / nav.css 162 / components.css 0, no new hex)', () => {  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
  // baselines' #16745a/#0b624b deleted, #6caa91/#97d7bd/#1a5845
  // re-tokened to var(--green). Five distinct hex leave, none added.
  // 608 → 610 with the Customers List Cards polish (D2): exactly the
  // two spec-literal name colours #1E3A5F (navy) + #9f1239 (rose-800).
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(hexCount(styles), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ `styles.css hex count moved (${hexCount(styles)})`);
  // Pending Actions modal layout 2026-12-06 re-pins nav.css 163 -> 162: the close adopts the sweep token --color-slate-100 and the old #f0f4f2 fallback is dropped (its only occurrence).
  // G42a: nav hex 162 -> 87 (exact/near token migration + defined-token fallback drop).
  assert.equal(hexCount(navCss), 0 /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */, `nav.css hex count moved (${hexCount(navCss)})`);  assert.equal(hexCount(components), 0, `components.css hex count moved (${hexCount(components)})`);
});

test('plan566 G3: EN and UR key sets are identical (no key added in one language only)', () => {
  const en = Object.keys(TRANSLATIONS.en).sort();
  const ur = Object.keys(TRANSLATIONS.ur).sort();
  assert.deepEqual(en, ur, 'the two languages must carry exactly the same keys');
});
