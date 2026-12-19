import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTid, senderTitleOf, senderDigitsOf, isWalletMethod, isShopHandoverMethod,
  canonicalWalletLabel, buildWalletReconciliation, findPaymentsByTid, walletReconciliationSummaryText
} from '../wallet-reconciliation.js';
import { buildWalletReconView, describeDigitalSettings, walletReconViewHtml } from '../wallet-recon-view.js';
import {
  pktDateKey, paymentDayLabel, summarizeDay, groupByDay, billMonthDiffers, methodSlug,
  recordPaymentDeletion, readPaymentDeletionLog, markPaymentDeletionUndone
} from '../payments-list.js';

// Pattern-fake data only. Damaged-data guards for the Quick Collect
// wallet reconciliation trio + payments list day grouping.
const cust = (pays) => [{ id: 'c1', customerNumber: 1, name: 'Alpha Cust', bills: [{ month: '2026-10', payments: pays }] }];
const pay = (o) => ({ id: 'p1', date: '2026-10-05', amount: 1500, method: 'Easypaisa', transactionId: 'TXN-100', ...o });

test('1: Urdu-digit TID folds to the same TID as ASCII', () => {
  assert.equal(normalizeTid('TXN-۱۲۳۴'), 'txn1234');
  assert.equal(normalizeTid('TXN-1234'), normalizeTid('txn ۱۲۳۴'));
});

test('2: placeholder / non-text TID reads as empty, never a fake duplicate', () => {
  assert.equal(normalizeTid('N/A'), '');
  assert.equal(normalizeTid('null'), '');
  assert.equal(normalizeTid(true), '');
  const report = buildWalletReconciliation(cust([pay({ transactionId: 'N/A' }), pay({ id: 'p2', transactionId: 'n/a' })]), '2026-10', []);
  assert.equal(report.duplicateGroups.length, 0);
});

test('3: sender title strips bidi/control forge and placeholder', () => {
  assert.equal(senderTitleOf({ senderTitle: '\u202EAlpha\u0007' }), 'Alpha');
  assert.equal(senderTitleOf({ senderTitle: 'null' }), '');
});

test('4: sender digits fold Urdu digits', () => {
  assert.equal(senderDigitsOf({ senderDigits: '…۳۳۱۰' }), '3310');
  assert.equal(senderDigitsOf({ senderDigits: true }), '');
});

test('5: wallet method separator/case variants canonicalise', () => {
  assert.equal(isWalletMethod('Easy Paisa'), true);
  assert.equal(isWalletMethod('jazz-cash'), true);
  assert.equal(isWalletMethod('Bank  Transfer'), true);
  assert.equal(canonicalWalletLabel('easy-paisa'), 'Easypaisa');
  assert.equal(isShopHandoverMethod('Cash  at Test Shop'), true);
});

test('6: strict money — Urdu/grouped in, bool/array/hex/negative never count', () => {
  const report = buildWalletReconciliation(cust([
    pay({ amount: '۱,۵۰۰' }), pay({ id: 'p2', amount: true, transactionId: 'T2' }),
    pay({ id: 'p3', amount: [1500], transactionId: 'T3' }), pay({ id: 'p4', amount: '0x10', transactionId: 'T4' }),
    pay({ id: 'p5', amount: -500, transactionId: 'T5' })
  ]), '2026-10', []);
  assert.equal(report.digitalTotal, 1500);
  assert.equal(report.digitalCount, 1);
});

test('7: real-calendar dates only; Urdu date and month fold', () => {
  const report = buildWalletReconciliation(cust([
    pay({ date: '۲۰۲۶-۱۰-۰۵' }), pay({ id: 'p2', date: '2026-10-99', transactionId: 'T2' })
  ]), '۲۰۲۶-۱۰', []);
  assert.equal(report.digitalCount, 1);
  assert.equal(report.month, '2026-10');
});

test('8: a duplicated payment row (same id) counts once', () => {
  const report = buildWalletReconciliation(cust([pay({}), pay({})]), '2026-10', []);
  assert.equal(report.digitalCount, 1);
  assert.equal(report.duplicateGroups.length, 0);
});

test('9: settlement shop is prototype-safe and strict', () => {
  const report = buildWalletReconciliation([], '2026-10', [
    { shop: '__proto__', amount: 1000, date: '2026-10-12' },
    { shop: 'null', amount: true, date: '2026-10-12' }
  ]);
  assert.equal(report.shopHandovers.amount, 1000);
  assert.equal(report.shopHandovers.count, 1);
  assert.equal(Object.prototype.amount, undefined);
});

test('10: voided flag variants never block a TID; placeholder TID matches nothing', () => {
  assert.deepEqual(findPaymentsByTid(cust([pay({ voided: 'true' })]), 'TXN-100'), []);
  assert.deepEqual(findPaymentsByTid(cust([pay({ transactionId: 'N/A' })]), 'N/A'), []);
});

test('11: summary text is null-safe and month cannot forge a line', () => {
  assert.equal(typeof walletReconciliationSummaryText(null), 'string');
  const text = walletReconciliationSummaryText({
    month: '2026-10\nFake: PKR 9', byWallet: {}, cash: { amount: 0, count: 0 },
    shopHandovers: { amount: 0, count: 0 }, duplicateGroups: [], pendingVerification: []
  });
  assert.ok(!text.includes('\nFake'));
});

test('12: recon view strict amounts and inbox direction/status/recorded variants', () => {
  const view = buildWalletReconView({
    report: {
      month: '2026-10',
      payments: [{ date: '2026-10-05', amount: '۱,۵۰۰', method: 'Easypaisa', transactionId: 'T1', customerName: 'Alpha Cust', walletVerified: true }],
      duplicateGroups: [], pendingVerification: [], digitalTotal: '۱,۵۰۰', digitalCount: true
    },
    inboxItems: [{ txnId: 'IN-1', amount: 1000, direction: ' Received ', status: 'needs review', recorded: 'false', date: '2026-10-10', senderName: 'Sender One' }]
  });
  assert.equal(view.buckets.matched.amount, 1500);
  assert.equal(view.ledger.digitalCount, 0);
  assert.equal(view.buckets['inbox-review'].count, 1);
});

test('13: duplicate group with a damaged member is safe; single-member group is not disputed', () => {
  const view = buildWalletReconView({
    report: {
      month: '2026-10', payments: [],
      duplicateGroups: [
        { displayTid: 'T1', payments: [null, { customerName: 'Alpha Cust', amount: 100, date: '2026-10-05' }] },
        { displayTid: 'T2', payments: [{ customerName: 'Beta Cust', amount: 100, date: '2026-10-05' }] }
      ],
      pendingVerification: [], digitalTotal: 0, digitalCount: 0
    }
  });
  assert.equal(view.buckets.disputed.count, 1);
  assert.equal(view.buckets.disputed.amount, 100);
});

test('14: suspense claimed variant, placeholder wallet and impossible date are dropped', () => {
  const view = buildWalletReconView({
    report: { month: '2026-10', payments: [], duplicateGroups: [], pendingVerification: [], digitalTotal: 0, digitalCount: 0 },
    suspenseEntries: [
      { suspenseId: 'S1', amount: 100, wallet: 'Easypaisa', tid: 'T1', date: '2026-10-09', claimed: 'true' },
      { suspenseId: 'S2', amount: 100, wallet: 'null', tid: 'T2', date: '2026-10-09' },
      { suspenseId: 'S3', amount: 100, wallet: 'Easypaisa', tid: 'T3', date: '2026-10-99' }
    ]
  });
  assert.equal(view.rows.length, 0);
});

test('15: settings placeholder is not configured; SVG QR is not a ready QR', () => {
  const settings = describeDigitalSettings({ ownerRaastId: 'null', ownerQrDataUrl: 'data:image/svg+xml,<svg onload=1>' });
  assert.ok(settings.every((s) => !s.configured));
});

test('16: recon HTML escapes open-items and bucket filter is case-insensitive', () => {
  const view = buildWalletReconView({
    report: {
      month: '2026-10',
      payments: [{ date: '2026-10-05', amount: 100, method: 'Easypaisa', transactionId: 'T1', customerName: 'Alpha Cust', walletVerified: true }],
      duplicateGroups: [], pendingVerification: [], digitalTotal: 100, digitalCount: 1
    }
  });
  view.openItems = '<script>x</script>';
  assert.ok(!walletReconViewHtml(view).includes('<script>x'));
  assert.ok(walletReconViewHtml(view, { bucketFilter: 'Matched' }).includes('Matched — verified'));
});

test('17: payments-list day label folds Urdu dates, rejects impossible dates, pkt key is safe', () => {
  assert.equal(paymentDayLabel('۲۰۲۶-۱۰-۱۹', '2026-10-19'), 'Today');
  assert.equal(paymentDayLabel('2026-02-30', '2026-10-19'), 'No date');
  assert.equal(pktDateKey(new Date('junk')), '');
});

test('18: day summary strict money, null-safe, method variants merge', () => {
  const s = summarizeDay([{ amount: '۱,۵۰۰', method: 'cash' }, { amount: true, method: 'Cash' }, { amount: 500, method: ' Cash ' }, null]);
  assert.equal(s.count, 2);
  assert.equal(s.total, 2000);
  assert.deepEqual(s.byMethod, [['Cash', 2000]]);
});

test('19: day grouping canonicalises Urdu/datetime dates and buckets invalid dates', () => {
  const g = groupByDay([{ date: '۲۰۲۶-۱۰-۱۹', amount: 1 }, { date: '2026-10-19T10:00:00+05:00', amount: 2 }, null, { date: '2026-10-99', amount: 3 }]);
  assert.deepEqual([...g.keys()], ['2026-10-19', '']);
  assert.equal(g.get('2026-10-19').length, 2);
  assert.equal(billMonthDiffers({ date: '۲۰۲۶-۱۰-۱۹', month: '۲۰۲۶-۱۰' }), false);
  assert.equal(methodSlug('Bank\u200B Transfer'), 'bank-transfer');
});

test('20: deletion log is strict, forge-safe and numeric-id undo works over junk rows', () => {
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const st = mem();
  const item = recordPaymentDeletion({
    paymentId: 123, customerId: 'c1', customerName: 'null', month: '۲۰۲۶-۱۰',
    date: '2026-10-19', amount: true, method: 'Cash', reason: 'a\u202Eb\nc'
  }, st);
  assert.equal(item.amount, 0);
  assert.equal(item.customerName, '');
  assert.equal(item.month, '2026-10');
  assert.ok(!/[\u202E\n]/.test(item.reason));
  markPaymentDeletionUndone(123, st);
  assert.equal(readPaymentDeletionLog(st)[0].undone, true);
  const st2 = mem();
  st2.setItem('shahdara_payment_deletion_log', JSON.stringify([null, 'junk', { paymentId: 'p9', undone: 'false' }]));
  markPaymentDeletionUndone('p9', st2);
  assert.equal(readPaymentDeletionLog(st2).find((x) => x.paymentId === 'p9').undone, true);
});
