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

 *  - D1(a) + D2(a) are SUPERSEDED: the canvas is now 500x522
 *    LOGICAL (1250px wide at 2.5x output since the 2026-12-08 HD
 *    sharpness, item 39), every row at the new y-map (bar 0..4 ·
 *    header 4..94 · receipt/date 129 · divider 144 · name 179 ·
 *    account 206 · amount box 229..319 · tax 340 · grid labels 354
 *    / values 379 · verification strip 394..432 · paid-by 454 ·
 *    footer divider 466 · footer 496). With a next-due date
 *    threaded (2026-12-05): due row 454 · paid-by 478 · divider
 *    490 · footer 520 (canvas 500x546 logical, 1365px at 2.5x);
 *    without one every row keeps the y-map above. The footer
 *    helpline line ('Support / Helpline: ... · Shukriya! ❤') was
 *    removed 2026-12-06 (user decision — it duplicated the support
 *    number the terms box above already carries); the canvas base
 *    dropped 556 → 534, then 534 → 522 with the 2026-12-09 receipt
 *    final polish (12px baseline-to-box-top gap), and the
 *    'Shukriya!' sign-off went with the helpline line until that
 *    same polish brought it back onto footer line 1.
 *    The PAID/PARTIAL pill no longer sits in the header (user decision
 *    2026-12-06 — it moved beside the customer name: pill top 159,
 *    text baseline 176); the row map above does not move.

 *    The tax y is 340, not 342 — the same 1px-clear
 *    reasoning as D1(a) (box bottom 319, descenders to ~344, grid
 *    ascenders from ~345).
 *  - PACKAGE BOX (user decision 2026-12-05 — Urdu "Package Lag Gaya"
 *    on the image): when the amount is an exact package price, the
 *    Urdu package confirmation (the same packageSuccessMessage the
 *    success screen shows) renders in a lavender RTL box at
 *    466+dueShift, and the divider / footer shift down by
 *    its height (packageShift = 32 + 40 × wrapped lines, Bold
 *    Nastaliq 700 18px, 2026-12-10); the canvas
 *    grows by the same amount. Under the stub measure the 3000
 *    message wraps to 3 lines (boxH 152), 1500/2500 to 4 lines
 *    (boxH 192), the other four prices to 4 lines (boxH 192) — the
 *    real-browser line counts come from the D9 rendered check, not
 *    the stub (prep T10). No package match → packageShift 0, layout
 *    byte-identical to the map above.
 *  - TERMS BOX (user decision 2026-12-05 — receipt-instructions
 *    move): BOTH Urdu blocks left the success modal — the terms +
 *    support lines (receiptTermsNoteText) render in a second lavender
 *    RTL box 10px below the package box (or 10px below paid-by when
 *    there is no package box), and the divider / footer shift down
 *    by 10 + termsShift more; the canvas grows by the same amount.
 *    The terms box is ALWAYS drawn (standing terms; partial payers
 *    need the 5th-date warning most) — it is NOT package-gated, so
 *    no receipt is ever byte-identical to the map above any more.
 *    Under the stub measure the terms wrap to 8 lines (termsShift
 *    312): the phrase to 4 lines, the support label to 2 — the break
 *    falls before 'رابطہ کریں:' (Bold Nastaliq 700 18px stub measure):
 *    line 1 ends at 'سعد سے' and line 2 is 'رابطہ کریں:' together —
 *    and the support number rides its OWN line ('📞 💬 +92 341 5277081',
 *    receipt final polish 2026-12-09: one LTR fillText, never wrapped,
 *    so the digit run can never split across lines and the colon stays
 *    attached to the label).
 *    The real-browser wrap comes from the D9 rendered check, and
 *    the digit run's order is eyeballed there, not unit-asserted.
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
 * `dashes`), plus the `direction` + `textAlign` in force at each
 * fillText (colon fix, 2026-12-06 — the Urdu fills must draw RTL +
 * textAlign 'left', the digit run LTR), so the new pill/strip chrome
 * is asserted, not assumed.
 * Since the 2026-12-08 HD sharpness (item 39) it also records every
 * ctx.scale call (as `scales`) and every document.fonts.load call
 * (as `fontLoads`).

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
import { receiptTermsNoteText, RECEIPT_TERMS_PHRASE, RECEIPT_SUPPORT_LINE } from '../receipt-terms.js';
import { buildPaymentReceipt } from '../receipt.js';
import { receiptCodeForReceipt, verifyReceiptCode } from '../receipt-verifier.js';
import { SALES_TAX_RECEIPT_LABEL } from '../package-sales-tax.js';
import { packageSuccessMessage, PACKAGE_SUCCESS_MESSAGES } from '../package-success-message.js';

// --- Fake document + recording canvas (565/566 harness + stub measureText) ---

function estimateWidth(text, font) {
  const size = Number((/(\d+)px/.exec(font || '') || [])[1] || 13);
  const mono = /monospace/.test(font || '');
  // Bold Nastaliq (2026-12-10): the Urdu boxes now draw '700 18px',
  // and the stub's bold factor (0.58) must apply to a numeric 700
  // weight too — '700' contains no 'bold' substring, so the regex
  // matches /bold|700/ (the 600-weight Naskh number line still
  // measures regular, as before).
  const bold = /bold|700/.test(font || '');
  let w = 0;
  for (const ch of String(text)) {
    const f = ch.codePointAt(0) > 127 ? 0.62 : mono ? 0.6 : bold ? 0.58 : 0.52;
    w += size * f;
  }
  return w;
}

async function imageFills(receipt, opts = {}) {
  const fills = [];
  const roundRects = [];
  const dashes = [];
  // HD sharpness (2026-12-08, item 39): the harness also records
  // ctx.scale calls and document.fonts.load calls, so the single
  // 2.5x scale and the Naskh load are pinned, not assumed.
  const scales = [];
  const fontLoads = [];
  // Royal Purple redesign (2026-12-05): the harness also records
  // fillRect fills (background / top bar / header gradient), the
  // gradient's stops, and each roundRect's fill + border — the
  // fillText-only recording could not see any of those surfaces.
  const rectFills = [];
  const gradients = [];
  const ctx = {
    fillStyle: '', strokeStyle: '', font: '',
    // Canvas defaults for the offscreen canvas (direction inherits LTR,
    // textAlign 'start') — the recorder captures the values in force at
    // each fillText, so the RTL colon fix is unit-asserted, not eyeballed.
    direction: 'ltr', textAlign: 'start',
    fillText: (text, x, y) => fills.push({ text: String(text), x, y, font: ctx.font, fill: ctx.fillStyle, direction: ctx.direction, textAlign: ctx.textAlign }),
    fillRect: (x, y, w, h) => rectFills.push({ x, y, w, h, fill: ctx.fillStyle }),
    strokeRect: () => {}, beginPath: () => {},
    moveTo: () => {}, lineTo: () => {}, stroke: () => {}, fill: () => {},
    roundRect: (x, y, w, h, r) => roundRects.push({ x, y, w, h, r, fill: ctx.fillStyle, stroke: ctx.strokeStyle }),
    setLineDash: (d) => dashes.push([...d]),
    // HD sharpness (2026-12-08, item 39): the generator scales the
    // context once (2.5x) — the stub records it so the single-scale
    // rule is pinned, not assumed.
    scale: (x, y) => scales.push([x, y]),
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
  // HD sharpness (2026-12-08, item 39): the fake document records
  // fonts.load calls so the Naskh load is pinned. The no-fonts test
  // passes { noFonts: true } to keep the original premise (a
  // document with no fonts object at all).
  globalThis.document = opts.noFonts
    ? { createElement: () => canvas }
    : {
        createElement: () => canvas,
        fonts: { load: async (font, text) => { fontLoads.push({ font, text }); return []; } },
      };
  try {
    const blob = await generateReceiptImageBlob(receipt);
    return { blob, fills, roundRects, dashes, rectFills, gradients, scales, fontLoads, width: canvas.width, height: canvas.height };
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
  // Package identity threaded by the call site — the Urdu package
  // line is selected by this label, never by the amount paid
  // (partial-receipt fix 2026-12-17).
  packageLabel: '15Mbps Unlimited',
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
  packageLabel: '',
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
// Partial (balance due) twin of longMethod: the 3-column layout, so
// the 155px method column still binds (see the G3 test below).
const longMethodPartial = { ...longMethod, payableRemaining: 500, newTotalDues: 500, newBalanceDue: 500 };
// Settled receipt with a long pattern-fake shop method: the wide
// 2-column layout must show it IN FULL (receipt-method fix).
const longMethodSettled = { ...ordinary, method: 'Cash at Synthetic Corner Store Branch' };
// Settled receipt with a method too long even for the wide column:
// the ellipsis stays (genuine space limit — no second line, the VER
// strip sits at y=394).
const overLongMethodSettled = { ...ordinary, method: 'Cash at Synthetic Corner Store Branch Number Twelve' };
const longPaidBy = { ...ordinary, transactionId: 'TXN-9876543210', paidBy: 'Muhammad Ahmed Raza Khan Sherwani' };
const longPaidByAlone = { ...ordinary, paidBy: 'Muhammad Ahmed Raza Khan Sherwani' };
// Partial: a balance remains, so both pills render amber.
const partial = { ...ordinary, payableRemaining: 500, newTotalDues: 500, newBalanceDue: 500 };
// Package badge: the call site threads the label (image-only field).
const withPackage = { ...qcShaped, packageLabel: '15Mbps Unlimited' };
// Advance: the widest amount the flow can produce (12 x 3999).
const advance = { ...ordinary, amount: 47988, packageLabel: '' };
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
  // The name clamp shrank (440 → 440 − pillW − 10, receipt-paid-pill
  // move, user decision 2026-12-06): under the stub measure the settled
  // clamp is ≈364px, so the old ~35-char prefix ('…Very Long', ≈377px
  // with the ellipsis) no longer fits — the settled clamp cuts at
  // 'Synthetic Customer With A Very Lo…'. The assertion pins the start
  // is kept, at a prefix that fits both the settled (≈364px) and
  // partial (≈342px) clamps.
  assert.ok(name.text.startsWith('Synthetic Customer With A Very'), 'truncation keeps the start of the name');
});

test('plan576 G3: long joined method is truncated with an ellipsis before the Month column', async () => {
  // The truncation pin lives on the PARTIAL fixture: only the 3-column
  // (balance due) layout has the narrow 155px method column. The
  // settled longMethod renders IN FULL now (receipt-method fix — the
  // wide 2-column layout), so pinning truncation on it would pin the
  // bug back in.
  const { fills } = await imageFills(longMethodPartial);
  const method = fillAt(fills, 30, 379);
  assert.ok(method, `no method fill at (30,379): ${JSON.stringify(fills)}`);
  assert.ok(endX(method) < 185, `long method ends x≈${Math.round(endX(method))}, into the Month column at 185: ${JSON.stringify(method)}`);
  assert.ok(method.text.endsWith('…'), `truncation must end with an ellipsis: ${JSON.stringify(method.text)}`);
});

test('receipt-method fix: long method renders IN FULL on a settled receipt (wide 2-column layout)', async () => {
  const { fills } = await imageFills(longMethodSettled);
  const method = fillAt(fills, 30, 379);
  assert.ok(method, `no method fill at (30,379): ${JSON.stringify(fills)}`);
  assert.equal(method.text, 'Cash at Synthetic Corner Store Branch', `settled method must render in full, no ellipsis: ${JSON.stringify(method.text)}`);
  assert.ok(!method.text.endsWith('…'), `settled method must not be truncated: ${JSON.stringify(method.text)}`);
  // The month value is the other fill on the values row — the full
  // method must end before it starts (real gap, not the old 155px bound).
  const month = fills.find((f) => f.y === 379 && f.x > 185);
  assert.ok(month, `no month fill on the values row: ${JSON.stringify(fills)}`);
  assert.ok(endX(method) < month.x, `full method ends x≈${Math.round(endX(method))}, into the month value at x≈${Math.round(month.x)}: ${JSON.stringify(method)}`);
});

test('receipt-method fix: method too long even for the wide column still ellipsises before the month value', async () => {
  const { fills } = await imageFills(overLongMethodSettled);
  const method = fillAt(fills, 30, 379);
  assert.ok(method, `no method fill at (30,379): ${JSON.stringify(fills)}`);
  assert.ok(method.text.endsWith('…'), `over-long method must end with an ellipsis: ${JSON.stringify(method.text)}`);
  const month = fills.find((f) => f.y === 379 && f.x > 185);
  assert.ok(month, `no month fill on the values row: ${JSON.stringify(fills)}`);
  assert.ok(endX(method) < month.x, `clamped method ends x≈${Math.round(endX(method))}, into the month value at x≈${Math.round(month.x)}: ${JSON.stringify(method)}`);
  assert.ok(endX(method) <= 470, `clamped method ends x≈${Math.round(endX(method))}, past the edge: ${JSON.stringify(method)}`);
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

test('plan576 G4: ordinary short receipt is a 1250x2590 card with every row at its new coordinates', async () => {
  const { fills, width, height } = await imageFills(ordinary);
  assert.equal(width, 1250, 'canvas is 1250 wide: 500 logical at 2.5x (HD sharpness, item 39)');
  // Package box (2026-12-05): ordinary is a 3000 package price, so
  // the Urdu box renders — 3 lines under the stub measure (boxH 152).
  // Terms box (2026-12-05, receipt-instructions move): ALWAYS drawn
  // — 8 lines under the stub measure (termsShift 352) + the 10px gap
  // — so the canvas is 2.5 × (522 + 152 + 10 + 352) = 2590, and the
  // footer block shifts down by 152 + 10 + 352 = 474. The 522 height
  // now belongs to no receipt at all (see G9/G10).
  assert.equal(height, 2590, 'canvas is 2590 tall (2.5 × (522 + 152 package box + 10 gap + 352 terms box))');
  // Receipt final polish (2026-12-09, user decision): a settled
  // receipt hides the Remaining Balance column entirely — no 'PKR 0'
  // fill and no 'Remaining Balance' label; Billing Month moves
  // right-aligned to the 470 edge for a balanced 2-column row (the
  // ✓ Bill Settled pill above already states zero balance).
  assert.equal(fillWith(fills, /^PKR 0$/), undefined, 'no PKR 0 balance fill on a settled receipt — the column is hidden');
  assert.equal(fillWith(fills, /^Remaining Balance$/), undefined, 'no Remaining Balance label fill on a settled receipt — the column is hidden');
  const monthLabel = fillWith(fills, /^Billing Month$/);
  assert.ok(monthLabel, `no Billing Month label fill: ${JSON.stringify(fills)}`);
  assert.equal(monthLabel.y, 354, 'month label stays on the grid labels row (y354)');
  assert.ok(endX(monthLabel) === 470, `settled month label is right-aligned to the 470 edge, ends x≈${Math.round(endX(monthLabel))}`);
  const month = fillWith(fills, /^Nov 2026$/);
  assert.ok(month, `no month value fill: ${JSON.stringify(fills)}`);
  assert.equal(month.y, 379, 'month value stays on the grid values row (y379)');
  assert.ok(endX(month) === 470, `settled month value is right-aligned to the 470 edge, ends x≈${Math.round(endX(month))}`);
  assert.equal(fillAt(fills, 30, 179)?.text, 'Synthetic Customer', 'name stays at (30,179)');
  assert.equal(fillAt(fills, 30, 379)?.text, 'Cash', 'method stays at (30,379)');
  assert.equal(fillWith(fills, /[Ss]ales tax/), undefined, 'no tax fill when untaxed');
  const status = fillWith(fills, /Bill Settled/);
  assert.ok(status, `no status pill fill: ${JSON.stringify(fills)}`);
  assert.equal(status.y, 299, 'status pill sits opposite the amount value (y299)');
  assert.equal(status.text, '✓ Bill Settled / مکمل ادا شدہ', 'status pill text is the user\'s exact wording (capital S)');
  assert.equal(status.fill, '#059669', 'settled pill text is the amount green');
  const pill = fillWith(fills, /✓ PAID/);
  assert.ok(pill, `no PAID pill fill: ${JSON.stringify(fills)}`);
  assert.equal(pill.y, 176, 'PAID pill sits beside the customer name (y176, 3px above the name baseline 179)');
  assert.equal(pill.fill, '#ffffff', 'pill text is white');
  assert.ok(endX(pill) <= 470, `pill ends x≈${Math.round(endX(pill))}, past the edge`);
  // Footer helpline line REMOVED 2026-12-06 (user decision — it
  // duplicated the support number the terms box above already
  // carries): no fillText may match /Support \/ Helpline:/ on any
  // layout — the line is gone, not moved — and the 'Shukriya!'
  // sign-off went with it, until the 2026-12-09 final polish brought
  // it back onto footer line 1 ('... · Shukriya! ❤', 500 10px — the
  // 12px/11px tries measured past the G5 x=470 cap under the stub).
  assert.equal(fillWith(fills, /Support \/ Helpline:/), undefined, 'no helpline fill anywhere on the image — the line is gone, not moved');
  const footer1 = fillAt(fills, 30, 1010);
  assert.ok(footer1, `no footer line-1 fill at (30,1010): ${JSON.stringify(fills)}`);
  assert.equal(footer1.fill, '#334155', 'footer line 1 is #334155 (slate) for contrast after WhatsApp compression');
  assert.equal(footer1.text, 'Shahdara ISP Billing & NOC Operations · Computer generated receipt · Shukriya! ❤', 'footer line 1 carries the Shukriya sign-off (receipt final polish 2026-12-09)');

  assert.equal(fillWith(fills, /Bill settled in full/), undefined, 'the old status line is gone — the pill replaces it, no duplication');
});

test('plan576 G4: ordinary short receipt has exactly 28 fills', async () => {
  const { fills } = await imageFills(ordinary);
  // Title, subtitle, receipt no., date, name, account, amount label,

  // amount value, status pill, name-row pill, grid labels (2 — the
  // Remaining Balance label is hidden on a settled receipt, receipt
  // final polish 2026-12-09), grid values (2 — no PKR 0 value),
  // VER, footer line 1 — no tax, no Txn (no TID), no paid-by, no
  // package badge — PLUS the 3 Urdu package lines (ordinary is a 3000
  // package price, 3 lines under the stub measure) PLUS the terms
  // box's 7 fills for its 8 lines (the number line is its own fill;
  // no wrapped line splits any more, so the R6 second fill is gone).
  // 16 + 3 + 7 = 26. (Footer helpline line removed 2026-12-06, user
  // decision — the 19th non-box fill is gone with it.)
  assert.equal(fills.length, 28, `ordinary receipt fill count: ${JSON.stringify(fills)}`);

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
  // paid-by y454, footer y496 (the helpline line at y530 was removed
  // 2026-12-06, user decision — footer line 1 is the last row now;
  // the 2026-12-09 gap tighten moved the box-top base 478 → 466).
  assert.ok(fillAt(fills, 30, 354), 'grid labels still at y354');
  assert.ok(fillAt(fills, 30, 379), 'grid values still at y379');
  assert.ok(fillWith(fills, /^Txn ID: /), 'Txn ID in the strip');
  // qcShaped is a 3000 package price, so the Urdu box renders (3
  // lines, boxH 152) and the terms box renders below it (8 lines,
  // termsShift 352, 10px gap) — the footer block shifts down by
  // 152 + 10 + 352 = 474.
  assert.ok(fillAt(fills, 30, 1010), 'footer still at y496 + 152 package box + 10 gap + 352 terms box');
  assert.equal(fillWith(fills, /Support \/ Helpline:/), undefined, 'no helpline fill on the package-box layout — the line is gone, not moved');
});

test('plan576 G5: every fill on every fixture ends inside x=470 — no exclusions', async () => {
  const fixtures = [ordinary, taxed, withVer, qcShaped, splitReceipt, longName, longMethod, longMethodSettled, overLongMethodSettled, longPaidBy, longPaidByAlone, partial, withPackage, advance, withDueDate];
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

test('plan576 G6: the name-row pill is emerald on settled, amber on partial (user decision 2026-12-06 — moved out of the header)', async () => {
  const settledRun = await imageFills(ordinary);
  const pillTextSettled = fillWith(settledRun.fills, /✓ PAID/);
  assert.ok(pillTextSettled, `no ✓ PAID pill on a settled receipt: ${JSON.stringify(settledRun.fills)}`);
  assert.equal(pillTextSettled.fill, '#ffffff', 'name-row pill text is white');
  const pillSettled = settledRun.roundRects.find((r) => r.h === 26 && r.r === 13);
  assert.ok(pillSettled, `no name-row pill roundRect (h26, r13): ${JSON.stringify(settledRun.roundRects)}`);
  const nameSettled = fillAt(settledRun.fills, 30, 179);
  assert.ok(nameSettled, `no name fill at (30,179): ${JSON.stringify(settledRun.fills)}`);
  assert.equal(pillSettled.x, endX(nameSettled) + 10, 'name-row pill sits snug after the name text (10px gap)');
  assert.equal(pillSettled.y, 159, 'name-row pill is vertically centred on the name row (y159..185)');

  const partialRun = await imageFills(partial);
  const pillTextPartial = fillWith(partialRun.fills, /PARTIAL/);
  assert.ok(pillTextPartial, `no PARTIAL pill on a partial receipt: ${JSON.stringify(partialRun.fills)}`);
  assert.equal(pillTextPartial.text, '⏳ PARTIAL', 'partial name-row pill text');
  const statusPartial = fillWith(partialRun.fills, /Partial payment/);
  assert.ok(statusPartial, `no partial status pill: ${JSON.stringify(partialRun.fills)}`);
  assert.equal(statusPartial.text, '⏳ Partial payment / جزوی ادائیگی', 'partial status pill text');
  assert.equal(statusPartial.fill, '#ffffff', 'partial pill text is white on the amber fill');
  assert.equal(fillWith(partialRun.fills, /Bill Settled/), undefined, 'no settled pill on a partial receipt');
  assert.equal(fillWith(partialRun.fills, /✓ PAID/), undefined, 'no PAID pill on a partial receipt');
});

test('plan576 G6: the PAID pill is gone from the header and sits beside the customer name (user decision 2026-12-06)', async () => {
  // NEGATIVE — no pill fill in the header band (y < 100) on any fixture:
  // the pill moved, it did not just change colour. (The amount-box
  // status pill texts — '✓ Bill Settled / …', '⏳ Partial payment / …' —
  // do not match these patterns, and sit at y299 in any case.)
  const fixtures = [ordinary, taxed, withVer, qcShaped, splitReceipt, longName, longMethod, longMethodSettled, overLongMethodSettled, longPaidBy, longPaidByAlone, partial, withPackage, advance, withDueDate];
  for (const receipt of fixtures) {
    const { fills } = await imageFills(receipt);
    const inHeader = fills.find((f) => /✓ PAID|⏳ PARTIAL/.test(f.text) && f.y < 100);
    assert.equal(inHeader, undefined, `pill fill still in the header band on ${receipt.customerName || receipt.method}: ${JSON.stringify(inHeader)}`);
  }
  // POSITIVE (settled): pill beside the name, emerald.
  const settledRun = await imageFills(ordinary);
  const pillText = fillWith(settledRun.fills, /✓ PAID/);
  assert.ok(pillText, `no ✓ PAID pill on a settled receipt: ${JSON.stringify(settledRun.fills)}`);
  assert.equal(pillText.y, 176, 'pill text baseline is 3px above the name baseline (179)');
  const name = fillAt(settledRun.fills, 30, 179);
  assert.ok(name, `no name fill at (30,179): ${JSON.stringify(settledRun.fills)}`);
  const pill = settledRun.roundRects.find((r) => r.h === 26 && r.r === 13);
  assert.ok(pill, `no name-row pill roundRect (h26, r13): ${JSON.stringify(settledRun.roundRects)}`);
  assert.equal(pill.y, 159, 'pill top is 159 (26px tall, y159..185 on the name row)');
  assert.equal(pill.x, endX(name) + 10, 'pill sits snug after the name text (10px gap)');
  assert.equal(pill.fill, '#10b981', 'settled pill is emerald #10b981');
  // POSITIVE (partial): the amber pill beside the name, no PAID pill.
  const partialRun = await imageFills(partial);
  const partialText = fillWith(partialRun.fills, /⏳ PARTIAL/);
  assert.ok(partialText, `no ⏳ PARTIAL pill on a partial receipt: ${JSON.stringify(partialRun.fills)}`);
  assert.equal(partialText.y, 176, 'partial pill text sits on the name row too');
  const partialPill = partialRun.roundRects.find((r) => r.h === 26 && r.r === 13);
  assert.ok(partialPill, `no partial name-row pill roundRect (h26, r13): ${JSON.stringify(partialRun.roundRects)}`);
  assert.equal(partialPill.fill, '#b7791f', 'partial pill is amber #b7791f');
  assert.equal(fillWith(partialRun.fills, /✓ PAID/), undefined, 'no PAID pill on a partial receipt');
});

test('plan576 G6: a long name clamps before the name-row pill (user decision 2026-12-06)', async () => {
  const settledRun = await imageFills(longName);
  const name = fillAt(settledRun.fills, 30, 179);
  assert.ok(name, `no name fill at (30,179): ${JSON.stringify(settledRun.fills)}`);
  assert.ok(name.text.endsWith('…'), `long name must end with an ellipsis: ${JSON.stringify(name.text)}`);
  const pill = settledRun.roundRects.find((r) => r.h === 26 && r.r === 13);
  assert.ok(pill, `no name-row pill roundRect (h26, r13): ${JSON.stringify(settledRun.roundRects)}`);
  assert.equal(pill.x, endX(name) + 10, 'pill sits right after the clamped name (10px gap, never over the text)');
  assert.ok(pill.x + pill.w <= 470, `pill ends x≈${Math.round(pill.x + pill.w)}, past the edge`);
  // Partial: the wider '⏳ PARTIAL' pill shrinks the clamp further
  // (≈342px under the stub measure) — the name still clamps before it.
  const partialLong = { ...longName, payableRemaining: 500, newTotalDues: 500, newBalanceDue: 500 };
  const partialRun = await imageFills(partialLong);
  const partialName = fillAt(partialRun.fills, 30, 179);
  assert.ok(partialName, `no name fill at (30,179) on a partial long name: ${JSON.stringify(partialRun.fills)}`);
  assert.ok(partialName.text.endsWith('…'), `partial long name must end with an ellipsis: ${JSON.stringify(partialName.text)}`);
  const partialPill = partialRun.roundRects.find((r) => r.h === 26 && r.r === 13);
  assert.ok(partialPill, `no partial name-row pill roundRect (h26, r13): ${JSON.stringify(partialRun.roundRects)}`);
  assert.equal(partialPill.x, endX(partialName) + 10, 'partial pill sits right after the clamped name');
  assert.ok(partialPill.x + partialPill.w <= 470, `partial pill ends x≈${Math.round(partialPill.x + partialPill.w)}, past the edge`);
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

  const plain = await imageFills({ ...ordinary, packageLabel: '' });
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

test('plan576 G7: receipt with a next-due date grows to 1250x2650 with the due row under Date at y153 in a yellow pill with dark text', async () => {
  const { fills, roundRects, width, height } = await imageFills(withDueDate);
  assert.equal(width, 1250, 'canvas stays 1250 wide (500 logical at 2.5x)');
  // Package box (2026-12-05): withDueDate is a 3000 package price,
  // so the Urdu box renders (3 lines, boxH 152) — and the terms box
  // renders below it (8 lines, termsShift 352, 10px gap) — 2.5 ×
  // (546 + 152 + 10 + 352) = 2650. The due row and paid-by sit ABOVE
  // the boxes, so their y-coords do not move.
  assert.equal(height, 2650, 'canvas grows to 2650 with a due date (+24) and the package box (+152) and the terms box (+10 +312)');
  // Chief 2027-01-01 tartib: next due directly under today's Date
  // (y129), right-aligned to the 470 edge, baseline y153.
  const label = fills.find((f) => f.y === 153 && f.text === 'Next due date:');
  assert.ok(label, `no due-date label fill at y153: ${JSON.stringify(fills)}`);
  assert.equal(label.text, 'Next due date:', 'due label text');
  assert.equal(label.fill, '#5b5270', 'due label is the purple-slate');
  assert.equal(label.font, '13px system-ui, -apple-system, sans-serif', 'due label is 13px like the grid labels');
  const date = fillWith(fills, /^05\/01\/2027$/);
  assert.ok(date, `no due date fill: ${JSON.stringify(fills)}`);
  assert.equal(date.y, 153, 'due date sits under today date (y153)');
  // Yellow pill (user decision 2026-12-06): the date was vibrant
  // purple #6d28d9 (Royal Purple redesign — the #1658 blue moved
  // here); the yellow is now the pill bg #fef3c7 with dark text
  // #92400e (6.37:1) — literal yellow text on white is 1.07:1 (pure
  // #FFFF00) to 1.92:1 (#EAB308, the #1658 range), so the pill carries
  // the yellow instead of the text.
  assert.equal(date.fill, '#92400e', 'due date is dark text on the yellow pill (#92400e on #fef3c7, 6.37:1)');
  assert.ok(date.font.startsWith('bold 15px'), `due date is bold 15px: ${date.font}`);
  assert.equal(date.x, label.x + estimateWidth('Next due date:', '13px system-ui, -apple-system, sans-serif') + 8, 'due date sits 8px after the label');
  const pill = roundRects.find((r) => r.fill === '#fef3c7');
  assert.ok(pill, `no yellow pill roundRect behind the due date: ${JSON.stringify(roundRects)}`);
  assert.equal(pill.x, date.x - 6, 'pill starts 6px before the date');
  assert.equal(pill.y, 142, 'pill is 22px tall centred on the 153 baseline (142..164)');
  assert.equal(pill.h, 22, 'pill is 22px tall');
  assert.equal(pill.r, 11, 'pill corners are half its height');
  assert.equal(pill.w, estimateWidth('05/01/2027', date.font) + 12, 'pill hugs the date with 6px padding each side');
  const waiting = fillWith(fills, /⏳/);
  assert.ok(waiting, `no waiting emoji after the due date: ${JSON.stringify(fills)}`);
  assert.equal(waiting.y, 153, 'waiting emoji sits on the due row (y153)');
  assert.equal(waiting.x, date.x + estimateWidth('05/01/2027', date.font) + 6, 'waiting emoji sits 6px after the date, outside the pill');
  const paidBy = fillWith(fills, /Paid by:/);
  assert.ok(paidBy, `no Paid by fill: ${JSON.stringify(fills)}`);
  assert.equal(paidBy.y, 478, 'paid-by shifts to y478 under the due row');
  const footer = fillAt(fills, 30, 1034);
  assert.ok(footer, `no footer fill at (30,1034): ${JSON.stringify(fills)}`);
  // Footer helpline line removed 2026-12-06 (user decision): no
  // helpline fill on the due-date layout either.
  assert.equal(fillWith(fills, /Support \/ Helpline:/), undefined, 'no helpline fill on the due-date receipt — the line is gone, not moved');
});

test('plan576 G7: receipt without a next-due date stays 1250x2590 with no due row', async () => {
  const { height, fills } = await imageFills(ordinary);
  // Package box (2026-12-05): ordinary is a 3000 package price, so
  // the Urdu box renders (3 lines, boxH 152) — and the terms box
  // renders below it (8 lines, termsShift 352, 10px gap) — 2.5 ×
  // (522 + 152 + 10 + 352) = 2590. The due-date rule is unchanged: a
  // bad/null date draws no due row.
  assert.equal(height, 2590, 'canvas stays 2590 without a due date (2.5 × (522 + 152 package box + 10 gap + 352 terms box))');
  assert.equal(fillWith(fills, /Next due date/), undefined, 'no due row without a date');
  assert.equal(fillWith(fills, /⏳/), undefined, 'no waiting emoji without a due date');
  const garbage = await imageFills({ ...ordinary, nextDueDate: 'not-a-date' });
  assert.equal(garbage.height, 2590, 'a garbage due date draws no row and keeps 2590');
  assert.equal(fillWith(garbage.fills, /Next due date/), undefined, 'no due row for a garbage date');
  assert.equal(fillWith(garbage.fills, /⏳/), undefined, 'no waiting emoji for a garbage date');
  const empty = await imageFills({ ...ordinary, nextDueDate: null });
  assert.equal(empty.height, 2590, 'an explicit null due date keeps 2590');
  assert.equal(fillWith(empty.fills, /Next due date/), undefined, 'no due row for a null date');
  assert.equal(fillWith(empty.fills, /⏳/), undefined, 'no waiting emoji for a null date');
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
  const bg = rectFills.find((r) => r.y === 0 && r.h === height / 2.5);
  assert.ok(bg, `no background fillRect: ${JSON.stringify(rectFills)}`);
  assert.equal(bg.fill, '#ffffff', 'background stays white');
  // D7(a) fix-while-here: the background fill used to hardcode 556 —
  // on a 580 canvas the bottom 24px stayed transparent. It now fills
  // canvas.height / 2.5 — the LOGICAL height, because the context is
  // scaled 2.5x (HD sharpness, item 39): fillRect(0, 0, 500,
  // canvas.height) would overshoot the card by 1.5x.
  const due = await imageFills(withDueDate);
  // Package box (2026-12-05): withDueDate is a 3000 package price,
  // so the Urdu box renders (3 lines, boxH 152) — and the terms box
  // renders below it (8 lines, termsShift 352, 10px gap) — 2.5 ×
  // (546 + 152 + 10 + 352) = 2650.
  assert.equal(due.height, 2650, 'due-date canvas is 2650 (2.5 × (546 + 152 package box + 10 gap + 352 terms box))');
  const dueBg = due.rectFills.find((r) => r.y === 0 && r.h === 1060);
  assert.ok(dueBg, `no background fillRect on the 2650 canvas: ${JSON.stringify(due.rectFills)}`);
  assert.equal(dueBg.fill, '#ffffff', 'background stays white on the 2650 canvas');
  assert.equal(dueBg.h, 1060, 'background fill covers the full 1060 logical canvas (not the old hardcoded 556)');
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
  assert.equal(fillAt(fills, 30, 496 + 152 + 10 + 352)?.fill, '#334155', 'footer line is slate #334155 (y496 + 152 package box + 10 gap + 352 terms box)');
  const dueRun = await imageFills(withDueDate);
  const paidBy = fillWith(dueRun.fills, /Paid by:/);
  assert.ok(paidBy, `no Paid by fill: ${JSON.stringify(dueRun.fills)}`);
  assert.equal(paidBy.fill, '#5b5270', 'paid-by is purple-slate #5b5270');
});

/* ---------------- G9 — the Urdu package box (2026-12-05) ---------------- */

// Stub line counts per price (measured with the harness's stub
// measureText — logic checks only; the real-browser line counts come
// from the D9 rendered check, not the stub). At Bold Nastaliq 700 18px
// (2026-12-10) the 3000 message wraps to 3 lines, every other price
// to 4 lines in the 404px text width (it was 3 lines at Naskh 16px/600
// in 416px, 2 at Nastaliq 14px).
const STUB_BOX_LINES = { 1000: 4, 1500: 4, 1600: 4, 2000: 4, 2500: 4, 3000: 3, 3999: 4 };
const boxHeightFor = (lines) => 32 + lines * 40;

// Terms box (receipt-instructions move, 2026-12-05): the terms wrap
// to 8 lines under the stub measure (phrase 4, support label 2,
// number line 1) — termsShift 352, plus the 10px gap, so every canvas
// grows by 362 beyond the package-only height. The Urdu fills now carry
// BOTH boxes, so box-1 assertions must scope by the box-1 y-range — the
// unscoped filter would count the terms lines too.
const STUB_TERMS_LINES = 8; // Chief 2027-01-02: Saad doosra number apni satar
const TERMS_SHIFT = 32 + STUB_TERMS_LINES * 40; // 352
const TERMS_GROWTH = 10 + TERMS_SHIFT; // 362
const box1Urdu = (run, boxTop, lines) => run.fills.filter(
  (f) => f.font.includes('Noto Naskh Arabic') && f.y >= boxTop + 40 && f.y <= boxTop + 40 + (lines - 1) * 40,
);
const termsUrdu = (run, box2Top) => run.fills.filter(
  (f) => f.font.includes('Noto Naskh Arabic') && f.y >= box2Top + 40,
);
// The dedicated number line is a single LTR fill (receipt final
// polish, 2026-12-09): no wrapped terms line ends in digits any more,
// so no line groups to two fills — the grouping below stays as a
// safety net for any future split (R6's digit-run split is superseded
// by design for the support paragraph). Reconstruct the wrapped lines
// by grouping fills on y; a two-fill line's text is the Urdu part +
// ' ' + the digit run (logical order).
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
    const run = await imageFills({ ...ordinary, amount: price, packageLabel: { 1000: '3Mbps / 100GB', 1500: '5Mbps / 150GB', 1600: '3Mbps / 300GB', 2000: '5Mbps / 200GB', 2500: '5Mbps / 500GB', 3000: '15Mbps Unlimited', 3999: '29Mbps Unlimited' }[price] });
    assert.equal(run.height, Math.round(2.5 * (522 + boxH + TERMS_GROWTH)), `canvas grows by the box height (${boxH}) plus the terms growth (${TERMS_GROWTH}), at 2.5x, at PKR ${price}`);
    // Scope to the box-1 y-range: the fills now carry the terms box
    // too (7 more Naskh lines below), so the unscoped filter
    // would count them.
    const urdu = box1Urdu(run, 466, lines);
    assert.equal(urdu.length, lines, `PKR ${price} wraps to ${lines} lines under the stub measure`);
    // The box carries the SAME message the modal shows — imported
    // from package-success-message.js, never re-typed here.
    assert.equal(urdu.map((f) => f.text).join(' '), message,
      `PKR ${price} box text is the exact packageSuccessMessage (joined lines must reproduce it whole — no truncation)`);
    assert.equal(packageSuccessMessage(price), message, 'the generator and the modal read the same function');
    for (const f of urdu) {
      assert.equal(f.fill, '#111827', `PKR ${price} box text is near-black #111827 on the white box (HD sharpness, item 39, D3)`);
      assert.ok(endX(f) === 452, `PKR ${price} box line is right-aligned to x=452, ends x≈${Math.round(endX(f))}`);
    }
    const box = run.roundRects.find((r) => r.y === 466 && r.h === boxH);
    assert.ok(box, `no package box roundRect (30,466,440,${boxH},8) at PKR ${price}: ${JSON.stringify(run.roundRects)}`);
    assert.deepEqual(box, { x: 30, y: 466, w: 440, h: boxH, r: 8, fill: '#ffffff', stroke: '#ddd6fe' },
      `PKR ${price} box is white #ffffff with the package badge's border #ddd6fe (HD sharpness, item 39, D3)`);
    const accent = run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === 474);
    assert.ok(accent, `no package-box accent bar fillRect at PKR ${price}: ${JSON.stringify(run.rectFills)}`);
    assert.deepEqual(accent, { x: 467, y: 474, w: 3, h: boxH - 16, fill: '#6d28d9' },
      `PKR ${price} accent bar is the RTL border-right: 3px #6d28d9, flush with the box edge, inset by the corner radius`);
    // First line baseline is boxTop + 40, then +40 per line.
    assert.equal(urdu[0].y, 466 + 40, `PKR ${price} first box line sits at boxTop + 40`);
    assert.equal(urdu[urdu.length - 1].y, 466 + 40 + (lines - 1) * 40, `PKR ${price} last box line sits at boxTop + 40 + 40×(lines−1)`);
  }
});

test('plan576 G9: no package box on a non-package amount — only the terms box grows the canvas', async () => {
  for (const amount of [2001, 999, 6000, 47988]) {
    const run = await imageFills({ ...ordinary, amount, packageLabel: '' });
    // Terms box (2026-12-05): ALWAYS drawn, so a non-package canvas
    // is 2.5 × (522 + 10 + 352) = 2210 now — the old 522 belongs to
    // no receipt.
    assert.equal(run.height, Math.round(2.5 * (522 + TERMS_GROWTH)), `no package box at PKR ${amount}: canvas is 2.5 × (522 + the terms growth (${TERMS_GROWTH}))`);
    assert.equal(run.fills.length, 16 + STUB_TERMS_LINES, `no package box at PKR ${amount}: 16 fills + the terms box's 8 fills (8 lines, one fill each — the settled grid lost its 2 balance fills, receipt final polish 2026-12-09)`);
    assert.equal(run.fills.filter((f) => f.font.includes('Noto Naskh Arabic')).length, STUB_TERMS_LINES,
      `no package box at PKR ${amount}: the only Urdu fills are the terms box's 7 (8 lines, one fill each)`);
    // The terms box IS a lavender roundRect (at y=476) with a #6d28d9
    // accent (at y=484) — so the absence pins must scope to the
    // PACKAGE box's geometry (roundRect at y=466, accent at y=474),
    // not to the colours.
    assert.equal(run.roundRects.find((r) => r.y === 466), undefined,
      `no package box roundRect at PKR ${amount}`);
    assert.equal(run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === 474), undefined,
      `no package-box accent bar at PKR ${amount}`);
    assert.equal(fillWith(run.fills, /Support \/ Helpline:/), undefined,
      `no package box at PKR ${amount}: no helpline fill — the line is gone, not moved`);
  }
});

test('plan576 G9: the box top follows the due row (466+dueShift) and the footer shifts under it', async () => {
  const run = await imageFills(withDueDate);
  // withDueDate is a 3000 package price with a due date: boxH 152,
  // box top 466 + 24 = 490, canvas 2.5 × (546 + 152 + 10 + 352) =
  // 2650.
  assert.equal(run.height, 2650, 'canvas is 2650 with due date + package box + terms box');
  const urdu = box1Urdu(run, 490, 3);
  assert.equal(urdu.length, 3, '3000 message wraps to 3 lines with a due date too');
  assert.equal(urdu[0].y, 490 + 40, 'first box line sits at boxTop + 40 under the due row');
  const box = run.roundRects.find((r) => r.y === 490 && r.h === 152);
  assert.ok(box, `no package box roundRect (30,490,440,152,8): ${JSON.stringify(run.roundRects)}`);
  const accent = run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === 498);
  assert.ok(accent, `no package-box accent bar: ${JSON.stringify(run.rectFills)}`);
  assert.deepEqual(accent, { x: 467, y: 498, w: 3, h: 136, fill: '#6d28d9' }, 'accent bar follows the box under the due row');
});

test('plan576 G9: split parity — a split totalling a package price gets the box, any other total does not', async () => {
  // The image shape the call site builds: amount = totalReceived.
  const split3000 = {
    ...splitReceipt,
    packageLabel: '15Mbps Unlimited',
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
  assert.equal(hit.height, Math.round(2.5 * (522 + 152 + TERMS_GROWTH)), 'split totalling 3000 grows by the 3-line box (152) plus the terms growth (362), at 2.5x');
  const urdu = box1Urdu(hit, 466, 3);
  assert.equal(urdu.length, 3, 'split totalling 3000 shows the 3000 message');
  assert.equal(urdu.map((f) => f.text).join(' '), packageSuccessMessage(3000),
    'split box text is the exact 3000 message (the modal\'s applyPackageSuccessMessage is gone — the image derives the same message from the same sum)');
  const miss = await imageFills({ ...splitReceipt, packageLabel: '' });
  assert.equal(miss.height, Math.round(2.5 * (522 + TERMS_GROWTH)), 'split totalling 6000 is 2.5 × (522 + the terms growth) — no package box');
  assert.equal(miss.fills.filter((f) => f.font.includes('Noto Naskh Arabic')).length, STUB_TERMS_LINES,
    'only the terms fills render on a split totalling a non-package price (7 fills for 8 lines, one fill each)');
});

test('plan576 G9: the generator still resolves a blob when the fake document has no fonts object', async () => {
  // This test passes { noFonts: true } — the harness document is
  // { createElement: () => canvas } — no `fonts`, no `head`. An
  // unguarded document.fonts.load call would reject the generator
  // promise and fail this test; the guard + try/catch keep the box
  // drawing on the fallback stack.
  const run = await imageFills(ordinary, { noFonts: true });
  assert.ok(run.blob, 'blob resolves without a fonts object');
  assert.equal(run.blob.type, 'image/png', 'blob is a PNG');
  const urdu = box1Urdu(run, 466, 3);
  assert.equal(urdu.length, 3, 'the package box still draws (fallback stack) when the font cannot be awaited');
  assert.equal(termsLines(run, 466 + 152 + 10).length, STUB_TERMS_LINES, 'the terms box still draws (fallback stack) when the font cannot be awaited');
  assert.equal(termsUrdu(run, 466 + 152 + 10).length, STUB_TERMS_LINES, 'the terms box draws 7 fills for 8 lines (one fill each — the number line is its own fill, no split)');
});

/* ---------------- G10 — the terms box (receipt-instructions move, 2026-12-05) ---------------- */

test('plan576 G10: the terms box renders on EVERY fixture — package or not, split or not, partial or not', async () => {
  const fixtures = [ordinary, taxed, withVer, qcShaped, splitReceipt, longName, longMethod, longMethodSettled, overLongMethodSettled, longPaidBy, longPaidByAlone, partial, withPackage, advance, withDueDate];
  for (const receipt of fixtures) {
    const dueShift = receipt.nextDueDate && receipt.nextDueDate === '2027-01-05' ? 24 : 0;
    const packageLines = receipt.packageLabel === '15Mbps Unlimited' ? STUB_BOX_LINES[3000] : 0;
    const packageShift = packageLines ? boxHeightFor(packageLines) : 0;
    const box2Top = 466 + dueShift + packageShift + 10;
    const run = await imageFills(receipt);
    assert.equal(run.height, Math.round(2.5 * (522 + dueShift + packageShift + TERMS_GROWTH)),
      `canvas height on ${receipt.customerName || receipt.method} (PKR ${receipt.amount})`);
    const terms = termsLines(run, box2Top);
    assert.equal(terms.length, STUB_TERMS_LINES,
      `terms box must carry ${STUB_TERMS_LINES} wrapped lines on ${receipt.customerName || receipt.method} (PKR ${receipt.amount}): ${JSON.stringify(terms.map((l) => l.text))}`);
    const box = run.roundRects.find((r) => r.y === box2Top && r.h === TERMS_SHIFT);
    assert.ok(box, `no terms box roundRect (30,${box2Top},440,${TERMS_SHIFT},8) on PKR ${receipt.amount}: ${JSON.stringify(run.roundRects)}`);
    assert.deepEqual(box, { x: 30, y: box2Top, w: 440, h: TERMS_SHIFT, r: 8, fill: '#ffffff', stroke: '#ddd6fe' },
      `terms box is white #ffffff with the badge's border #ddd6fe on PKR ${receipt.amount} (HD sharpness, item 39, D3)`);
    const accent = run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === box2Top + 8);
    assert.ok(accent, `no terms-box accent bar on PKR ${receipt.amount}: ${JSON.stringify(run.rectFills)}`);
    assert.deepEqual(accent, { x: 467, y: box2Top + 8, w: 3, h: TERMS_SHIFT - 16, fill: '#6d28d9' },
      `terms accent bar is the RTL border-right on PKR ${receipt.amount}`);
  }
});

test('plan576 G10: the terms box on a package receipt — geometry, text and right-alignment (ordinary, 3000)', async () => {
  const run = await imageFills(ordinary);
  // Package box 466..618 (boxH 152), 10px gap, terms box 628..940.
  const box2Top = 466 + 152 + 10;
  const box = run.roundRects.find((r) => r.y === box2Top && r.h === TERMS_SHIFT);
  assert.ok(box, `no terms box roundRect (30,628,440,352,8): ${JSON.stringify(run.roundRects)}`);
  assert.deepEqual(box, { x: 30, y: 628, w: 440, h: 352, r: 8, fill: '#ffffff', stroke: '#ddd6fe' }, 'terms box is 440 wide with 8px corners, white #ffffff / border #ddd6fe');
  const accent = run.rectFills.find((r) => r.fill === '#6d28d9' && r.y === box2Top + 8);
  assert.deepEqual(accent, { x: 467, y: 636, w: 3, h: 336, fill: '#6d28d9' }, 'terms accent bar is 3px #6d28d9, flush with the box edge, inset by the corner radius');
  const terms = termsLines(run, box2Top);
  assert.equal(terms.length, 8, 'terms wrap to 8 lines under the stub measure');
  assert.equal(terms[0].y, box2Top + 40, 'first terms line sits at boxTop + 40');
  assert.equal(terms[7].y, box2Top + 40 + 7 * 40, 'last terms line sits at boxTop + 40 + 40×7');
  for (const line of terms) {
    // Receipt final polish (2026-12-09): the dedicated number line is
    // bold purple #4c1d95, not near-black — every other terms line
    // stays #111827. The number line is the last line, a single fill.
    const isNumberLine = line.text.startsWith('📞');
    for (const f of line.fills) {
      assert.equal(f.fill, isNumberLine ? '#4c1d95' : '#111827', isNumberLine ? 'number line is bold purple #4c1d95 on the white box' : 'terms text is near-black #111827 on the white box (HD sharpness, item 39, D3)');
      // Bold Nastaliq (2026-12-10): every terms line draws Nastaliq-first
      // 700 18px — EXCEPT the number line, which sets Naskh 600 16px
      // explicitly (digits + emoji must not render in Nastaliq).
      assert.equal(f.font, isNumberLine
        ? '600 16px "Noto Naskh Arabic", "Noto Nastaliq Urdu", serif'
        : '700 18px "Noto Nastaliq Urdu", "Noto Naskh Arabic", serif',
        `terms line font must be ${isNumberLine ? 'Naskh 600 16px (number line)' : 'Bold Nastaliq 700 18px'}: ${f.font}`);
    }
    // The line's right edge is x=452: a single-fill line ends there.
    const urduFill = line.fills.find((f) => !NUM_RUN.test(f.text)) || line.fills[0];
    assert.ok(endX(urduFill) === 452, `terms line is right-aligned to x=452, ends x≈${Math.round(endX(urduFill))}`);
    if (isNumberLine) {
      assert.equal(line.fills.length, 1, 'number line is a single fill, never wrapped or split');
      assert.ok([box2Top + 40 + 6 * 40, box2Top + 40 + 7 * 40].includes(line.y), 'number lines sit on the last two terms rows');
      assert.equal(line.fills[0].font, '600 16px "Noto Naskh Arabic", "Noto Nastaliq Urdu", serif', `number line is Naskh 600 16px: ${line.fills[0].font}`);
    }
  }
  // The text is the two receiptTermsNoteText() paragraphs, imported
  // from receipt-terms.js — never re-typed here.
  assert.equal(terms.slice(0, 4).map((l) => l.text).join(' '), RECEIPT_TERMS_PHRASE, 'first 4 terms lines are the exact terms phrase');
  assert.equal(terms.slice(4).map((l) => l.text).join(' ').replaceAll('📞 💬 ', ''), RECEIPT_SUPPORT_LINE.replace('\n', ' '), 'last 4 terms lines are the exact support line (label lines + dedicated number line — the emoji prefix is stripped before comparing)');
  assert.equal(receiptTermsNoteText(), `${RECEIPT_TERMS_PHRASE}\n${RECEIPT_SUPPORT_LINE}`, 'the generator and the printed receipt read the same function');
  const footer = fillAt(run.fills, 30, 1010);
  assert.ok(footer, `no footer fill at (30,1010): ${JSON.stringify(run.fills)}`);
  assert.equal(footer.text, 'Shahdara ISP Billing & NOC Operations · Computer generated receipt · Shukriya! ❤', 'footer carries the Shukriya sign-off (receipt final polish 2026-12-09)');
  assert.equal(fillWith(run.fills, /Support \/ Helpline:/), undefined, 'no helpline fill on the package receipt — the line is gone, not moved');
});

test('plan576 G10: the Urdu-box fills draw RTL + textAlign left, the digit run LTR (colon fix, 2026-12-06)', async () => {
  const run = await imageFills(ordinary);
  // Both Urdu boxes draw through drawUrduBoxLine — EXCEPT the dedicated
  // number line (final polish, 2026-12-09): emoji + the derived support
  // number on its own line below the label, drawn as one LTR fillText
  // with x-math right-alignment. It carries the Naskh 600 16px font
  // set explicitly (the box font is Bold Nastaliq now), so the filter
  // below catches it too — and it is the one Nastaliq-stack fill that
  // must draw LTR.
  const urdu = run.fills.filter((f) => f.font.includes('Noto Nastaliq Urdu'));
  assert.ok(urdu.length > 0, 'no Nastaliq fills in the image');
  for (const f of urdu) {
    if (!NUM_RUN.test(f.text) && /\d/.test(f.text)) {
      // Dedicated number line: a full number renders reversed under
      // 'rtl' (Dec-6 probe), so it must draw 'ltr'; textAlign 'start'
      // is correct for it (the x is computed from the width, not from
      // the align). It is NOT an Urdu fill, so the rtl/textAlign-left
      // assertions below do not apply to it.
      assert.equal(f.direction, 'ltr', `dedicated number line draws LTR: ${JSON.stringify(f)}`);
      continue;
    }
    // textAlign 'left' is part of the fix, not just the direction: with
    // the default 'start', an RTL direction would extend the text LEFT
    // from x and shift every line by its own width — the stub records
    // the x passed, not where the glyphs land, so only the rendered
    // check (D4) guards the real anchor; the unit test guards the state.
    assert.equal(f.textAlign, 'left', `Urdu fill must draw with textAlign 'left': ${JSON.stringify(f)}`);
    if (NUM_RUN.test(f.text)) {
      // A digit run that shares its y with an Urdu fill is the split
      // branch's number fill — it must draw LTR. A digit run ALONE on
      // its y is a digits-only wrapped line (early-return branch): the
      // real-browser probe (CDP, Chrome 158, real Nastaliq) shows a
      // digits-only string renders in correct LTR order under 'rtl'
      // too, so 'rtl' there is correct and unchanged.
      const sharesY = urdu.some((g) => g !== f && g.y === f.y && !NUM_RUN.test(g.text));
      if (sharesY) {
        assert.equal(f.direction, 'ltr', `digit run draws LTR: ${JSON.stringify(f)}`);
      }
    } else {
      // NEGATIVE: no Urdu fill is ever drawn with the ambient LTR
      // direction — the function always sets 'rtl' explicitly.
      assert.equal(f.direction, 'rtl', `Urdu fill must draw with direction 'rtl': ${JSON.stringify(f)}`);
    }
  }
  // The support label line ends with ':' — the colon that flipped to
  // the line's start under the ambient LTR direction. It draws RTL so
  // the colon stays after the label.
  const colonFill = urdu.find((f) => f.text.endsWith(':'));
  assert.ok(colonFill, 'no Urdu fill ends with the support colon');
  assert.equal(colonFill.direction, 'rtl', 'the colon line draws RTL so the colon stays after the label');
  assert.equal(colonFill.textAlign, 'left', 'the colon line draws textAlign left so the line still ends at x=452');
});

test('plan576 G10: the terms box on a non-package receipt — 10px below paid-by, footer under it (advance, 47988)', async () => {
  const run = await imageFills(advance);
  // No package box: terms box top is 466 + 0 + 10 = 476.
  const box2Top = 476;
  assert.equal(run.height, 2210, 'canvas is 2210 with the terms box alone (2.5 × (522 + 10 + 352))');
  const box = run.roundRects.find((r) => r.y === box2Top && r.h === TERMS_SHIFT);
  assert.ok(box, `no terms box roundRect (30,476,440,352,8): ${JSON.stringify(run.roundRects)}`);
  const terms = termsLines(run, box2Top);
  assert.equal(terms.length, 8, 'terms wrap to 8 lines with no package box too');
  assert.equal(terms[0].y, box2Top + 40, 'first terms line sits at boxTop + 40');
  assert.equal(fillAt(run.fills, 30, 858)?.text, 'Shahdara ISP Billing & NOC Operations · Computer generated receipt · Shukriya! ❤', 'footer sits at y496 + 10 gap + 352 terms box');
  assert.equal(fillWith(run.fills, /Support \/ Helpline:/), undefined, 'no helpline fill on the terms-box-only receipt — the line is gone, not moved');
});

test('plan576 G10: the terms box follows the due row + package box (withDueDate, 3000)', async () => {
  const run = await imageFills(withDueDate);
  // Due row 454 · paid-by 478 · package box 490..642 · 10px gap ·
  // terms box 652..964 · divider 964 · footer 994.
  const box2Top = 466 + 24 + 152 + 10;
  assert.equal(run.height, 2650, 'canvas is 2650 with due date + package box + terms box');
  const box = run.roundRects.find((r) => r.y === box2Top && r.h === TERMS_SHIFT);
  assert.ok(box, `no terms box roundRect (30,652,440,352,8): ${JSON.stringify(run.roundRects)}`);
  const terms = termsLines(run, box2Top);
  assert.equal(terms.length, 8, 'terms wrap to 8 lines under the due row too');
  assert.equal(terms[0].y, box2Top + 40, 'first terms line sits at boxTop + 40 under the due row');
  assert.equal(fillAt(run.fills, 30, 1034)?.text, 'Shahdara ISP Billing & NOC Operations · Computer generated receipt · Shukriya! ❤', 'footer sits at y496 + 24 due + 152 package box + 10 gap + 352 terms box');
  assert.equal(fillWith(run.fills, /Support \/ Helpline:/), undefined, 'no helpline fill on the due-date + package + terms receipt — the line is gone, not moved');
});

test('plan576 G10: a split totalling a non-package price gets the terms box but no package box', async () => {
  const run = await imageFills(splitReceipt);
  assert.equal(run.height, 2210, 'split totalling 6000 is 2.5 × (522 + the terms growth) — no package box');
  assert.equal(run.roundRects.find((r) => r.y === 466), undefined, 'no package box roundRect on a split totalling 6000');
  const box = run.roundRects.find((r) => r.y === 476 && r.h === TERMS_SHIFT);
  assert.ok(box, `no terms box roundRect (30,476,440,352,8) on the split: ${JSON.stringify(run.roundRects)}`);
  assert.equal(termsLines(run, 476).length, 8, 'terms wrap to 8 lines on the split too');
});

test('plan576 G10: the terms wrap is per-paragraph — the support line never merges into the phrase', async () => {
  const run = await imageFills(ordinary);
  const terms = termsLines(run, 586);
  assert.equal(terms.length, 8, 'terms wrap to 8 lines under the stub measure');
  // The phrase's four lines join to the phrase exactly — no word
  // from the support line leaks in — and the support label's two
  // lines plus the dedicated number line join to the support line
  // exactly (the emoji prefix is stripped before comparing).
  assert.equal(terms.slice(0, 4).map((l) => l.text).join(' '), RECEIPT_TERMS_PHRASE, 'phrase lines reproduce the phrase whole');
  assert.equal(terms.slice(4).map((l) => l.text).join(' ').replaceAll('📞 💬 ', ''), RECEIPT_SUPPORT_LINE.replace('\n', ' '), 'support lines reproduce the support line whole');
  // Stub wrap of the support label (user-dictated wording 2026-12-06,
  // Bold Nastaliq 700 18px stub measure): the break falls before
  // 'رابطہ کریں:' — the full label is ~528px at the stub measure, over
  // the 404px wrap width — so line 1 ends at 'سعد سے' and line 2 is
  // 'رابطہ کریں:' together; the number rides its OWN line (receipt
  // final polish 2026-12-09), never wrapped, so the digit run can
  // never split across lines.
  assert.ok(terms[4].text.endsWith('سعد سے'), `support label wraps before رابطہ کریں: under the stub: ${JSON.stringify(terms[4].text)}`);
  assert.equal(terms[5].text, 'رابطہ کریں:', 'support label\'s last stub line is رابطہ کریں: together');
  assert.equal(terms[6].text, '📞 💬 +92 341 5277081', 'support number rides its own line with the call + chat emoji before it');
  // The number line is a dedicated LTR fill — one fill at its own y,
  // bold purple #4c1d95 — so the canvas never reverses the run and
  // the colon stays attached to the label. The first support line has
  // no digit run, so it draws as one fill; the label's last line draws
  // as one fill too (no split any more — R6 is superseded by design).
  assert.equal(terms[4].fills.length, 1, 'support line without a digit run draws as one fill (Urdu part only)');
  assert.equal(terms[4].fills.find((f) => NUM_RUN.test(f.text)), undefined, 'no digit-run fill on the support line\'s first stub line');
  assert.equal(terms[5].fills.length, 1, 'support label\'s last line draws as one fill (no digit run rides it any more)');
  assert.equal(terms[5].fills.find((f) => NUM_RUN.test(f.text)), undefined, 'no digit-run fill on the support label\'s last stub line');
  assert.equal(terms[6].fills.length, 1, 'support number line draws as one fill (emoji + number, never wrapped or split)');
  assert.equal(terms[6].fills[0].fill, '#4c1d95', 'support number line is bold purple #4c1d95');
  // The real-browser wrap comes from the D9 rendered check — and the
  // digit run's order on the image is eyeballed there (R6), not
  // unit-asserted here: the stub measure does no bidi.
});

/* ---------------- G11 — HD sharpness (2026-12-08, item 39) ---------------- */

// D1–D4: Bold Nastaliq 700 18px in both Urdu boxes (2026-12-10 —
// reverses the Naskh 16px/600 D1 of HD sharpness, item 39), 2.5x
// canvas, white boxes with near-black text, slate footer at 500 10px
// (receipt final polish 2026-12-09 — the ' · Shukriya! ❤' append
// measured past the G5 x=470 cap at 12px and 11px under the stub;
// 10px fits. D4's 12px fallback stood until the footer gained the
// sign-off). The support number line stays Naskh 600 16px, set
// explicitly (D6) — digits + emoji must not render in Nastaliq.
// The VER strip keeps its lavender #faf5ff — the white-fill rule
// scopes to the two Urdu boxes only, never to the whole canvas.

test('plan576 G11: the canvas is 2.5x — 1250 wide, one ctx.scale(2.5, 2.5)', async () => {
  const run = await imageFills(ordinary);
  assert.equal(run.width, 1250, 'canvas is 1250 wide: 500 logical at 2.5x');
  assert.equal(run.height, 2590, 'canvas is 2590 tall: 2.5 × 996 logical (footer helpline line removed 2026-12-06 — base 556 → 534 → 522)');
  assert.deepEqual(run.scales, [[2.5, 2.5]], 'exactly one scale call, (2.5, 2.5)');
  const nonPkg = await imageFills({ ...ordinary, amount: 2001, packageLabel: '' });
  assert.equal(nonPkg.width, 1250, 'non-package canvas is 1250 wide too');
  assert.equal(nonPkg.height, 2210, 'non-package canvas is 2210 tall: 2.5 × 844 logical (footer helpline line removed 2026-12-06 — base 556 → 534 → 522)');
  assert.deepEqual(nonPkg.scales, [[2.5, 2.5]], 'exactly one scale call on the non-package canvas too');
});

test('plan576 G11: both Urdu boxes draw in Bold Nastaliq 700 18px and load it before drawing', async () => {
  const run = await imageFills(ordinary);
  const box1 = box1Urdu(run, 466, 3);
  const box2 = termsUrdu(run, 628);
  assert.equal(box1.length, 3, 'package box has 3 Urdu fills');
  assert.equal(box2.length, 8, 'terms box has 8 Urdu fills (8 lines, one fill each — the number line is its own fill)');
  // Every Urdu-box fill draws Bold Nastaliq 700 18px — EXCEPT the
  // dedicated number line, which sets Naskh 600 16px explicitly.
  const numberFills = box2.filter((f) => f.text.startsWith('📞')); const numberFill = numberFills[0];
  assert.ok(numberFill, 'the number line fill is present in the terms box');
  assert.equal(numberFill.font, '600 16px "Noto Naskh Arabic", "Noto Nastaliq Urdu", serif',
    `number line is Naskh 600 16px, not Bold Nastaliq: ${numberFill.font}`);
  for (const f of [...box1, ...box2].filter((g) => !numberFills.includes(g))) {
    assert.equal(f.font, '700 18px "Noto Nastaliq Urdu", "Noto Naskh Arabic", serif',
      `Urdu box text is Bold Nastaliq 700 18px, not Naskh 16px/600: ${f.font}`);
  }
  // The generator awaits document.fonts.load for BOTH Urdu texts
  // before drawing them — a box drawn before the load completes
  // would be permanently Naskh on the real device.
  assert.deepEqual(run.fontLoads.map((l) => l.font),
    ['700 18px "Noto Nastaliq Urdu"', '700 18px "Noto Nastaliq Urdu"'],
    'both Urdu texts are loaded as 700 18px Noto Nastaliq Urdu');
  assert.equal(run.fontLoads[0].text, packageSuccessMessage(3000), 'the package load is the exact package message');
  assert.equal(run.fontLoads[1].text, receiptTermsNoteText(), 'the terms load is the exact terms text');
});

test('plan576 G11: both Urdu boxes are white with near-black text and the kept purple border/accent', async () => {
  const run = await imageFills(ordinary);
  const box1 = run.roundRects.find((r) => r.y === 466 && r.h === 152);
  assert.deepEqual(box1, { x: 30, y: 466, w: 440, h: 152, r: 8, fill: '#ffffff', stroke: '#ddd6fe' },
    'package box is white #ffffff with the kept #ddd6fe border');
  const box2 = run.roundRects.find((r) => r.y === 628 && r.h === 352);
  assert.deepEqual(box2, { x: 30, y: 628, w: 440, h: 352, r: 8, fill: '#ffffff', stroke: '#ddd6fe' },
    'terms box is white #ffffff with the kept #ddd6fe border');
  // Receipt final polish (2026-12-09): the dedicated number line is
  // bold purple #4c1d95, not near-black — every other Urdu-box fill
  // stays #111827.
  const urduFills = [...box1Urdu(run, 466, 3), ...termsUrdu(run, 628)];
  const numberFills = urduFills.filter((f) => f.text.startsWith('📞')); const numberFill = numberFills[0];
  assert.ok(numberFill, 'the number line fill is present in the terms box');
  assert.equal(numberFill.fill, '#4c1d95', 'number line is bold purple #4c1d95');
  for (const f of urduFills.filter((f) => !numberFills.includes(f))) {
    assert.equal(f.fill, '#111827', 'Urdu box text is near-black #111827');
  }
  // The purple accent bar is KEPT (D3): only the fill and the text
  // change, never the border or the accent.
  const accents = run.rectFills.filter((r) => r.fill === '#6d28d9');
  assert.equal(accents.length, 2, 'two #6d28d9 accent bars (package + terms)');
  assert.deepEqual(accents.map((a) => a.h), [136, 336], 'accent bars are box height − 16');
});

test('plan576 G11: the footer is slate #334155 at 500 10px (final polish — Shukriya append)', async () => {
  const run = await imageFills(ordinary);
  const footer = fillAt(run.fills, 30, 1010);
  assert.ok(footer, `no footer fill at (30,1010): ${JSON.stringify(run.fills)}`);
  assert.equal(footer.fill, '#334155', 'footer line is slate #334155 (D4, replaces #5b5270)');
  assert.equal(footer.font, '500 10px system-ui, -apple-system, sans-serif', 'footer is 500 10px (receipt final polish 2026-12-09 — the Shukriya append measured past the G5 x=470 cap at 12px and 11px under the stub; 10px fits)');
  assert.equal(footer.text, 'Shahdara ISP Billing & NOC Operations · Computer generated receipt · Shukriya! ❤', 'footer carries the Shukriya sign-off');
  // Footer helpline line REMOVED 2026-12-06 (user decision): the
  // second footer line is gone, so there is no helpline fill to
  // pin — the negative assertion below replaces the old uniform-
  // footer pins (fill + font were asserted on both lines).
  assert.equal(fillWith(run.fills, /Support \/ Helpline:/), undefined, 'no helpline fill — the line is gone, not moved');
});

test('plan576 G11: NEGATIVE — no Urdu-box fill is Naskh-first except the number line, no Urdu box is lavender', async () => {
  const run = await imageFills(ordinary);
  const oldFont = '14px "Noto Nastaliq Urdu", "Noto Naskh Arabic", serif';
  const numberFont = '600 16px "Noto Naskh Arabic", "Noto Nastaliq Urdu", serif';
  for (const f of [...box1Urdu(run, 466, 3), ...termsUrdu(run, 628)]) {
    assert.notEqual(f.font, oldFont, 'no Urdu-box fill uses the old 14px Nastaliq-first stack');
    if (f.text.startsWith('📞')) {
      // The dedicated number line is the ONE Naskh-first fill by
      // design (D6: digits + emoji must not render in Nastaliq).
      assert.equal(f.font, numberFont, `number line must be Naskh 600 16px: ${f.font}`);
    } else {
      assert.ok(f.font.startsWith('700 18px "Noto Nastaliq Urdu"'), `Urdu-box fill must be Nastaliq-first: ${f.font}`);
    }
  }
  // The two Urdu boxes are white — the lavender #faf5ff survives
  // ONLY in the VER strip (a different box, untouched by D3).
  for (const r of run.roundRects) {
    if (r.y === 466 || r.y === 628) {
      assert.notEqual(r.fill, '#faf5ff', `Urdu box at y=${r.y} must not be lavender #faf5ff`);
    }
  }
  const strip = run.roundRects.find((r) => r.y === 394 && r.h === 38);
  assert.ok(strip, `no VER strip roundRect: ${JSON.stringify(run.roundRects)}`);
  assert.equal(strip.fill, '#faf5ff', 'the VER strip keeps its lavender #faf5ff (D3 touches the Urdu boxes only)');
});
