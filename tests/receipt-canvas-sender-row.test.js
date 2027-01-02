// Receipt sender name on the canvas share image.
//
// The canvas image (generateReceiptImageBlob) draws a Sender row
// directly under the customer name (Chief 2027-01-01) when the
// receipt carries a
// sender label (buildPaymentReceipt's senderLabel, read back from
// the stored payment's senderTitle/senderDigits). When the label is
// absent the image grows nothing and every row keeps its exact y —
// receipts without sender metadata stay byte-identical (the
// receipt.js senderLabel invariant).
//
// Fixtures are pattern-FAKE only: 'Hamza · Account last 4 digit: 3310' is the repo's
// established fake sender pattern; the Urdu-script sender is a
// made-up name; the phone is the plan576 fake 03012345678. Never
// put real names, TIDs, VERs or receipt numbers here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateReceiptImageBlob } from '../nav-quick-collect.js';

// --- Fake document + recording canvas (plan576 harness) ---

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
  const ctx = {
    fillStyle: '', strokeStyle: '', font: '',
    fillText: (text, x, y) => fills.push({ text: String(text), x, y, font: ctx.font, fill: ctx.fillStyle }),
    fillRect: () => {},
    strokeRect: () => {}, beginPath: () => {},
    moveTo: () => {}, lineTo: () => {}, stroke: () => {}, fill: () => {},
    roundRect: (x, y, w, h, r) => roundRects.push({ x, y, w, h, r, fill: ctx.fillStyle, stroke: ctx.strokeStyle }),
    setLineDash: () => {},
    measureText: (t) => ({ width: estimateWidth(t, ctx.font) }),
    createLinearGradient: (x0, y0, x1, y1) => {
      const g = { x0, y0, x1, y1, stops: [], addColorStop: (offset, color) => g.stops.push([offset, color]) };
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
    return { blob, fills, roundRects, width: canvas.width, height: canvas.height };
  } finally {
    globalThis.document = origDocument;
  }
}

const endX = (f) => f.x + estimateWidth(f.text, f.font);
const fillAt = (fills, x, y) => fills.find((f) => f.x === x && f.y === y);

// --- Fixtures (synthetic data only) ---

const ordinary = {
  id: 'receipt-sender', receiptNumber: 'RCPT-SENDER-202612-01',
  paymentId: 'pay-sender-001',
  customerName: 'Synthetic Customer', customerNumber: 42,
  date: '2026-12-08', month: '2026-12', method: 'Cash',
  area: 'Charyaa', phone: '03012345678', amount: 3000, packageLabel: '15Mbps Unlimited',
  payableRemaining: 0, newTotalDues: 0, newBalanceDue: 0,
};
// The repo's established fake sender pattern (prep D7).
const withSender = { ...ordinary, senderLabel: 'Hamza · Account last 4 digit: 3310' };
const withUrduSender = { ...ordinary, senderLabel: 'حسن رضا · Account last 4 digit: 4455' };
const withSenderAndDue = { ...withSender, nextDueDate: '2026-12-05' };
const withSenderDuePaidBy = { ...withSenderAndDue, paidBy: 'Synthetic Customer' };
const splitWithSender = {
  ...withSender,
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
const longSender = {
  ...ordinary,
  senderLabel: 'Muhammad Ahmed Raza Khan Sherwani With A Very Long Name · Account last 4 digit: 9876',
};

test('receipt canvas sender row: Sender row draws directly under the customer name when senderLabel is set', async () => {
  const { fills, height, width } = await imageFills(withSender);
  assert.equal(width, 1250, 'canvas is 1250 wide (500 logical at 2.5x, HD sharpness item 39)');
  // Bilingual label (no receiptLang threaded), 13px slate, at
  // (30,203) — directly under the customer name at y179 (Chief
  // 2027-01-01 tartib).
  const label = fillAt(fills, 30, 203);
  assert.ok(label, `no sender label fill at (30,203): ${JSON.stringify(fills)}`);
  assert.equal(label.text, 'Sender / بھیجنے والا:', 'sender label is the bilingual L.sender with a colon (receipt final polish 2026-12-09 — canvas-only; the dictionary stays colon-free so the draft does not double-colon)');
  assert.equal(label.fill, '#5b5270', 'sender label is purple-slate #5b5270');
  assert.ok(/12px/.test(label.font), 'sender label is 12px (plain-words line fits one row)');
  // Value verbatim, bold 15px grid purple, right after the label.
  const value = fills.find((f) => f.y === 203 && f.text === 'Hamza · Account last 4 digit: 3310');
  assert.ok(value, `no sender value fill at y203: ${JSON.stringify(fills)}`);
  assert.ok(/bold 13px/.test(value.font), 'sender value is bold 13px');
  assert.equal(value.fill, '#4c1d95', 'sender value is grid purple #4c1d95');
  assert.ok(value.x > label.x, 'sender value sits after the label');
  // Canvas grows exactly one 24px logical row (2590 without sender → 2650;
  // logical 996 + 24 = 1020, × 2.5 HD scale). Base 556 → 534 → 522:
  // footer helpline line removed 2026-12-06 (user decision), then the
  // 2026-12-09 receipt final polish tightened the gap 478 → 466.
  assert.equal(height, 2650, 'canvas grows +24 logical with a sender row (2590 + 60 physical)');
});

test('receipt canvas sender row: no sender label means no row and a byte-identical layout', async () => {
  const plain = await imageFills(ordinary);
  const empty = await imageFills({ ...ordinary, senderLabel: '' });
  assert.deepEqual(empty.fills, plain.fills, 'empty senderLabel draws exactly the no-sender fills');
  assert.equal(empty.height, plain.height, 'empty senderLabel keeps the no-sender height');
  assert.equal(plain.height, 2590, 'no-sender canvas stays 2590 (2.5 x (522 + 152 package box + 10 gap + 352 terms box)) — base 556 → 534 → 522, footer helpline line removed 2026-12-06');
  assert.ok(!plain.fills.some((f) => f.text === 'Sender / بھیجنے والا:'), 'no sender label fill without a sender');
  // The package box still sits at its old top (466) without a sender.
  const box = plain.roundRects.find((r) => r.h === 152);
  assert.ok(box, 'package box present');
  assert.equal(box.y, 466, 'package box top stays 466 without a sender');
});

test('receipt canvas sender row: next due under Date, sender under name, paid-by keeps its y', async () => {
  const { fills, height } = await imageFills(withSenderAndDue);
  // Chief 2027-01-01 tartib: Date at y129 top right, Next due date
  // directly under it at y153, customer name pushed to y203 and
  // the Sender row directly under the name at y227.
  const dateFill = fills.find((f) => f.y === 129 && /^Date:/.test(f.text));
  assert.ok(dateFill, 'today date at y129');
  const dueLabel = fills.find((f) => f.y === 153 && f.text === 'Next due date:');
  assert.ok(dueLabel, `no next-due label fill at y153: ${JSON.stringify(fills)}`);
  const dueDate = fills.find((f) => f.y === 153 && /05\/12\/2026/.test(f.text));
  assert.ok(dueDate, 'due date sits under today date (y153)');
  assert.ok(endX(dueDate) <= 470, 'due date inside the right edge');
  const senderValue = fills.find((f) => f.y === 227 && f.text === 'Hamza · Account last 4 digit: 3310');
  assert.ok(senderValue, `no sender value fill at y227: ${JSON.stringify(fills)}`);
  assert.equal(height, 2710, 'canvas grows +24 sender +24 due (2590 + 120 physical; logical 996 + 48)');
  const paid = await imageFills(withSenderDuePaidBy);
  const paidBy = paid.fills.find((f) => /Paid by:/.test(f.text));
  assert.ok(paidBy, 'paid-by line drawn');
  assert.equal(paidBy.y, 502, 'paid-by keeps y502 (454 + 24 sender + 24 due)');
});

test('receipt canvas sender row: Urdu-script sender value draws on the sender row', async () => {
  const { fills, height } = await imageFills(withUrduSender);
  const value = fills.find((f) => f.y === 203 && f.text === 'حسن رضا · Account last 4 digit: 4455');
  assert.ok(value, `no Urdu sender value fill at y203: ${JSON.stringify(fills)}`);
  assert.equal(height, 2650, 'canvas grows +24 logical with an Urdu-script sender too — base 556 → 534 → 522, footer helpline line removed 2026-12-06');
});

test('receipt canvas sender row: sender label follows the threaded receipt language', async () => {
  const urdu = await imageFills({ ...withSender, receiptLang: 'urdu' });
  assert.equal(fillAt(urdu.fills, 30, 203)?.text, 'بھیجنے والا:', 'urdu receiptLang draws the Urdu sender label with a colon (receipt final polish 2026-12-09)');
  const roman = await imageFills({ ...withSender, receiptLang: 'roman' });
  assert.equal(fillAt(roman.fills, 30, 203)?.text, 'Sender:', 'roman receiptLang draws the Roman sender label with a colon (receipt final polish 2026-12-09)');
  const english = await imageFills({ ...withSender, receiptLang: 'english' });
  assert.equal(fillAt(english.fills, 30, 203)?.text, 'Sender:', 'english receiptLang draws the English sender label with a colon (receipt final polish 2026-12-09)');
});

test('receipt canvas sender row: a long sender name clamps with an ellipsis inside the card', async () => {
  const { fills } = await imageFills(longSender);
  const value = fills.find((f) => f.y === 203 && f.text.includes('…'));
  assert.ok(value, `no clamped sender value fill at y203: ${JSON.stringify(fills)}`);
  assert.ok(value.text.endsWith('Account last 4 digit: 9876'), 'the digits suffix is never clamped away');
  assert.ok(endX(value) <= 470, `clamped sender value runs past the right edge (ends ${endX(value)})`);
});

test('receipt canvas sender row: a split receipt shows the first leg sender, like the draft', async () => {
  const { fills, height } = await imageFills(splitWithSender);
  const value = fills.find((f) => f.y === 203 && f.text === 'Hamza · Account last 4 digit: 3310');
  assert.ok(value, `no sender value fill at y203 on the split receipt: ${JSON.stringify(fills)}`);
  assert.equal(height, 2270, 'split canvas grows +24 logical with a sender row (2.5 x (522 + 24 sender + 10 gap + 352 terms box); no package box at 6000) — base 556 → 534 → 522, footer helpline line removed 2026-12-06');
});
