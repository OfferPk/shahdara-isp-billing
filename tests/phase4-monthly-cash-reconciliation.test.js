// Phase 4 (Chief, 2026-12-22) — Monthly Cash Reconciliation +
// fast inline installation fee. Pattern-fake data only: generic
// placeholder names, no phone numbers, no account IDs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildMonthlyCashReconciliation,
  monthlyCashReconciliationHtml,
  monthlyCashSummaryText,
  reconMethodBucket,
  validReconMonth
} from '../monthly-cash-reconciliation.js';
import {
  createInstallationFeeQueue,
  installationFeeInlineSave,
  installationFeeQueueHtml,
  installationFeeQueueProgress,
  parseInstallationInlineCosts
} from '../installation-dashboard.js';

const dir = dirname(fileURLToPath(import.meta.url));
const appJs = readFileSync(join(dir, '..', 'app.js'), 'utf8');

function fixture() {
  const customers = [
    {
      id: 'c1', name: 'Test Customer 1', connectionDate: '2026-12-02',
      connectionFee: 8000, connectionFeeCollected: 8000,
      bills: [{ month: '2026-12', payments: [
        { amount: 2000, method: 'Cash', date: '2026-12-05' },
        { amount: 1000, method: 'Easypaisa', date: '2026-12-06' },
        { amount: 500, method: 'Cash', date: '2026-12-07', voided: true },
        { amount: 700, method: 'Cash', date: '2026-11-07' }
      ] }]
    },
    {
      id: 'c2', name: 'Test Customer 2', addedOn: '2026-12-10',
      connectionFee: 6000,
      bills: [{ month: '2026-12', payments: [
        { amount: 1500, method: 'JazzCash', date: '2026-12-11' },
        { amount: 900, method: 'Bank Transfer', date: '2026-12-12' },
        { amount: 300, method: 'Cash at Hassan shop', date: '2026-12-13' }
      ] }]
    },
    {
      id: 'c3', name: 'Test Customer 3', addedOn: '2026-12-15',
      bills: []
    },
    {
      id: 'c4', name: 'Test Customer 4', addedOn: '2026-11-01',
      connectionFee: 5000, connectionFeeCollected: 5000, bills: []
    }
  ];
  const expenses = [
    { id: 'e1', date: '2026-12-03', amount: 4000, category: 'Electricity' },
    { id: 'e2', date: '2026-12-28', amount: 25000, category: 'Salary — Saad', saadPaymentId: 'SP-1' },
    { id: 'e3', date: '2026-11-03', amount: 9999, category: 'Electricity' }
  ];
  const saadPayments = [
    { id: 'SP-1', date: '2026-12-28', type: 'salary', amount: 25000 }
  ];
  return { customers, expenses, saadPayments, month: '2026-12' };
}

test('phase4: method buckets follow the ledger digital rule', () => {
  assert.equal(reconMethodBucket('Cash'), 'cash');
  assert.equal(reconMethodBucket(''), 'cash');
  assert.equal(reconMethodBucket('Easypaisa'), 'easypaisa');
  assert.equal(reconMethodBucket('JazzCash'), 'jazzcash');
  assert.equal(reconMethodBucket('Bank Transfer'), 'bankOther');
  assert.equal(reconMethodBucket('Raast'), 'bankOther');
  assert.equal(reconMethodBucket('Cash at Hassan shop'), 'shopCash');
});

test('phase4: one-screen month figures, voided and other months out', () => {
  const s = buildMonthlyCashReconciliation(fixture());
  assert.equal(s.valid, true);
  assert.equal(s.cash, 2000);
  assert.equal(s.shopCash, 300);
  assert.equal(s.easypaisa, 1000);
  assert.equal(s.jazzcash, 1500);
  assert.equal(s.bankOther, 900);
  assert.equal(s.totalCollected, 5700);
  assert.equal(s.paymentCount, 5);
  assert.equal(s.installationFees, 14000);
  assert.equal(s.installationCollected, 8000);
  assert.equal(s.installationUnknownCount, 1);
  assert.equal(s.installationNotWrittenCount, 1);
  assert.equal(s.expenses, 29000);
  assert.equal(s.saadTotal, 25000);
  // Net cash = cash 2300 + install collected 8000 - expenses 29000.
  assert.equal(s.netCashInHand, -18700);
  assert.equal(s.netDigitalBalance, 3400);
  assert.equal(s.netTotal, -15300);
});

test('phase4: Saad included exactly once even without the mirror row', () => {
  const input = fixture();
  input.expenses = input.expenses.filter((e) => e.id !== 'e2');
  const s = buildMonthlyCashReconciliation(input);
  assert.equal(s.saadTotal, 25000);
  assert.equal(s.expenses, 29000);
});

test('phase4: invalid month and damaged rows never guess', () => {
  assert.equal(validReconMonth('2026-13'), '');
  assert.equal(validReconMonth('2026-12'), '2026-12');
  const s = buildMonthlyCashReconciliation({ customers: [], expenses: [], saadPayments: [], month: 'junk' });
  assert.equal(s.valid, false);
  assert.equal(s.totalCollected, 0);
  const damaged = buildMonthlyCashReconciliation({
    customers: [{ id: 'x', name: 'Test X', bills: [{ payments: [
      { amount: 'abc', method: 'Cash', date: '2026-12-01' },
      { amount: 100, method: 'Cash', date: '2026-12-01' }
    ] }] }],
    expenses: [{ date: '2026-12-01', amount: null }],
    saadPayments: [],
    month: '2026-12'
  });
  assert.equal(damaged.totalCollected, 100);
  assert.equal(damaged.damagedPayments, 1);
  assert.equal(damaged.damagedExpenses, 1);
});

test('phase4: WhatsApp summary and HTML carry every figure, ur + en', () => {
  const s = buildMonthlyCashReconciliation(fixture());
  const en = monthlyCashSummaryText(s, 'en');
  assert.ok(en.includes('*Monthly Summary — 2026-12*'));
  assert.ok(en.includes('Net Cash in Hand: *Rs -18,700*'));
  assert.ok(en.includes('Net Digital Balance: *Rs 3,400*'));
  const ur = monthlyCashSummaryText(s, 'ur');
  assert.ok(ur.includes('ماہانہ خلاصہ'));
  assert.ok(ur.includes('ہاتھ میں خالص نقدی'));
  const html = monthlyCashReconciliationHtml({ summary: s, month: '2026-12', lang: 'ur' });
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('data-mcr-month'));
  assert.ok(html.includes('data-mcr-action="copy"'));
  assert.ok(!html.includes('style='));
});

test('phase4: inline save writes fee + typed costs only, all-or-nothing', () => {
  const customers = [
    { id: 'a', name: 'Test A', mohalla: 'Test Area', connectionFee: null, routerPrice: 3000 },
    { id: 'b', name: 'Test B', connectionFee: null }
  ];
  const ok = installationFeeInlineSave(customers, 'a', '8,000', {
    routerPrice: '', linemanInstallFee: '1500', fiberMeters: '120', fiberPerMeterRate: '25'
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.fee, 8000);
  assert.deepEqual(ok.costs, { linemanInstallFee: 1500, fiberMeters: 120, fiberPerMeterRate: 25 });
  const saved = ok.customers.find((c) => c.id === 'a');
  assert.equal(saved.connectionFee, 8000);
  assert.equal(saved.routerPrice, 3000);
  assert.equal(saved.linemanInstallFee, 1500);
  assert.equal(customers[0].connectionFee, null);
  assert.equal(ok.progress.totalFees, 8000);

  const badCost = installationFeeInlineSave(customers, 'b', '8000', { routerPrice: 'abc' });
  assert.equal(badCost.ok, false);
  assert.equal(badCost.customers, customers);
  const badFee = installationFeeInlineSave(customers, 'b', '', {});
  assert.equal(badFee.ok, false);
  assert.equal(badFee.code, 'empty');
  assert.deepEqual(parseInstallationInlineCosts({ routerPrice: '  ' }), { ok: true, costs: {} });
});

test('phase4: queue remaining rows carry inline input, Save and cost expand', () => {
  const customers = [
    { id: 'a', name: 'Test A', connectionFee: null },
    { id: 'b', name: 'Test B', connectionFee: 5000 }
  ];
  const html = installationFeeQueueHtml({
    customers, session: createInstallationFeeQueue(customers), lang: 'en', error: ''
  });
  assert.ok(html.includes('data-ifnw-inline-input="a"'));
  assert.ok(html.includes('data-ifnw-action="inline-save"'));
  assert.ok(html.includes('data-ifnw-cost="routerPrice"'));
  assert.ok(html.includes('data-ifnw-cost="linemanInstallFee"'));
  assert.ok(html.includes('data-ifnw-cost="fiberMeters"'));
  assert.ok(!html.includes('data-ifnw-inline-input="b"'));
  assert.equal(installationFeeQueueProgress(customers).remaining, 1);
});

test('phase4: app wiring pins — mount, double-tap lock, confirm, copy', () => {
  assert.ok(appJs.includes("from './monthly-cash-reconciliation.js'"));
  assert.ok(appJs.includes('renderMonthlyCashReconciliation(sectionEl)'));
  assert.ok(appJs.includes('installFeeInlineSaving'));
  assert.ok(appJs.includes("action === 'inline-save'"));
  assert.ok(appJs.includes('monthlyCashReconCopying'));
  assert.ok(appJs.includes('loadSaadPayments()'));
});
