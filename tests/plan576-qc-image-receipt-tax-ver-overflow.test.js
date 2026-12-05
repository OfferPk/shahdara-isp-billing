/**
 * plan576-qc-image-receipt-tax-ver-overflow.test.js — Plan 576: the Quick
 * Collect canvas image receipt shows the sales-tax row and the VER code,
 * and the name / method / paid-by fields stay inside the canvas.
 *
 * Parent decisions (2026-11-18, D1–D9 all (a)):
 *  - D1(a): both new rows in the existing whitespace, canvas stays
 *    600x540, NO row moves — tax at y=336 (the 315–350 gap), VER at
 *    y=400 (the 375–420 gap). The tax y is 336, not 338: the bilingual
 *    label's Urdu descenders hang ~4px below the baseline and the grid
 *    labels' ascenders rise to ~y341, so 336 keeps 1px clear where 338
 *    would touch.
 *  - D2(a): "ordinary short receipt is visually unchanged" is redefined
 *    as "every existing row keeps its exact text + coordinates; the
 *    ordinary receipt gains ONLY the VER row (no tax row when untaxed)".
 *  - D3(a): tax label = the bilingual SALES_TAX_RECEIPT_LABEL
 *    ('Sales tax / سیلز ٹیکس (19.5%)') — this surface already prints
 *    Urdu, so the bilingual label matches the canvas.
 *  - D4(a): VER is derived INSIDE generateReceiptImageBlob — the
 *    receipt.js:724 pattern — from the GENERATED REC-… receipt number,
 *    NOT the QC receipt's RCPT-… display number. Deriving from RCPT-…
 *    prints a code that does NOT match the profile reprint's code for
 *    the same payment (proven by probe in Plan 575's D7 correction —
 *    the reprint derives its number via generateReceiptNumber,
 *    receipt.js:329). customerId is the CUSTOMER NUMBER (T7 — the QC
 *    receipt's customerId is the internal id). A split image carries NO
 *    combined VER row — VER is per-leg (Plan 575 D6).
 *  - D5(a): TRUNCATE with ellipsis via measureText, single line each,
 *    existing y-coords kept (wrapping the name has no free slot: a
 *    second line at y≈197 collides with the account line at y=202).
 *  - D6(a): account line + Txn ID are OUT (named follow-ups, not this
 *    PR) — so the G5 width sweep EXCLUDES the account line (y202) and
 *    the Txn ID line (y442, x30) by decision, and no test asserts them.
 *  - D7(a): package line is OUT (named follow-up).
 *  - D8(a): this new file (the 551/555/566–575 pattern).
 *  - D9(a): rendered-PNG visual check required before merge (unit
 *    tests prove the clamp logic under a stub measure, not the pixels).
 *
 * REDESIGN (user decision 2026-12-02 — WhatsApp receipt design):
 *  - D1(a) + D2(a) are SUPERSEDED: the canvas is now 500x556, every
 *    row moved to the new y-map (bar 0..4 · header 4..94 · receipt/date
 *    129 · divider 144 · name 179 · account 206 · amount box 229..319
 *    · tax 340 · grid labels 354 / values 379 · verification strip
 *    394..432 · paid-by 454 · footer divider 478 · footer 508 ·
 *    helpline 530). With a next-due date threaded (2026-12-05): due
 *    row 454 · paid-by 478 · divider 502 · footer 532 · helpline 554
 *    (canvas 500x580); without one every row keeps the y-map above.
 *    The tax y is 340, not 342 — the same 1px-clear
 *    reasoning as D1(a) (box bottom 319, descenders to ~344, grid
 *    ascenders from ~345).
 *  - PACKAGE BOX (user decision 2026-12-05 — Urdu "Package Lag Gaya"
 *    on the image): when the amount is an exact package price, the
 *    Urdu package confirmation (the same packageSuccessMessage the
 *    success screen shows) renders in a lavender RTL box at
 *    478+dueShift, and the divider / footer / helpline shift down by
 *    its height (packageShift = 20 + 29 × wrapped lines); the canvas
 *    grows by the same amount. Under the stub measure the 3000
 *    message wraps to 2 lines (boxH 78) and the other six prices to
 *    3 lines (boxH 107) — the real-browser line counts come from the
 *    D9 rendered check, not the stub (prep T10). No package match →
 *    packageShift 0, layout byte-identical to the map above.
 *  - TERMS BOX (user decision 2026-12-05 — receipt-instructions
 *    move): BOTH Urdu blocks left the success modal — the terms +
 *    support lines (receiptTermsNoteText) render in a second lavender
 *    RTL box 10px below the package box (or 10px below paid-by when
 *    there is no package box), and the divider / footer / helpline
 *    shift down by 10 + termsShift more; the canvas grows by the same
 *    amount. The terms box is ALWAYS drawn (standing terms; partial
 *    payers need the 5th-date warning most) — it is NOT package-gated,
 *    so no receipt is ever byte-identical to the map above any more.
 *    Under the stub measure the terms wrap to 5 lines (termsShift
 *    165): the phrase to 3 lines, the support line to 2 (the digit
 *    run "+92 341" / "5277081" splits across the wrap under the stub
 *    measure — the real-browser wrap comes from the D9 rendered
 *    check, and the digit run's order is eyeballed there, not
 *    unit-asserted).
 *  - D6(a) is SUPERSEDED: the account line is clamped (with the
 *    package badge) and Txn ID lives in the verification strip, so
 *    the G5 width sweep covers EVERY fill with no exclusions.
 *  - D7(a) is CLOSED: the package badge (item 3) is drawn next to the
 *    account line when the call site threads a package label.
 *  - D4(a), D5(a) and D9(a) STILL APPLY: VER is still derived inside
 *    the function, clamps still truncate with an ellipsis, and the
 *    rendered-PNG visual check is still required before merge.
 *  - The old status line ('✓ Bill settled in full…', y420) is DELETED
 *    — the status pill inside the amount box replaces it (no
 *    duplication). The old Txn ID line (y442) is DELETED — Txn ID
 *    lives in the verification strip.
 *
 * Harness: the 565/566 imageFills shape (fake document + recording
 * canvas capturing every fillText(text, x, y) + the font in force),
 * PLUS a stub measureText with the repro's deterministic per-char
 * model (monospace 0.60, bold 0.58, regular/italic 0.52, non-Latin
 * 0.62 of the font size) — the real-browser widths are proven by the
 * D9 rendered check, not by the stub (prep T10). The fake ALSO
 * records every fillStyle in force at each fillText (as `fill`), every
 * roundRect call (as `roundRects`) and every setLineDash call (as
 * `dashes`), so the new pill/strip chrome is asserted, not assumed.
 *
 * Fixtures (synthetic data only; pattern-fake 03012345678 phone):
 *  - ordinary: short receipt, untaxed, no VER carried — gains ONLY the
 *    VER row (D2(a)).
 *  - taxed: salesTaxCents 58500 (PKR 585) — shows the tax row.
 *  - withVer: verificationCode 'AZQV-RX' carried — prints it verbatim.
 *  - qcShaped: exactly what executeQuickCollection hands the image
 *    path (salesTaxCents yes, verificationCode NO, customerId the
 *    internal id, paymentId + month present) — prints the derived VER,
 *    equal to the profile reprint's code for the same stored payment.
 *  - split: the caller's split imageReceipt shape (spread activeReceipt
 *    + split total + joined methods + first leg's TID + splitTender
 *    combined object) — shows the COMBINED tax, no VER row.
 *  - long name / long method / long paid-by: the overflow trio.
 *  - partial: payableRemaining 500 — the PARTIAL pills (amber).
 *  - withPackage: qcShaped + packageLabel '15Mbps Unlimited' — the
 *    package badge next to the account line.
 *  - advance: amount 47988 (a 12-month advance on the top tier) —
 *    the widest amount the flow can produce; the status pill steps
 *    down to 11px beside it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateReceiptImageBlob } from '../nav-quick-collect.js';
import { receiptSupportNumberSpaced, receiptTermsNoteText, RECEIPT_TERMS_PHRASE, RECEIPT_SUPPORT_LINE } from '../receipt-terms.js';
import { buildPaymentReceipt } from '../receipt.js';
import { receiptCodeForReceipt, verifyReceiptCode } from '../receipt-verifier.js';
import { SALES_TAX_RECEIPT_LABEL } from '../package-sales-tax.js';
import { packageSuccessMessage, PACKAGE_SUCCESS_MESSAGES } from '../package-success-message.js';

// --- Fake document + recording canvas (565/566 harness + stub measureText) ---

function estimateWidth(text, font) {
  const size = Number((/(\d+)px/.exec(font || '') || [])[1] || 13);
  const mono = /monospace/.test(font || '');
  const bold = /bold/.test(font || '');
  let w = 0;
  for (const ch of String(text)) {
    const f = ch.codePointAt(0) > 127 ? 0.62 : mono ? 0.6 : bold ? 0.58 : 0.52;
    w += size * f;
  }
  return w;
}

async function imageFills(receipt) {
  const fills = [];
  const roundRects = [];
  const dashes = [];
  // Royal Purple redesign (2026-12-05): the harness also records
  // fillRect fills (background / top bar / header gradient), the
  // gradient's stops, and each roundRect's fill + border — the
  // fillText-only recording could not see any of those surfaces.
  const rectFills = [];
  const gradients = [];
  const ctx = {
    fillStyle: '', strokeStyle: '', font: '',
    fillText: (text, x, y) => fills.push({ text: String(text), x, y, font: ctx.font, fill: ctx.fillStyle }),
    fillRect: (x, y, w, h) => rectFills.push({ x, y, w, h, fill: ctx.fillStyle }),
    strokeRect: () => {}, beginPath: () => {},
    moveTo: () => {}, lineTo: () => {}, stroke: () => {}, fill: () => {},
    roundRect: (x, y, w, h, r) => roundRects.push({ x, y, w, h, r, fill: ctx.fillStyle, stroke: ctx.strokeStyle }),
    setLineDash: (d) => dashes.push([...d]),
    measureText: (t) => ({ width: estimateWidth(t, ctx.font) }),
    // First canvas gradient in the codebase (the purple header) —
    // the stub records its stops so the 135deg diagonal is pinned.
    createLinearGradient: (x0, y0, x1, y1) => {
      const g = { x0, y0, x1, y1, stops: [], addColorStop: (offset, color) => g.stops.push([offset, color]) };
      gradients.push(g);
      return g;
    },
  };
  const canvas = {
    width: 0, height: 0, getContext: () => ctx,
    toBlob: (cb) => cb({ type: 'image/png' }),
  };
  const origDocument = globalThis.document;
  globalThis.document = { createElement: () => canvas };
  try {
    const blob = await generateReceiptImageBlob(receipt);
    return { blob, fills, roundRects, dashes, rectFills, gradients, width: canvas.width, height: canvas.height };
  } finally {
    globalThis.document = origDocument;
  }
}

const endX = (f) => f.x + estimateWidth(f.text, f.font);
const fillAt = (fills, x, y) => fills.find((f) => f.x === x && f.y === y);
const fillWith = (fills, re) => fills.find((f) => re.test(f.text));

// --- Fixtures (synthetic data only) ---

const ordinary = {
  id: 'receipt-576', receiptNumber: 'RCPT-576-202611-01',
  paymentId: 'pay-576-001',
  customerName: 'Synthetic Customer', customerNumber: 42,
  date: '2026-11-07', month: '2026-11', method: 'Cash',
  area: 'Charyaa', phone: '03012345678', amount: 3000,
  payableRemaining: 0, newTotalDues: 0, newBalanceDue: 0,
};
const taxed = { ...ordinary, salesTaxCents: 58500 };
const withVer = { ...ordinary, verificationCode: 'AZQV-RX' };
// QC-shaped: exactly what executeQuickCollection hands the image path —
// salesTaxCents yes, verificationCode NO, customerId the internal id.
const qcShaped = {
  ...taxed, customerId: 'synthetic-customer', transactionId: 'TXN-9876543210',
};
// Split: the caller's split imageReceipt shape — spread activeReceipt +
// split total + joined methods + first leg's TID + the combined object.
// The combined tax (117000, two taxed bills) differs from leg 2's own
// tax (58500) on purpose: the image must read the COMBINED sum.
const splitReceipt = {
  ...qcShaped,
  amount: 6000,
  method: 'Cash + JazzCash',
  transactionId: 'TXN-1111111111',
  splitTender: {
    totalReceived: 6000,
    salesTaxCents: 117000,
    legs: [
      { leg: 1, method: 'Cash', amount: 3000, transactionId: 'TXN-1111111111' },
      { leg: 2, method: 'JazzCash', amount: 3000, transactionId: 'TXN-2222222222' },
    ],
  },
};
const longName = { ...ordinary, customerName: 'Synthetic Customer With A Very Long Name That Keeps Going And Going' };
const longMethod = { ...ordinary, method: 'Cash + JazzCash + EasyPaisa' };
const longPaidBy = { ...ordinary, transactionId: 'TXN-9876543210', paidBy: 'Muhammad Ahmed Raza Khan Sherwani' };
const longPaidByAlone = { ...ordinary, paidBy: 'Muhammad Ahmed Raza Khan Sherwani' };
// Partial: a balance remains, so both pills render amber.
const partial = { ...ordinary, payableRemaining: 500, newTotalDues: 500, newBalanceDue: 500 };
// Package badge: the call site threads the label (image-only field).
const withPackage = { ...qcShaped, packageLabel: '15Mbps Unlimited' };
// Advance: the widest amount the flow can produce (12 x 3999).
const advance = { ...ordinary, amount: 47988 };
// Next due date: threaded at the Share Image call site (raw YYYY-MM-DD
// or null) — the image grows one 24px row and the lower block shifts.
const withDueDate = { ...qcShaped, paidBy: 'Synthetic Payer', nextDueDate: '2027-01-05' };

// The profile reprint for the same stored payment as qcShaped — the
// D4(a) acceptance is that the image VER EQUALS this code.
function reprintForQcShaped() {
  const payment = { id: qcShaped.paymentId, amount: qcShaped.amount, date: qcShaped.date };
  const bill = { id: 'bill-2026-11', month: qcShaped.month, dueAmount: 3000, status: 'pending', payments: [payment] };
  const customer = {
    id: 'c-576', customerNumber: qcShaped.customerNumber, name: 'Synthetic Customer',
    mohalla: 'Charyaa', packageSpeed: '3 Mbps / 100GB', packageHistory: [], bills: [bill],
  };
  return buildPaymentReceipt(customer, bill, payment);
}

/* ---------------- G1 — the tax row ---------------- */

test('plan576 G1: taxed image receipt shows the tax row with the exact bilingual label at y340', async () => {
  const { fills } = await imageFills(taxed);
  const label = fillAt(fills, 30, 340);
  assert.ok(label, `no tax label fill at (30,340): ${JSON.stringify(fills)}`);
  assert.equal(label.text, SALES_TAX_RECEIPT_LABEL, 'tax label is the bilingual SALES_TAX_RECEIPT_LABEL, pinned exactly (D3(a))');
  assert.equal(SALES_TAX_RECEIPT_LABEL, 'Sales tax / سیلز ٹیکس (19.5%)', 'label value pinned, never by substring');
  assert.equal(label.fill, '#5b5270', 'tax label is #5b5270 (purple-slate, Royal Purple redesign 2026-12-05)');
  assert.ok(label.font.startsWith('600 '), `tax label is 600 weight (whole-label bold, Q6): ${label.font}`);
  const value = fillAt(fills, 330, 340);
  assert.ok(value, `no tax value fill at (330,340): ${JSON.stringify(fills)}`);
  assert.equal(value.text, 'PKR 585', 'tax figure is PKR 585 (58500 cents / 100)');
});

test('plan576 G1: untaxed image receipt shows no tax row', async () => {
  const { fills } = await imageFills(ordinary);
  assert.equal(fillWith(fills, /[Ss]ales tax/), undefined, JSON.stringify(fills));
});

test('plan576 G1: zero-tax image receipt shows no tax row (Plan 552 gate)', async () => {
  const { fills } = await imageFills({ ...ordinary, salesTaxCents: 0 });
  assert.equal(fillWith(fills, /[Ss]ales tax/), undefined, JSON.stringify(fills));
});

test('plan576 G1: split image receipt shows the COMBINED tax, never one leg\'s figure', async () => {
  const { fills } = await imageFills(splitReceipt);
  const value = fillAt(fills, 330, 340);
  assert.ok(value, `no tax value fill at (330,340): ${JSON.stringify(fills)}`);
  // The combined distinct-bill sum is 117000 (PKR 1,170); leg 2's own
  // figure is 58500 (PKR 585) — reading the leg would understate it.
  assert.equal(value.text, 'PKR 1,170', 'split tax is the combined distinct-bill sum (Plan 557)');
});

/* ---------------- G2 — the VER strip ---------------- */

test('plan576 G2: receipt carrying verificationCode prints it verbatim in the strip at y417', async () => {
  const { fills } = await imageFills(withVer);
  const ver = fillWith(fills, /^VER: /);
  assert.ok(ver, `no VER fill: ${JSON.stringify(fills)}`);
  assert.equal(ver.text, 'VER: AZQV-RX', 'carried code prints verbatim');
  assert.equal(ver.y, 417, 'VER sits in the verification strip (y417)');
  assert.ok(endX(ver) <= 456, `VER ends x≈${Math.round(endX(ver))}, past the strip's right padding (456): ${JSON.stringify(ver)}`);
  assert.equal(ver.fill, '#4c1d95', 'VER is deep purple #4c1d95 on the lavender strip');
});

test('plan576 G2: QC-shaped receipt prints the derived VER, equal to the profile reprint\'s code', async () => {
  const { fills } = await imageFills(qcShaped);
  const ver = fillWith(fills, /^VER: /);
  assert.ok(ver, `no VER fill: ${JSON.stringify(fills)}`);
  const reprint = reprintForQcShaped();
  assert.equal(ver.text, `VER: ${reprint.verificationCode}`,
    `image VER must equal the profile reprint's code for the same payment (D4(a)) — printed ${ver.text}, reprint VER: ${reprint.verificationCode}`);
  const code = (ver.text.match(/[A-Z0-9]{4}-[A-Z0-9]{2}/) || [])[0];
  assert.ok(code, 'VER fill carries a code');
  assert.ok(verifyReceiptCode(code, {
    receiptId: reprint.receiptNumber, customerId: String(qcShaped.customerNumber),
    amountPaid: qcShaped.amount, date: qcShaped.date,
  }), 'printed code verifies against the reprint\'s own facts');
});

test('plan576 G2: the printed VER is NOT the code derived from the RCPT-… display number (575 D7 trap)', async () => {
  const { fills } = await imageFills(qcShaped);
  const ver = fillWith(fills, /^VER: /);
  assert.ok(ver, `no VER fill: ${JSON.stringify(fills)}`);
  // Deriving from the QC receipt's RCPT-… display number prints a code
  // that does NOT match the reprint (575's probe: RCPT derivation
  // Z1SJ-Y0 vs reprint XZ2R-TP). The image must derive from the
  // generated REC-… number instead.
  const rcptDerived = receiptCodeForReceipt({
    receiptNumber: qcShaped.receiptNumber, customerId: String(qcShaped.customerNumber),
    paidAmount: qcShaped.amount, paymentDate: qcShaped.date,
  });
  assert.notEqual(ver.text, `VER: ${rcptDerived}`,
    'image VER must differ from the RCPT-derived code — that code fails verification against the reprint');
});

test('plan576 G2: split image receipt carries NO combined VER row', async () => {
  const { fills } = await imageFills(splitReceipt);
  assert.equal(fillWith(fills, /VER:/), undefined,
    'VER is per-leg on a split (the Bluetooth slip carries the per-leg stamps, Plan 575 D6); the split amount is the combined total, so no single leg\'s code verifies the receipt as shown');
});

test('plan576 G2: the strip shows Txn ID left and VER right with a dashed divider between them', async () => {
  const { fills, roundRects, dashes } = await imageFills(qcShaped);
  const strip = roundRects.find((r) => r.y === 394 && r.h === 38);
  assert.ok(strip, `no verification strip roundRect (30,394,440,38,8): ${JSON.stringify(roundRects)}`);
  assert.deepEqual(strip, { x: 30, y: 394, w: 440, h: 38, r: 8, fill: '#faf5ff', stroke: '#f3e8ff' }, 'strip is full-width lavender #faf5ff with a #f3e8ff border and 8px corners');
  const txn = fillWith(fills, /^Txn ID: /);
  assert.ok(txn, `no Txn ID fill: ${JSON.stringify(fills)}`);
  assert.equal(txn.x, 44, 'Txn ID sits at the strip\'s left padding (44)');
  assert.equal(txn.y, 417, 'Txn ID sits on the strip baseline (y417)');
  const ver = fillWith(fills, /^VER: /);
  assert.ok(ver, `no VER fill: ${JSON.stringify(fills)}`);
  assert.ok(endX(ver) === 456, `VER is right-aligned to the strip's right padding (456), ends x≈${Math.round(endX(ver))}`);
  assert.ok(txn.x + estimateWidth(txn.text, txn.font) < 250, 'Txn ID ends before the divider (x250)');
  assert.ok(ver.x > 250, 'VER starts after the divider (x250)');
  // Two dashed dividers now: the strip's internal divider AND the
  // footer divider (tweak 3, 2026-12-05) — each dashed [4,4] and
  // reset afterwards.
  assert.deepEqual(dashes, [[4, 4], [], [4, 4], []], 'both dividers are dashed [4,4] and each dash is reset afterwards');
});

test('plan576 G2: split strip shows Txn ID alone — no VER, no divider', async () => {
  const { fills, roundRects, dashes } = await imageFills(splitReceipt);
  const strip = roundRects.find((r) => r.y === 394 && r.h === 38);
  assert.ok(strip, `no verification strip on a split: ${JSON.stringify(roundRects)}`);
  assert.ok(fillWith(fills, /^Txn ID: /), `no Txn ID fill on a split: ${JSON.stringify(fills)}`);
  assert.equal(fillWith(fills, /VER:/), undefined, 'no VER on a split');
  // Only the footer divider dashes here (tweak 3, 2026-12-05) — the
  // strip has no divider when only one side exists (Q7).
  assert.deepEqual(dashes, [[4, 4], []], 'footer divider dashes [4,4] and resets; no strip divider when only one side exists (Q7)');
});

/* ---------------- G3 — the overflow clamps ---------------- */

test('plan576 G3: long customer name is truncated with an ellipsis inside x=470', async () => {
  const { fills } = await imageFills(longName);
  const name = fillAt(fills, 30, 179);
  assert.ok(name, `no name fill at (30,179): ${JSON.stringify(fills)}`);
  assert.ok(endX(name) <= 470, `long name ends x≈${Math.round(endX(name))}, past the edge: ${JSON.stringify(name)}`);
  assert.ok(name.text.endsWith('…'), `truncation must end with an ellipsis, not a silent cut: ${JSON.stringify(name.text)}`);
  assert.ok(name.text.startsWith('Synthetic Customer With A Very Long'), 'truncation keeps the start of the name');
});

test('plan576 G3: long joined method is truncated with an ellipsis before the Month column', async () => {
  const { fills } = await imageFills(longMethod);
  const method = fillAt(fills, 30, 379);
  assert.ok(method, `no method fill at (30,379): ${JSON.stringify(fills)}`);
  assert.ok(endX(method) < 185, `long method ends x≈${Math.round(endX(method))}, into the Month column at 185: ${JSON.stringify(method)}`);
  assert.ok(method.text.endsWith('…'), `truncation must end with an ellipsis: ${JSON.stringify(method.text)}`);
});

test('plan576 G3: long paid-by is truncated with an ellipsis inside x=470, with and without a TID', async () => {
  const withTid = await imageFills(longPaidBy);
  const paidBy = fillWith(withTid.fills, /Paid by:/);
  assert.ok(paidBy, `no Paid by fill: ${JSON.stringify(withTid.fills)}`);
  // The old with-TID seat at x=320 is GONE — Txn ID lives in the strip
  // now, so the alone seat at x=30 is the only seat (user decision
  // 2026-12-02, Q2).
  assert.equal(paidBy.x, 30, 'paid-by sits at x=30 with a TID too (the x=320 seat is gone)');
  assert.equal(paidBy.y, 454, 'paid-by sits on its own line below the strip (y454)');
  // The 43-char name fits untruncated in the 440px seat (~291px) — no
  // ellipsis is the CORRECT behaviour there; the clamp is proven by
  // the very long name below.
  assert.equal(paidBy.text, 'Paid by: Muhammad Ahmed Raza Khan Sherwani', 'a name that fits is NOT truncated');
  assert.ok(endX(paidBy) <= 470, `paid-by ends x≈${Math.round(endX(paidBy))}: ${JSON.stringify(paidBy)}`);
  const veryLongWithTid = await imageFills({ ...ordinary, transactionId: 'TXN-9876543210', paidBy: 'Muhammad Ahmed Raza Khan Sherwani Abbasi Chaudhry Raja Faisal Mehmood Khan' });
  const paidByVeryLongTid = fillWith(veryLongWithTid.fills, /Paid by:/);
  assert.ok(paidByVeryLongTid, `no Paid by fill for the very long name with a TID: ${JSON.stringify(veryLongWithTid.fills)}`);
  assert.equal(paidByVeryLongTid.x, 30, 'very long paid-by with a TID sits at x=30');
  assert.ok(endX(paidByVeryLongTid) <= 470, `very long paid-by with a TID ends x≈${Math.round(endX(paidByVeryLongTid))}: ${JSON.stringify(paidByVeryLongTid)}`);
  assert.ok(paidByVeryLongTid.text.endsWith('…'), `very long paid-by with a TID must truncate with an ellipsis: ${JSON.stringify(paidByVeryLongTid.text)}`);
  // The same name WITHOUT a TID sits at x=30 with a 440px budget, so it
  // fits untruncated (284px) — no ellipsis is the CORRECT behaviour
  // there; the alone-branch clamp is proven by the very long name below.
  const alone = await imageFills(longPaidByAlone);
  const paidByAlone = fillWith(alone.fills, /Paid by:/);
  assert.ok(paidByAlone, `no Paid by fill without a TID: ${JSON.stringify(alone.fills)}`);
  assert.equal(paidByAlone.x, 30, 'paid-by alone sits at x=30');
  assert.equal(paidByAlone.text, 'Paid by: Muhammad Ahmed Raza Khan Sherwani', 'a name that fits is NOT truncated');
  assert.ok(endX(paidByAlone) <= 470, `paid-by alone ends x≈${Math.round(endX(paidByAlone))}: ${JSON.stringify(paidByAlone)}`);
  const veryLongAlone = await imageFills({ ...ordinary, paidBy: 'Muhammad Ahmed Raza Khan Sherwani Abbasi Chaudhry Raja Faisal Mehmood Khan' });
  const paidByVeryLong = fillWith(veryLongAlone.fills, /Paid by:/);
  assert.ok(paidByVeryLong, `no Paid by fill for the very long name: ${JSON.stringify(veryLongAlone.fills)}`);
  assert.equal(paidByVeryLong.x, 30, 'very long paid-by alone sits at x=30');
  assert.ok(endX(paidByVeryLong) <= 470, `very long paid-by alone ends x≈${Math.round(endX(paidByVeryLong))}: ${JSON.stringify(paidByVeryLong)}`);
  assert.ok(paidByVeryLong.text.endsWith('…'), `very long paid-by alone must truncate with an ellipsis: ${JSON.stringify(paidByVeryLong.text)}`);
});

/* ---------------- G4 — the ordinary receipt (redesign) ---------------- */

test('plan576 G4: ordinary short receipt is a 500x809 card with every row at its new coordinates', async () => {
  const { fills, width, height } = await imageFills(ordinary);
  assert.equal(width, 500, 'canvas is 500 wide (user decision 2026-12-02, Q4)');
  // Package box (2026-12-05): ordinary is a 3000 package price, so
  // the Urdu box renders — 2 lines under the stub measure (boxH 78).
  // Terms box (2026-12-05, receipt-instructions move): ALWAYS drawn
  // — 5 lines under the stub measure (termsShift 165) + the 10px gap
  // — so the canvas is 556 + 78 + 10 + 165 = 809, and the footer
  // block shifts down by 78 + 10 + 165 = 253. The 556 height now
  // belongs to no receipt at all (see G9/G10).
  assert.equal(height, 809, 'canvas is 809 tall (556 + 78 package box + 10 gap + 165 terms box)');
  // Tweak 2 (2026-12-05): the 3rd column is right-aligned to the 470
  // edge (measure-based), flush with the Date line — it no longer
  // starts at x=330.
  const balance = fillWith(fills, /^PKR 0$/);
  assert.ok(balance, `no balance fill: ${JSON.stringify(fills)}`);
  assert.equal(balance.y, 379, 'balance stays on the grid values row (y379)');
  assert.ok(endX(balance) === 470, `balance is right-aligned to the 470 edge, ends x≈${Math.round(endX(balance))}`);
  const balanceLabel = fillWith(fills, /^Remaining Balance$/);
  assert.ok(balanceLabel, `no Remaining Balance label fill: ${JSON.stringify(fills)}`);
  assert.equal(balanceLabel.y, 354, 'balance label stays on the grid labels row (y354)');
  assert.ok(endX(balanceLabel) === 470, `balance label is right-aligned to the 470 edge, ends x≈${Math.round(endX(balanceLabel))}`);
  assert.equal(fillAt(fills, 185, 379)?.text, 'Nov 2026', 'month prints short at (185,379)');
  assert.equal(fillAt(fills, 30, 179)?.text, 'Synthetic Customer', 'name stays at (30,179)');
  assert.equal(fillAt(fills, 30, 379)?.text, 'Cash', 'method stays at (30,379)');
  assert.equal(fillWith(fills, /[Ss]ales tax/), undefined, 'no tax fill when untaxed');
  const status = fillWith(fills, /Bill Settled/);
  assert.ok(status, `no status pill fill: ${JSON.stringify(fills)}`);
  assert.equal(status.y, 299, 'status pill sits opposite the amount value (y299)');
  assert.equal(status.text, '✓ Bill Settled / مکمل ادا شدہ', 'status pill text is the user\'s exact wording (capital S)');
  assert.equal(status.fill, '#059669', 'settled pill text is the amount green');
  const header = fillWith(fills, /✓ PAID/);
  assert.ok(header, `no header PAID pill fill: ${JSON.stringify(fills)}`);
  assert.equal(header.y, 53, 'header pill sits in the header (y53)');
  assert.equal(header.fill, '#ffffff', 'header pill text is white');
  assert.ok(endX(header) <= 470, `header pill ends x≈${Math.round(endX(header))}, past the edge`);
  const helpline = fillWith(fills, /Support \/ Helpline:/);
  assert.ok(helpline, `no helpline fill: ${JSON.stringify(fills)}`);
  assert.equal(helpline.y, 783, 'helpline sits on the footer\'s second line (y530 + 78 package box + 10 gap + 165 terms box)');
  assert.equal(helpline.text, `Support / Helpline: ${receiptSupportNumberSpaced()} · Shukriya!`, 'helpline is the published support number (from receipt-terms.js, never re-typed)');
  assert.equal(helpline.fill, '#5b5270', 'footer text is #5b5270 (purple-slate) for contrast after WhatsApp compression');
  assert.equal(fillWith(fills, /Bill settled in full/), undefined, 'the old status line is gone — the pill replaces it, no duplication');
});

test('plan576 G4: ordinary short receipt has exactly 27 fills', async () => {
  const { fills } = await imageFills(ordinary);
  // Title, subtitle, receipt no., date, name, account, amount label,
  // amount value, status pill, header pill, grid labels (3), grid
  // values (3), VER, footer line 1, helpline line — no tax, no Txn
  // (no TID), no paid-by, no package badge — PLUS the 2 Urdu package
  // lines (ordinary is a 3000 package price, 2 lines under the stub
  // measure) PLUS the terms box's 6 fills for its 5 lines (the
  // support line's digit run is a separate LTR fill, R6). 19 + 2 + 6
  // = 27.
  assert.equal(fills.length, 27, `ordinary receipt fill count: ${JSON.stringify(fills)}`);
  const ver = fillWith(fills, /^VER: /);
  assert.ok(ver, `the VER fill is present: ${JSON.stringify(fills)}`);
  assert.match(ver.text, /^VER: [A-Z0-9]{4}-[A-Z0-9]{2}$/, 'VER stamp format');
});

test('plan576 G4: the header shows the sequence as #NNNN in bold monospace, stored number otherwise', async () => {
  const { fills } = await imageFills({ ...ordinary, receiptSequence: 7 });
  const header = fillAt(fills, 30, 129);
  assert.ok(header, `no receipt header fill: ${JSON.stringify(fills)}`);
  assert.equal(header.text, 'Receipt: #0007', 'header shows the formatted display number');
  assert.equal(header.font, 'bold 13px monospace', 'header is bold monospace (user spec)');
  const legacy = await imageFills(ordinary);
  assert.equal(fillAt(legacy.fills, 30, 129)?.text, 'Receipt: RCPT-576-202611-01', 'a receipt without a sequence keeps its stored number');
});

/* ---------------- G5 — row placement + width ---------------- */

test('plan576 G5: the rows sit in the decided slots of the new y-map', async () => {
  // qcShaped (not taxed): the strip assertions need a TID, and taxed
  // carries none.
  const { fills } = await imageFills(qcShaped);
  assert.ok(fillAt(fills, 30, 340), `tax label at y340: ${JSON.stringify(fills)}`);
  assert.ok(fillAt(fills, 330, 340), `tax value at y340: ${JSON.stringify(fills)}`);
  assert.ok(fillWith(fills, /^VER: /), `VER stamp in the strip: ${JSON.stringify(fills)}`);
  // The new y-map: grid labels y354, values y379, strip text y417,
  // paid-by y454, footer y508, helpline y530.
  assert.ok(fillAt(fills, 30, 354), 'grid labels still at y354');
  assert.ok(fillAt(fills, 30, 379), 'grid values still at y379');
  assert.ok(fillWith(fills, /^Txn ID: /), 'Txn ID in the strip');
  // qcShaped is a 3000 package price, so the Urdu box renders (2
  // lines, boxH 78) and the terms box renders below it (5 lines,
  // termsShift 165, 10px gap) — the footer block shifts down by
  // 78 + 10 + 165 = 253.
  assert.ok(fillAt(fills, 30, 761), 'footer still at y508 + 78 package box + 10 gap + 165 terms box');
  assert.ok(fillAt(fills, 30, 783), 'helpline at y530 + 78 package box + 10 gap + 165 terms box');
});

test('plan576 G5: every fill on every fixture ends inside x=470 — no exclusions', async () => {
  const fixtures = [ordinary, taxed, withVer, qcShaped, splitReceipt, longName, longMethod, longPaidBy, longPaidByAlone, partial, withPackage, advance, withDueDate];
  for (const receipt of fixtures) {
    const { fills } = await imageFills(receipt);
    for (const f of fills) {
      // D6(a) is SUPERSEDED: the account line is clamped (with the
      // package badge) and Txn ID lives in the strip, so every fill
      // — account line and badge included — must end inside the edge.
      assert.ok(endX(f) <= 470,
        `fill past the edge on ${receipt.customerName || receipt.method}: [${f.x},${f.y}] ${JSON.stringify(f.text)} ends x≈${Math.round(endX(f))}`);
    }
  }
});

/* ---------------- G6 — the redesign (user decision 2026-12-02) ---------------- */

test('plan576 G6: the amount box is soft green with 10px corners and the status pill inside it', async () => {
  const { fills, roundRects } = await imageFills(ordinary);
  const box = roundRects.find((r) => r.y === 229 && r.h === 90);
  assert.ok(box, `no amount box roundRect (30,229,440,90,10): ${JSON.stringify(roundRects)}`);
  assert.deepEqual(box, { x: 30, y: 229, w: 440, h: 90, r: 10, fill: '#f0fdf4', stroke: '#bbf7d0' }, 'amount box is 440 wide with 10px corners, mint fill #f0fdf4 / border #bbf7d0');
  const label = fillAt(fills, 50, 259);
  assert.ok(label, `no amount label fill at (50,259): ${JSON.stringify(fills)}`);
  assert.equal(label.text, 'AMOUNT RECEIVED / وصول شدہ رقم', 'amount label text unchanged');
  assert.equal(label.fill, '#5b5270', 'amount label is #5b5270 (purple-slate) for contrast');
  assert.ok(label.font.startsWith('600 '), `amount label is 600 weight (whole-label bold, Q6): ${label.font}`);
  const pill = roundRects.find((r) => r.y === 280 && r.h === 28);
  assert.ok(pill, `no status pill roundRect (y280, h28): ${JSON.stringify(roundRects)}`);
  assert.equal(pill.r, 14, 'status pill is a full pill (radius 14)');
  assert.equal(pill.x + pill.w, 450, 'status pill is right-aligned to the box\'s right padding (450)');
  const status = fillWith(fills, /Bill Settled/);
  assert.ok(status, `no status pill text: ${JSON.stringify(fills)}`);
  assert.equal(status.x, pill.x + 10, 'status pill text sits 10px inside the pill');
  assert.ok(endX(status) === 440, `status pill text ends at 440 (10px inside the pill edge): ends x≈${Math.round(endX(status))}`);
  // PKR 3,000 beside the pill: 13px leaves a 13px gap from the
  // amount, so the pill stays at 13px (it steps down only when the
  // gap would fall under 12px — see the advance test below).
  assert.equal(status.font, '13px system-ui, -apple-system, sans-serif', 'pill is 13px beside PKR 3,000 (13px leaves a 13px gap from the amount)');
});

test('plan576 G6: the header pill is emerald on settled, amber on partial', async () => {
  const settledRun = await imageFills(ordinary);
  const headerSettled = fillWith(settledRun.fills, /✓ PAID/);
  assert.ok(headerSettled, `no ✓ PAID pill on a settled receipt: ${JSON.stringify(settledRun.fills)}`);
  assert.equal(headerSettled.fill, '#ffffff', 'header pill text is white');
  const pillSettled = settledRun.roundRects.find((r) => r.h === 26 && r.r === 13);
  assert.ok(pillSettled, `no header pill roundRect (h26, r13): ${JSON.stringify(settledRun.roundRects)}`);
  assert.equal(pillSettled.x + pillSettled.w, 470, 'header pill is right-aligned to the edge (470)');
  assert.equal(pillSettled.y, 36, 'header pill is vertically centred on the 90px header (y36..62)');

  const partialRun = await imageFills(partial);
  const headerPartial = fillWith(partialRun.fills, /PARTIAL/);
  assert.ok(headerPartial, `no PARTIAL pill on a partial receipt: ${JSON.stringify(partialRun.fills)}`);
  assert.equal(headerPartial.text, '⏳ PARTIAL', 'partial header pill text');
  const statusPartial = fillWith(partialRun.fills, /Partial payment/);
  assert.ok(statusPartial, `no partial status pill: ${JSON.stringify(partialRun.fills)}`);
  assert.equal(statusPartial.text, '⏳ Partial payment / جزوی ادائیگی', 'partial status pill text');
  assert.equal(statusPartial.fill, '#ffffff', 'partial pill text is white on the amber fill');
  assert.equal(fillWith(partialRun.fills, /Bill Settled/), undefined, 'no settled pill on a partial receipt');
  assert.equal(fillWith(partialRun.fills, /✓ PAID/), undefined, 'no PAID pill on a partial receipt');
});

test('plan576 G6: the status pill steps down to 11px beside a 12-month advance (PKR 47,988)', async () => {
  const { fills } = await imageFills(advance);
  const amount = fillAt(fills, 50, 299);
  assert.ok(amount, `no amount fill at (50,299): ${JSON.stringify(fills)}`);
  assert.equal(amount.text, 'PKR 47,988', 'advance amount');
  const status = fillWith(fills, /Bill Settled/);
  assert.ok(status, `no status pill text: ${JSON.stringify(fills)}`);
  assert.equal(status.font, '11px system-ui, -apple-system, sans-serif', 'pill steps down to 11px beside PKR 47,988 (13px and 12px both leave <12px gap)');
  assert.ok(endX(status) === 440, `pill text still ends at 440: ends x≈${Math.round(endX(status))}`);
  assert.ok(50 + estimateWidth(amount.text, amount.font) + 12 <= status.x, 'a 12px gap remains between the amount and the pill');
});

test('plan576 G6: the package badge sits next to the account line only when a package is threaded', async () => {
  const { fills, roundRects } = await imageFills(withPackage);
  const badge = fillWith(fills, /15Mbps Unlimited/);
  assert.ok(badge, `no package badge fill: ${JSON.stringify(fills)}`);
  assert.equal(badge.y, 205, 'badge text sits on the account line (y205)');
  assert.equal(badge.fill, '#6d28d9', 'badge text mirrors the directory card\'s package pill (#6d28d9)');
  assert.ok(endX(badge) <= 470, `badge ends x≈${Math.round(endX(badge))}, past the edge`);
  const badgeRect = roundRects.find((r) => r.h === 22 && r.r === 11);
  assert.ok(badgeRect, `no package badge roundRect (h22, r11): ${JSON.stringify(roundRects)}`);
  assert.equal(badgeRect.fill, '#f5f3ff', 'badge fill stays #f5f3ff');
  assert.equal(badgeRect.stroke, '#ddd6fe', "badge border is #ddd6fe (Royal Purple redesign — no longer the card's #cbd5e1)");
  const account = fillAt(fills, 30, 206);
  assert.ok(account, `no account fill at (30,206): ${JSON.stringify(fills)}`);
  assert.equal(badgeRect.x, 30 + estimateWidth(account.text, account.font) + 10,
    'badge sits 10px after the account text (the account line fits unclamped here, so the badge does NOT reach the edge)');
  assert.ok(badgeRect.x + badgeRect.w <= 470, `badge ends x≈${Math.round(badgeRect.x + badgeRect.w)}, past the edge`);
  assert.equal(badge.x, badgeRect.x + 8, 'badge text sits 8px inside the badge');

  const plain = await imageFills(ordinary);
  assert.equal(fillWith(plain.fills, /Mbps/), undefined, 'no badge when no package is threaded (no badge, no gap)');
});

test('plan576 G6: a long account line is clamped so text + badge still end inside x=470', async () => {
  const longAccount = { ...withPackage, phone: '0301234567801234567890' };
  const { fills, roundRects } = await imageFills(longAccount);
  const account = fillAt(fills, 30, 206);
  assert.ok(account, `no account fill at (30,206): ${JSON.stringify(fills)}`);
  assert.ok(account.text.endsWith('…'), `long account line must truncate with an ellipsis: ${JSON.stringify(account.text)}`);
  const badgeRect = roundRects.find((r) => r.h === 22 && r.r === 11);
  assert.ok(badgeRect, `no package badge roundRect (h22, r11): ${JSON.stringify(roundRects)}`);
  assert.ok(badgeRect.x + badgeRect.w <= 470, `badge ends x≈${Math.round(badgeRect.x + badgeRect.w)}, past the edge`);
  assert.ok(badgeRect.x + badgeRect.w > 455, `badge sits at the edge when the account line is clamped (ends x≈${Math.round(badgeRect.x + badgeRect.w)})`);
});

test('plan576 G6: the top accent bar stays emerald and the title stays white on the purple header', async () => {
  const { fills } = await imageFills(ordinary);
  const title = fillAt(fills, 30, 44);
  assert.ok(title, `no title fill at (30,44): ${JSON.stringify(fills)}`);
  assert.equal(title.text, 'SHAHDARA FIBER NETWORK', 'brand title unchanged');
  assert.equal(title.fill, '#ffffff', 'title stays white on the purple header');
  const subtitle = fillAt(fills, 30, 72);
  assert.ok(subtitle, `no subtitle fill at (30,72): ${JSON.stringify(fills)}`);
  // Q3 TRAP (purple header): the subtitle is #cbd5e1 — #94a3b8 drops
  // to 4.27:1 on the gradient's light end (#4c1d95); #cbd5e1 holds
  // 7.38:1 there. #475569 on the header would be unreadable.
  assert.equal(subtitle.fill, '#cbd5e1', 'subtitle is #cbd5e1 on the purple header (never #475569, never the 4.27:1 #94a3b8)');
});

/* ---------------- G7 — the 2026-12-05 micro-tweaks ---------------- */

test('plan576 G7: account line prints the customer phone spaced (+92 301 2345678)', async () => {
  const { fills } = await imageFills(ordinary);
  const account = fillAt(fills, 30, 206);
  assert.ok(account, `no account fill at (30,206): ${JSON.stringify(fills)}`);
  assert.equal(account.text, 'Account #42 · Charyaa · +92 301 2345678', 'phone prints in the spaced +92 form (tweak 1, draw-time format)');
  assert.equal(fillWith(fills, /03012345678/), undefined, 'the raw unspaced phone never prints');
});

test('plan576 G7: a non-zero balance (PKR 500) is right-aligned to 470 too, and stays red', async () => {
  const { fills } = await imageFills(partial);
  const balance = fillWith(fills, /^PKR 500$/);
  assert.ok(balance, `no PKR 500 balance fill: ${JSON.stringify(fills)}`);
  assert.equal(balance.y, 379, 'balance stays on y379');
  assert.ok(endX(balance) === 470, `partial balance ends at 470, ends x≈${Math.round(endX(balance))}`);
  assert.equal(balance.fill, '#dc2626', 'non-zero balance stays red');
});

test('plan576 G7: footer divider is dashed [4,4] and reset even without a strip divider', async () => {
  const { dashes } = await imageFills(ordinary);
  assert.deepEqual(dashes, [[4, 4], []], 'footer divider dashes [4,4] and resets; the strip has no divider without a Txn ID');
});

test('plan576 G7: receipt with a next-due date grows to 500x833 with the due row at y454 in bold purple', async () => {
  const { fills, width, height } = await imageFills(withDueDate);
  assert.equal(width, 500, 'canvas stays 500 wide');
  // Package box (2026-12-05): withDueDate is a 3000 package price,
  // so the Urdu box renders (2 lines, boxH 78) — and the terms box
  // renders below it (5 lines, termsShift 165, 10px gap) — 580 + 78
  // + 10 + 165 = 833. The due row and paid-by sit ABOVE the boxes,
  // so their y-coords do not move.
  assert.equal(height, 833, 'canvas grows to 833 with a due date (+24) and the package box (+78) and the terms box (+10 +165)');
  const label = fillAt(fills, 30, 454);
  assert.ok(label, `no due-date label fill at (30,454): ${JSON.stringify(fills)}`);
  assert.equal(label.text, 'Next due date:', 'due label text');
  assert.equal(label.fill, '#5b5270', 'due label is the purple-slate');
  assert.equal(label.font, '13px system-ui, -apple-system, sans-serif', 'due label is 13px like the grid labels');
  const date = fillWith(fills, /^05\/01\/2027$/);
  assert.ok(date, `no due date fill: ${JSON.stringify(fills)}`);
  assert.equal(date.y, 454, 'due date sits on the due row (y454)');
  assert.equal(date.fill, '#6d28d9', "due date is vibrant purple (#6d28d9, Royal Purple redesign — the #1658 blue moved here)");
  assert.ok(date.font.startsWith('bold 15px'), `due date is bold 15px: ${date.font}`);
  assert.equal(date.x, 30 + estimateWidth('Next due date:', '13px system-ui, -apple-system, sans-serif') + 8, 'due date sits 8px after the label');
  const paidBy = fillWith(fills, /Paid by:/);
  assert.ok(paidBy, `no Paid by fill: ${JSON.stringify(fills)}`);
  assert.equal(paidBy.y, 478, 'paid-by shifts to y478 under the due row');
  const footer = fillAt(fills, 30, 785);
  assert.ok(footer, `no footer fill at (30,785): ${JSON.stringify(fills)}`);
  const helpline = fillWith(fills, /Support \/ Helpline:/);
  assert.ok(helpline, `no helpline fill: ${JSON.stringify(fills)}`);
  assert.equal(helpline.y, 807, 'helpline shifts to y554 + 78 package box + 10 gap + 165 terms box');
});

test('plan576 G7: receipt without a next-due date stays 500x809 with no due row', async () => {
  const { height, fills } = await imageFills(ordinary);
  // Package box (2026-12-05): ordinary is a 3000 package price, so
  // the Urdu box renders (2 lines, boxH 78) — and the terms box
  // renders below it (5 lines, termsShift 165, 10px gap) — 556 + 78
  // + 10 + 165 = 809. The due-date rule is unchanged: a bad/null
  // date draws no due row.
  assert.equal(height, 809, 'canvas stays 809 without a due date (556 + 78 package box + 10 gap + 165 terms box)');
  assert.equal(fillWith(fills, /Next due date/), undefined, 'no due row without a date');
  const garbage = await imageFills({ ...ordinary, nextDueDate: 'not-a-date' });
  assert.equal(garbage.height, 809, 'a garbage due date draws no row and keeps 809');
  assert.equal(fillWith(garbage.fills, /Next due date/), undefined, 'no due row for a garbage date');
  const empty = await imageFills({ ...ordinary, nextDueDate: null });
  assert.equal(empty.height, 809, 'an explicit null due date keeps 809');
  assert.equal(fillWith(empty.fills, /Next due date/), undefined, 'no due row for a null date');
});

/* ---------------- G8 — the Royal Purple + Emerald Green redesign (2026-12-05) ---------------- */

test('plan576 G8: header is a 135deg purple gradient with an emerald top bar, and the background covers the full canvas', async () => {
  const { rectFills, gradients, height } = await imageFills(ordinary);
  // The header gradient is the FIRST canvas gradient in the codebase —
  // the harness records its stops so the 135deg diagonal is pinned.
  assert.equal(gradients.length, 1, 'one header gradient');
  const g = gradients[0];
  assert.deepEqual([g.x0, g.y0, g.x1, g.y1], [0, 4, 500, 94], 'gradient runs the header diagonal (0,4)->(500,94), the 135deg equivalent');
  assert.deepEqual(g.stops, [[0, '#2e1065'], [1, '#4c1d95']], 'gradient stops are midnight purple #2e1065 -> #4c1d95');
  const headerRect = rectFills.find((r) => r.y === 4 && r.h === 90);
  assert.ok(headerRect, `no header fillRect: ${JSON.stringify(rectFills)}`);
  assert.ok(headerRect.fill === g, 'the header fillRect uses the gradient (not a solid)');
  const bar = rectFills.find((r) => r.y === 0 && r.h === 4);
  assert.ok(bar, `no top accent bar fillRect: ${JSON.stringify(rectFills)}`);
  assert.equal(bar.fill, '#10b981', 'top accent bar stays emerald #10b981 (Purple + Emerald pairing)');
  const bg = rectFills.find((r) => r.y === 0 && r.h === height);
  assert.ok(bg, `no background fillRect: ${JSON.stringify(rectFills)}`);
  assert.equal(bg.fill, '#ffffff', 'background stays white');
  // D7(a) fix-while-here: the background fill used to hardcode 556 —
  // on a 580 canvas the bottom 24px stayed transparent. It now fills
  // canvas.height.
  const due = await imageFills(withDueDate);
  // Package box (2026-12-05): withDueDate is a 3000 package price,
  // so the Urdu box renders (2 lines, boxH 78) — and the terms box
  // renders below it (5 lines, termsShift 165, 10px gap) — 580 + 78
  // + 10 + 165 = 833.
  assert.equal(due.height, 833, 'due-date canvas is 833 (580 + 78 package box + 10 gap + 165 terms box)');
  const dueBg = due.rectFills.find((r) => r.y === 0 && r.h === 833);
  assert.ok(dueBg, `no background fillRect on the 833 canvas: ${JSON.stringify(due.rectFills)}`);
  assert.equal(dueBg.fill, '#ffffff', 'background stays white on the 833 canvas');
  assert.equal(dueBg.h, 833, 'background fill covers the full 833 canvas (not the old hardcoded 556)');
});

test('plan576 G8: recolored text fills are the Royal Purple values', async () => {
  const { fills } = await imageFills(qcShaped);
  assert.equal(fillAt(fills, 30, 129)?.fill, '#4c1d95', 'receipt no. + date are deep purple #4c1d95');
  assert.equal(fillAt(fills, 30, 179)?.fill, '#3b0764', 'customer name is the darkest purple #3b0764');
  assert.equal(fillAt(fills, 30, 206)?.fill, '#5b5270', 'account line is purple-slate #5b5270');
  assert.equal(fillAt(fills, 30, 340)?.fill, '#5b5270', 'tax label is purple-slate #5b5270');
  assert.equal(fillAt(fills, 330, 340)?.fill, '#4c1d95', 'tax figure is deep purple #4c1d95');
  assert.equal(fillAt(fills, 30, 354)?.fill, '#5b5270', 'grid labels are purple-slate #5b5270');
  assert.equal(fillAt(fills, 30, 379)?.fill, '#4c1d95', 'grid values are deep purple #4c1d95');
  const txn = fillWith(fills, /^Txn ID: /);
  assert.ok(txn, `no Txn ID fill: ${JSON.stringify(fills)}`);
  assert.equal(txn.fill, '#4c1d95', 'Txn ID is deep purple #4c1d95');
  assert.equal(fillAt(fills, 30, 508 + 78 + 10 + 165)?.fill, '#5b5270', 'footer line is purple-slate #5b5270 (y508 + 78 package box + 10 gap + 165 terms box)');
  const dueRun = await imageFills(withDueDate);
  const paidBy = fillWith(dueRun.fills, /Paid by:/);
  assert.ok(paidBy, `no Paid by fill: ${JSON.stringify(dueRun.fills)}`);
  assert.equal(paidBy.fill, '#5b5270', 'paid-by is purple-slate #5b5270');
});

/* ---------------- G9 — the Urdu package box (2026-12-05) ---------------- */

// Stub line counts per price (measured with the harness's stub
// measureText — logic checks only; the real-browser line counts come
// from the D9 rendered check, not the stub). The 3000 message is the
// short unlimited one (2 lines); the other six carry the data clause
// and wrap to 3 lines in the 416px text width.
const STUB_BOX_LINES = { 1000: 3, 1500: 3, 1600: 3, 2000: 3, 2500: 3, 3000: 2, 3999: 3 };
const boxHeightFor = (lines) => 20 + lines * 29;

// Terms box (receipt-instructions move, 2026-12-05): the terms wrap
// to 5 lines under the stub measure (phrase 3, support line 2) —
// termsShift 165, plus the 10px gap, so every canvas grows by 175
// beyond the package-only height. The Urdu fills now carry BOTH
// boxes, so box-1 assertions must scope by the box-1 y-range — the
// unscoped filter would count the terms lines too.
const STUB_TERMS_LINES = 5;
const TERMS_SHIFT = 20 + STUB_TERMS_LINES * 29; // 165
const TERMS_GROWTH = 10 + TERMS_SHIFT; // 175
const box1Urdu = (run, boxTop, lines) => run.fills.filter(
  (f) => f.font.includes('Noto Nastaliq Urdu') && f.y >= boxTop + 32 && f.y <= boxTop + 32 + (lines - 1) * 29,
);
const termsUrdu = (run, box2Top) => run.fills.filter(
  (f) => f.font.includes('Noto Nastaliq Urdu') && f.y >= box2Top + 32,
);
// The support line's digit run is drawn as a separate LTR fill (R6):
// a wrapped terms line that ends in digits produces TWO fills at the
// same y (the digit run + the Urdu part). Reconstruct the wrapped
// lines by grouping fills on y; a two-fill line's text is the Urdu
// part + ' ' + the digit run (logical order).
const NUM_RUN = /^[+\d][\d ]*$/;
const termsLines = (run, box2Top) => {
  const fills = termsUrdu(run, box2Top);
  const byY = new Map();
  for (const f of fills) {
    if (!byY.has(f.y)) byY.set(f.y, []);
    byY.get(f.y).push(f);
  }
  return [...byY.entries()].sort((a, b) => a[0] - b[0]).map(([, group]) => {
    if (group.length === 1) return { y: group[0].y, text: group[0].text, fills: group };
    const num = group.find((f) => NUM_RUN.test(f.text));
    const urdu = group.find((f) => !NUM_RUN.test(f.text));
    return { y: group[0].y, text: `${urdu.text} ${num.text}`, fills: group };
  });
};

test('plan576 G9: the Urdu package box renders on all 7 package prices with the exact modal message', async () => {
  for (const { price, message } of PACKAGE_SUCCESS_MESSAGES) {
    const lines = STUB_BOX_LINES[price];
    const boxH = boxHeightFor(lines);
    const run = await imageFills({ ...ordinary, amount: price });
    assert.equal(run.height, 556 + boxH + TERMS_GROWTH, `canvas grows by the box height (${boxH}) plus the terms growth (${TERMS_GROWTH}) at PKR ${price}`);
    // Scope to the box-1 y-range: the fills now carry the terms box
    // too (5 more Nastaliq lines below), so the unscoped filter
    // would count them.
    const urdu = box1Urdu(run, 478, lines);
    assert.equal(urdu.length, lines, `PKR ${price} wraps to ${lines} lines under the stub measure`);
    // The box carries the SAME message the modal shows — imported
    // from package-success-message.js, never re-typed here.
    assert.equal(urdu.map((f) => f.text).join(' '), message,
      `PKR ${price} box text is the exact packageSuccessMessage (joined lines must reproduce it whole — no truncation)`);
    assert.equal(packageSuccessMessage(price), message, 'the generator and the modal read the same function');
    for (const f of urdu) {
      assert.equal(f.fill, '#4c1d95', `PKR ${price} box text is deep purple #4c1d95 on the lavender box`);
      assert.ok(endX(f) === 458, `PKR ${price} box line is right-aligned to x=458, ends x≈${Math.round(endX(f))}`);
    }
    const box = run.roundRects.find((r) => r.y === 478 && r.h === boxH);
    assert.ok(box, `no package box roundRect (30,478,440,${boxH},8) at PKR ${price}: ${JSON.stringify(run.roundRects)}`);
    assert.deepEqual(box, { x: 30, y: 478, w: 440, h: boxH, r: 8, fill: '#faf5ff', stroke: '#ddd6fe' },
      `PKR ${price} box is the VER strip's lavender #faf5ff with the package badge's border #ddd6fe`);
    const accent = run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === 486);
    assert.ok(accent, `no package-box accent bar fillRect at PKR ${price}: ${JSON.stringify(run.rectFills)}`);
    assert.deepEqual(accent, { x: 467, y: 486, w: 3, h: boxH - 16, fill: '#6d28d9' },
      `PKR ${price} accent bar is the RTL border-right: 3px #6d28d9, flush with the box edge, inset by the corner radius`);
    // First line baseline is boxTop + 32, then +29 per line.
    assert.equal(urdu[0].y, 478 + 32, `PKR ${price} first box line sits at boxTop + 32`);
    assert.equal(urdu[urdu.length - 1].y, 478 + 32 + (lines - 1) * 29, `PKR ${price} last box line sits at boxTop + 32 + 29×(lines−1)`);
  }
});

test('plan576 G9: no package box on a non-package amount — only the terms box grows the canvas', async () => {
  for (const amount of [2001, 999, 6000, 47988]) {
    const run = await imageFills({ ...ordinary, amount });
    // Terms box (2026-12-05): ALWAYS drawn, so a non-package canvas
    // is 556 + 10 + 165 = 731 now — the old 556 belongs to no receipt.
    assert.equal(run.height, 556 + TERMS_GROWTH, `no package box at PKR ${amount}: canvas is 556 + the terms growth (${TERMS_GROWTH})`);
    assert.equal(run.fills.length, 19 + STUB_TERMS_LINES + 1, `no package box at PKR ${amount}: 19 fills + the terms box's 6 fills (5 lines, one split into number + Urdu part)`);
    assert.equal(run.fills.filter((f) => f.font.includes('Noto Nastaliq Urdu')).length, STUB_TERMS_LINES + 1,
      `no package box at PKR ${amount}: the only Urdu fills are the terms box's 6 (5 lines, one split)`);
    // The terms box IS a lavender roundRect (at y=488) with a #6d28d9
    // accent (at y=496) — so the absence pins must scope to the
    // PACKAGE box's geometry (roundRect at y=478, accent at y=486),
    // not to the colours.
    assert.equal(run.roundRects.find((r) => r.y === 478), undefined,
      `no package box roundRect at PKR ${amount}`);
    assert.equal(run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === 486), undefined,
      `no package-box accent bar at PKR ${amount}`);
    assert.equal(fillWith(run.fills, /Support \/ Helpline:/)?.y, 530 + TERMS_GROWTH,
      `no package box at PKR ${amount}: helpline sits at y530 + the terms growth`);
  }
});

test('plan576 G9: the box top follows the due row (478+dueShift) and the footer shifts under it', async () => {
  const run = await imageFills(withDueDate);
  // withDueDate is a 3000 package price with a due date: boxH 78,
  // box top 478 + 24 = 502, canvas 580 + 78 + 10 + 165 = 833.
  assert.equal(run.height, 833, 'canvas is 833 with due date + package box + terms box');
  const urdu = box1Urdu(run, 502, 2);
  assert.equal(urdu.length, 2, '3000 message wraps to 2 lines with a due date too');
  assert.equal(urdu[0].y, 502 + 32, 'first box line sits at boxTop + 32 under the due row');
  const box = run.roundRects.find((r) => r.y === 502 && r.h === 78);
  assert.ok(box, `no package box roundRect (30,502,440,78,8): ${JSON.stringify(run.roundRects)}`);
  const accent = run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === 510);
  assert.ok(accent, `no package-box accent bar: ${JSON.stringify(run.rectFills)}`);
  assert.deepEqual(accent, { x: 467, y: 510, w: 3, h: 62, fill: '#6d28d9' }, 'accent bar follows the box under the due row');
});

test('plan576 G9: split parity — a split totalling a package price gets the box, any other total does not', async () => {
  // The image shape the call site builds: amount = totalReceived.
  const split3000 = {
    ...splitReceipt,
    amount: 3000,
    splitTender: {
      ...splitReceipt.splitTender,
      totalReceived: 3000,
      legs: [
        { leg: 1, method: 'Cash', amount: 1500, transactionId: 'TXN-1111111111' },
        { leg: 2, method: 'JazzCash', amount: 1500, transactionId: 'TXN-2222222222' },
      ],
    },
  };
  const hit = await imageFills(split3000);
  assert.equal(hit.height, 556 + 78 + TERMS_GROWTH, 'split totalling 3000 grows by the 2-line box (78) plus the terms growth (175)');
  const urdu = box1Urdu(hit, 478, 2);
  assert.equal(urdu.length, 2, 'split totalling 3000 shows the 3000 message');
  assert.equal(urdu.map((f) => f.text).join(' '), packageSuccessMessage(3000),
    'split box text is the exact 3000 message (the modal\'s applyPackageSuccessMessage is gone — the image derives the same message from the same sum)');
  const miss = await imageFills(splitReceipt);
  assert.equal(miss.height, 556 + TERMS_GROWTH, 'split totalling 6000 is 556 + the terms growth — no package box');
  assert.equal(miss.fills.filter((f) => f.font.includes('Noto Nastaliq Urdu')).length, STUB_TERMS_LINES + 1,
    'only the terms fills render on a split totalling a non-package price (6 fills for 5 lines, one split)');
});

test('plan576 G9: the generator still resolves a blob when the fake document has no fonts object', async () => {
  // The harness document is { createElement: () => canvas } — no
  // `fonts`, no `head`. An unguarded document.fonts.load call would
  // reject the generator promise and fail this test; the guard +
  // try/catch keep the box drawing on the fallback stack.
  const run = await imageFills(ordinary);
  assert.ok(run.blob, 'blob resolves without a fonts object');
  assert.equal(run.blob.type, 'image/png', 'blob is a PNG');
  const urdu = box1Urdu(run, 478, 2);
  assert.equal(urdu.length, 2, 'the package box still draws (fallback stack) when the font cannot be awaited');
  assert.equal(termsLines(run, 478 + 78 + 10).length, STUB_TERMS_LINES, 'the terms box still draws (fallback stack) when the font cannot be awaited');
  assert.equal(termsUrdu(run, 478 + 78 + 10).length, STUB_TERMS_LINES + 1, 'the terms box draws 6 fills for 5 lines (the digit run is a separate LTR fill, R6)');
});

/* ---------------- G10 — the terms box (receipt-instructions move, 2026-12-05) ---------------- */

test('plan576 G10: the terms box renders on EVERY fixture — package or not, split or not, partial or not', async () => {
  const fixtures = [ordinary, taxed, withVer, qcShaped, splitReceipt, longName, longMethod, longPaidBy, longPaidByAlone, partial, withPackage, advance, withDueDate];
  for (const receipt of fixtures) {
    const dueShift = receipt.nextDueDate && receipt.nextDueDate === '2027-01-05' ? 24 : 0;
    const packageLines = packageSuccessMessage(receipt.amount) === null ? 0 : STUB_BOX_LINES[receipt.amount];
    const packageShift = packageLines ? boxHeightFor(packageLines) : 0;
    const box2Top = 478 + dueShift + packageShift + 10;
    const run = await imageFills(receipt);
    assert.equal(run.height, 556 + dueShift + packageShift + TERMS_GROWTH,
      `canvas height on ${receipt.customerName || receipt.method} (PKR ${receipt.amount})`);
    const terms = termsLines(run, box2Top);
    assert.equal(terms.length, STUB_TERMS_LINES,
      `terms box must carry ${STUB_TERMS_LINES} wrapped lines on ${receipt.customerName || receipt.method} (PKR ${receipt.amount}): ${JSON.stringify(terms.map((l) => l.text))}`);
    const box = run.roundRects.find((r) => r.y === box2Top && r.h === TERMS_SHIFT);
    assert.ok(box, `no terms box roundRect (30,${box2Top},440,${TERMS_SHIFT},8) on PKR ${receipt.amount}: ${JSON.stringify(run.roundRects)}`);
    assert.deepEqual(box, { x: 30, y: box2Top, w: 440, h: TERMS_SHIFT, r: 8, fill: '#faf5ff', stroke: '#ddd6fe' },
      `terms box is the package box's lavender #faf5ff with the badge's border #ddd6fe on PKR ${receipt.amount}`);
    const accent = run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === box2Top + 8);
    assert.ok(accent, `no terms-box accent bar on PKR ${receipt.amount}: ${JSON.stringify(run.rectFills)}`);
    assert.deepEqual(accent, { x: 467, y: box2Top + 8, w: 3, h: TERMS_SHIFT - 16, fill: '#6d28d9' },
      `terms accent bar is the RTL border-right on PKR ${receipt.amount}`);
  }
});

test('plan576 G10: the terms box on a package receipt — geometry, text and right-alignment (ordinary, 3000)', async () => {
  const run = await imageFills(ordinary);
  // Package box 478..556 (boxH 78), 10px gap, terms box 566..731.
  const box2Top = 478 + 78 + 10;
  const box = run.roundRects.find((r) => r.y === box2Top && r.h === TERMS_SHIFT);
  assert.ok(box, `no terms box roundRect (30,566,440,165,8): ${JSON.stringify(run.roundRects)}`);
  assert.deepEqual(box, { x: 30, y: 566, w: 440, h: 165, r: 8, fill: '#faf5ff', stroke: '#ddd6fe' }, 'terms box is 440 wide with 8px corners, lavender #faf5ff / border #ddd6fe');
  const accent = run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === box2Top + 8);
  assert.deepEqual(accent, { x: 467, y: 574, w: 3, h: 149, fill: '#6d28d9' }, 'terms accent bar is 3px #6d28d9, flush with the box edge, inset by the corner radius');
  const terms = termsLines(run, box2Top);
  assert.equal(terms.length, 5, 'terms wrap to 5 lines under the stub measure');
  assert.equal(terms[0].y, box2Top + 32, 'first terms line sits at boxTop + 32');
  assert.equal(terms[4].y, box2Top + 32 + 4 * 29, 'last terms line sits at boxTop + 32 + 29×4');
  for (const line of terms) {
    for (const f of line.fills) {
      assert.equal(f.fill, '#4c1d95', 'terms text is deep purple #4c1d95 on the lavender box');
      assert.ok(f.font.includes('Noto Nastaliq Urdu'), `terms line must be Nastaliq: ${f.font}`);
    }
    // The line's right edge is x=458: a single-fill line ends there;
    // a split line's Urdu part ends there and its digit run starts at
    // the line's left edge (458 − the stub width of the whole line).
    const urduFill = line.fills.find((f) => !NUM_RUN.test(f.text)) || line.fills[0];
    assert.ok(endX(urduFill) === 458, `terms line is right-aligned to x=458, ends x≈${Math.round(endX(urduFill))}`);
    const numFill = line.fills.find((f) => NUM_RUN.test(f.text) && f !== urduFill);
    if (numFill) {
      assert.equal(numFill.x, 458 - estimateWidth(line.text, numFill.font),
        `digit run starts at the line's left edge (458 − line width), starts x≈${Math.round(numFill.x)}`);
    }
  }
  // The text is the two receiptTermsNoteText() paragraphs, imported
  // from receipt-terms.js — never re-typed here.
  assert.equal(terms.slice(0, 3).map((l) => l.text).join(' '), RECEIPT_TERMS_PHRASE, 'first 3 terms lines are the exact terms phrase');
  assert.equal(terms.slice(3).map((l) => l.text).join(' '), RECEIPT_SUPPORT_LINE, 'last 2 terms lines are the exact support line');
  assert.equal(receiptTermsNoteText(), `${RECEIPT_TERMS_PHRASE}\n${RECEIPT_SUPPORT_LINE}`, 'the generator and the printed receipt read the same function');
  const footer = fillAt(run.fills, 30, 761);
  assert.ok(footer, `no footer fill at (30,761): ${JSON.stringify(run.fills)}`);
  assert.equal(fillWith(run.fills, /Support \/ Helpline:/)?.y, 783, 'helpline sits at y530 + 78 package box + 10 gap + 165 terms box');
});

test('plan576 G10: the terms box on a non-package receipt — 10px below paid-by, footer under it (advance, 47988)', async () => {
  const run = await imageFills(advance);
  // No package box: terms box top is 478 + 0 + 10 = 488.
  const box2Top = 488;
  assert.equal(run.height, 731, 'canvas is 731 with the terms box alone (556 + 10 + 165)');
  const box = run.roundRects.find((r) => r.y === box2Top && r.h === TERMS_SHIFT);
  assert.ok(box, `no terms box roundRect (30,488,440,165,8): ${JSON.stringify(run.roundRects)}`);
  const terms = termsLines(run, box2Top);
  assert.equal(terms.length, 5, 'terms wrap to 5 lines with no package box too');
  assert.equal(terms[0].y, box2Top + 32, 'first terms line sits at boxTop + 32');
  assert.equal(fillAt(run.fills, 30, 683)?.text, 'Shahdara ISP Billing & NOC Operations · Computer generated receipt', 'footer sits at y508 + 10 gap + 165 terms box');
  assert.equal(fillWith(run.fills, /Support \/ Helpline:/)?.y, 705, 'helpline sits at y530 + 10 gap + 165 terms box');
});

test('plan576 G10: the terms box follows the due row + package box (withDueDate, 3000)', async () => {
  const run = await imageFills(withDueDate);
  // Due row 454 · paid-by 478 · package box 502..580 · 10px gap ·
  // terms box 590..755 · divider 755 · footer 785 · helpline 807.
  const box2Top = 478 + 24 + 78 + 10;
  assert.equal(run.height, 833, 'canvas is 833 with due date + package box + terms box');
  const box = run.roundRects.find((r) => r.y === box2Top && r.h === TERMS_SHIFT);
  assert.ok(box, `no terms box roundRect (30,590,440,165,8): ${JSON.stringify(run.roundRects)}`);
  const terms = termsLines(run, box2Top);
  assert.equal(terms.length, 5, 'terms wrap to 5 lines under the due row too');
  assert.equal(terms[0].y, box2Top + 32, 'first terms line sits at boxTop + 32 under the due row');
  assert.equal(fillAt(run.fills, 30, 785)?.text, 'Shahdara ISP Billing & NOC Operations · Computer generated receipt', 'footer sits at y508 + 24 due + 78 package box + 10 gap + 165 terms box');
  assert.equal(fillWith(run.fills, /Support \/ Helpline:/)?.y, 807, 'helpline sits at y530 + 24 due + 78 package box + 10 gap + 165 terms box');
});

test('plan576 G10: a split totalling a non-package price gets the terms box but no package box', async () => {
  const run = await imageFills(splitReceipt);
  assert.equal(run.height, 731, 'split totalling 6000 is 556 + the terms growth — no package box');
  assert.equal(run.roundRects.find((r) => r.y === 478), undefined, 'no package box roundRect on a split totalling 6000');
  const box = run.roundRects.find((r) => r.y === 488 && r.h === TERMS_SHIFT);
  assert.ok(box, `no terms box roundRect (30,488,440,165,8) on the split: ${JSON.stringify(run.roundRects)}`);
  assert.equal(termsLines(run, 488).length, 5, 'terms wrap to 5 lines on the split too');
});

test('plan576 G10: the terms wrap is per-paragraph — the support line never merges into the phrase', async () => {
  const run = await imageFills(ordinary);
  const terms = termsLines(run, 566);
  assert.equal(terms.length, 5, 'terms wrap to 5 lines under the stub measure');
  // The phrase's three lines join to the phrase exactly — no word
  // from the support line leaks in — and the support line's two
  // lines join to the support line exactly.
  assert.equal(terms.slice(0, 3).map((l) => l.text).join(' '), RECEIPT_TERMS_PHRASE, 'phrase lines reproduce the phrase whole');
  assert.equal(terms.slice(3).map((l) => l.text).join(' '), RECEIPT_SUPPORT_LINE, 'support lines reproduce the support line whole');
  // Stub wrap of the support line: the digit run splits "+92 341" /
  // "5277081" across the two lines (the full line is ~444px at the
  // stub measure, over the 416px wrap width).
  assert.ok(terms[3].text.endsWith('+92 341'), `support line wraps after +92 341 under the stub: ${JSON.stringify(terms[3].text)}`);
  assert.equal(terms[4].text, '5277081', 'support line\'s last stub line is the remaining digit run');
  // R6: the digit run is drawn as a SEPARATE LTR fill — the first
  // support line carries TWO fills at the same y (the "+92 341" run
  // + the Urdu part), so the canvas never reverses the run. The
  // pure-number line is a single fill (digits alone render LTR).
  assert.equal(terms[3].fills.length, 2, 'support line with a digit run draws as two fills (number + Urdu part)');
  assert.equal(terms[3].fills.find((f) => NUM_RUN.test(f.text)).text, '+92 341', 'the split fill is the digit run');
  assert.equal(terms[4].fills.length, 1, 'pure-number line draws as a single fill');
  // The real-browser wrap comes from the D9 rendered check — and the
  // digit run's order on the image is eyeballed there (R6), not
  // unit-asserted here: the stub measure does no bidi.
});
