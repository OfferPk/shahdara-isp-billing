// Batch21 Dashboard + Installation pending (Chief, 2026-12-29):
// screenshot faults, har user installation pending edit, saaf Total
// Dues breakdown, monthly closing report, briefing Raast/NayaPay +
// PKT date + 99% cap. Pattern-fake only — asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateDashboard } from '../core.js';
import {
  installationPendingRows, installationPendingSummary,
  applyInstallationPendingEdit, applyInstallationClear,
  duesBreakdown, monthlyClosingReport, installPendingDashboardHtml
} from '../dashboard-install-pending.js';
import {
  calculatePaymentMethodBreakdown, generateDashboardBriefingText,
  generateDashboardBriefingHtml, pktDateStr
} from '../dashboard.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-29T12:00:00+05:00');

const fakeCustomers = () => ([
  { id: 'fake-1', name: 'Pattern One', mohalla: 'Pattern Mohalla', connectionFee: 20000, connectionFeeCollected: 5000, bills: [], manualBaqaya: [] },
  { id: 'fake-2', name: 'Pattern Two', mohalla: 'Pattern Mohalla', connectionFee: 10000, connectionFeeCollected: 10000, bills: [], manualBaqaya: [] },
  { id: 'fake-3', name: 'Pattern Three', mohalla: 'Pattern Mohalla', connectionFee: 15000, connectionFeeCollected: null, bills: [], manualBaqaya: [] },
  { id: 'fake-4', name: 'Pattern Four', mohalla: 'Pattern Mohalla', connectionFee: null, connectionFeeCollected: null, bills: [], manualBaqaya: [] },
  { id: 'fake-5', name: 'Pattern Five', mohalla: 'Pattern Mohalla', connectionFee: 8000, connectionFeeCollected: 0, bills: [], manualBaqaya: [] }
]);

test('B21 install: pending sirf likhay record se, unknown andazay se kul mein nahi', () => {
  const rows = installationPendingRows(fakeCustomers());
  const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
  assert.equal(byId['fake-1'].pending, 15000);
  assert.equal(byId['fake-1'].status, 'partial');
  assert.equal(byId['fake-2'].status, 'clear');
  assert.equal(byId['fake-3'].pending, null);
  assert.equal(byId['fake-3'].status, 'unknown');
  assert.equal(byId['fake-4'].status, 'not-written');
  assert.equal(byId['fake-5'].status, 'pending');
  const summary = installationPendingSummary(fakeCustomers());
  assert.equal(summary.pendingTotal, 23000); // 15000 + 8000, unknown 15000 shamil nahi
  assert.equal(summary.pendingCount, 2);
  assert.equal(summary.unknownCount, 1);
  assert.equal(summary.clearCount, 1);
});

test('B21 install edit: pending likhna, diye hue partial/clear, dono saath', () => {
  const customers = fakeCustomers();
  // Sirf pending, collected likha hai: fee = diye + pending
  let result = applyInstallationPendingEdit(customers, 'fake-1', { pending: '12000' });
  assert.equal(result.ok, true);
  assert.deepEqual([result.fee, result.collected, result.pending], [17000, 5000, 12000]);
  // Sirf pending, fee likhi collected record nahi: diye = fee - pending
  result = applyInstallationPendingEdit(customers, 'fake-3', { pending: '6000' });
  assert.deepEqual([result.fee, result.collected, result.pending], [15000, 9000, 6000]);
  // Sirf pending, fee hi nahi likhi: diye 0 saaf
  result = applyInstallationPendingEdit(customers, 'fake-4', { pending: '9000' });
  assert.deepEqual([result.fee, result.collected, result.pending], [9000, 0, 9000]);
  // Sirf diye hue (partial payment): baqaya khud kam
  result = applyInstallationPendingEdit(customers, 'fake-1', { paid: '17000' });
  assert.deepEqual([result.fee, result.collected, result.pending, result.status], [20000, 17000, 3000, 'partial']);
  // Diye hue poori fee: clear
  result = applyInstallationPendingEdit(customers, 'fake-1', { paid: '20000' });
  assert.deepEqual([result.pending, result.status], [0, 'clear']);
  // Dono saath: fee dono ka jama
  result = applyInstallationPendingEdit(customers, 'fake-4', { pending: '4000', paid: '6000' });
  assert.deepEqual([result.fee, result.collected, result.pending], [10000, 6000, 4000]);
  // Urdu digits bhi chaltay hain (maujooda parser reuse)
  result = applyInstallationPendingEdit(customers, 'fake-5', { pending: '۵۰۰۰' });
  assert.equal(result.ok, true);
  assert.equal(result.pending, 5000);
  // Clear button
  result = applyInstallationClear(customers, 'fake-1');
  assert.deepEqual([result.fee, result.collected, result.pending, result.status], [20000, 20000, 0, 'clear']);
  // Asal roster kabhi mutate nahi hota
  assert.equal(customers[0].connectionFee, 20000);
  assert.equal(customers[0].connectionFeeCollected, 5000);
});

test('B21 install edit refuse: zyada/ghalat/khaali par kuch nahi badalta', () => {
  const customers = fakeCustomers();
  for (const [id, edit, code] of [
    ['fake-3', { pending: '16000' }, 'over-fee'],
    ['fake-1', { paid: '21000' }, 'over-fee'],
    ['fake-4', { paid: '1000' }, 'no-fee'],
    ['fake-1', {}, 'empty'],
    ['fake-1', { pending: 'abc' }, 'invalid'],
    ['fake-1', { pending: '-5' }, 'negative'],
    ['nope', { pending: '100' }, 'not-found']
  ]) {
    const result = applyInstallationPendingEdit(customers, id, edit);
    assert.equal(result.ok, false, `${id} ${code}`);
    assert.equal(result.code, code);
    assert.equal(result.customers, customers);
  }
  assert.equal(applyInstallationClear(customers, 'fake-4').code, 'no-fee');
});

function duesState() {
  return {
    customers: [
      {
        id: 'fake-1', name: 'Pattern One', archived: false,
        connectionFee: 20000, connectionFeeCollected: 5000,
        bills: [
          { month: '2026-12', dueAmount: 2000, payments: [{ id: 'p1', amount: 500, date: '2026-12-10', method: 'Cash' }] },
          { month: '2027-01', dueAmount: 2000, payments: [] },
          { month: '2026-11', dueAmount: 1000, payments: [] }
        ],
        manualBaqaya: [{ id: 'MBQ-1', amount: 700, date: '2026-10-01', createdAt: '2026-10-01T00:00:00.000Z' }]
      },
      {
        id: 'fake-2', name: 'Pattern Two', archived: true,
        connectionFee: 10000, connectionFeeCollected: 0,
        bills: [{ month: '2026-12', dueAmount: 9999, payments: [] }],
        manualBaqaya: []
      }
    ],
    monthlyClosings: []
  };
}

test('B21 dues breakdown: is + agla + purana = purana Total Dues, + installation = kul', () => {
  const state = duesState();
  const bd = duesBreakdown(state, REF);
  assert.equal(bd.currentMonth, '2026-12');
  assert.equal(bd.nextMonth, '2027-01');
  assert.equal(bd.thisMonthCents, 150000);
  assert.equal(bd.nextMonthCents, 200000);
  assert.equal(bd.olderManualCents, 170000); // Nov 1000 + manual 700
  assert.equal(bd.oldTotalCents, 520000);
  // Purana figure bilkul wahi jo dashboard pehle gintaa tha
  assert.equal(calculateDashboard(state, REF).totalDue, bd.oldTotalCents / 100);
  assert.equal(bd.installationPendingCents, 1500000);
  assert.equal(bd.grandTotalCents, bd.oldTotalCents + bd.installationPendingCents);
});

test('B21 closing report: Dec Jan Feb har mahina + barhta kul, live alag', () => {
  const state = {
    customers: [],
    monthlyClosings: [
      { month: '2027-02', pending: 3000 },
      { month: '2026-12', pending: 1000 },
      { month: '2027-01', pending: 2000 },
      { month: '2027-01', pending: 2500 }, // duplicate: aakhri jeet-ta hai
      { month: 'bad', pending: 999 },
      { month: '2027-03', pending: -5 }
    ]
  };
  const report = monthlyClosingReport(state, null, REF);
  // Batch26: Jan/Feb REF (Dec) se future hain — alag labelled,
  // cumulative nahi barhatay.
  assert.deepEqual(report.rows.map((row) => [row.month, row.pending, row.cumulative, row.saved, row.future]), [
    ['2026-12', 1000, 1000, true, false],
    ['2027-01', 2500, 1000, true, true],
    ['2027-02', 3000, 1000, true, true]
  ]);
  assert.equal(report.cumulativeTotal, 1000);
  // Chal raha mahina snapshot mein na ho to live satar
  const live = monthlyClosingReport({ customers: [], monthlyClosings: [{ month: '2026-11', pending: 500 }] }, 1500, REF);
  assert.deepEqual(live.rows.map((row) => [row.month, row.pending, row.cumulative, row.saved]), [
    ['2026-11', 500, 500, true],
    ['2026-12', 1500, 2000, false]
  ]);
});

test('B21 dashboard html: breakdown, har user edit, closing — EN aur UR', () => {
  const state = duesState();
  state.customers = [...state.customers, ...fakeCustomers().slice(2)];
  state.monthlyClosings = [{ month: '2026-11', pending: 500 }];
  const en = installPendingDashboardHtml({ state, lang: 'en', referenceDate: REF });
  assert.match(en, /Total Dues — saaf hisaab/);
  assert.match(en, /Is mahinay baqaya/);
  assert.match(en, /Aglay mahinay baqaya/);
  assert.match(en, /Installation pending/);
  assert.match(en, /Kul baqaya/);
  assert.match(en, /data-b21-pending="fake-1"/);
  assert.match(en, /data-b21-paid="fake-1"/);
  assert.match(en, /data-b21-action="clear"/);
  assert.match(en, /Monthly closing report/);
  assert.match(en, /Diye hue PKR 5,000 · Baqaya PKR 15,000/);
  const ur = installPendingDashboardHtml({ state, lang: 'ur', referenceDate: REF });
  assert.match(ur, /dir="rtl" lang="ur"/);
  assert.match(ur, /اس مہینے کا بقایا/);
  assert.match(ur, /اگلے مہینے کا بقایا/);
  assert.match(ur, /ماہانہ کلوزنگ رپورٹ/);
  // Naam escape hota hai, script nahi ghusta
  const evil = installPendingDashboardHtml({
    state: { customers: [{ id: 'x1', name: '<script>Pattern</script>', connectionFee: 1, connectionFeeCollected: 0, bills: [], manualBaqaya: [] }], monthlyClosings: [] },
    lang: 'en', referenceDate: REF
  });
  assert.ok(!evil.includes('<script>Pattern'));
});

function briefingState() {
  return {
    customers: [{
      id: 'fake-1', name: 'Pattern One', archived: false, serviceStatus: 'active',
      bills: [{
        month: '2026-12', dueAmount: 100000,
        payments: [
          { id: 'p1', amount: 50000, date: '2026-12-10', method: 'Raast' },
          { id: 'p2', amount: 49600, date: '2026-12-11', method: 'NayaPay' }
        ]
      }],
      manualBaqaya: []
    }],
    expenses: [], monthlyClosings: []
  };
}

test('B21 briefing: Raast/NayaPay digital, PKT date, 99% cap', () => {
  const methods = calculatePaymentMethodBreakdown(briefingState(), REF, { period: 'currentMonth' });
  assert.equal(methods.digitalTotal, 99600);
  assert.equal(methods.cashTotal, 0);
  assert.ok(methods.methods.every((row) => row.isDigital));
  // 2026-12-29 20:00 UTC = 2026-12-30 PKT
  assert.equal(pktDateStr(new Date('2026-12-29T20:00:00Z')), '2026-12-30');
  const text = generateDashboardBriefingText(briefingState(), REF);
  assert.match(text, /\(99% collection rate\)/);
  assert.ok(!text.includes('(100% collection rate)'));
  const html = generateDashboardBriefingHtml(briefingState(), REF);
  assert.match(html, /<strong>99%<\/strong>/);
  assert.match(html, /Generated: 2026-12-29 PKT/);
});

test('B21 screenshot faults + wiring pins, i18n parity', () => {
  const css = read('dashboard-install-pending.js'); // injected style, census-safe
  const index = read('index.html');
  const app = read('app.js');
  const nav = read('nav-language.js');
  // (1) Record Expense text card ke andar wrap
  assert.match(css, /#quickActionRecordExpense \.home-primary-title/);
  assert.match(css, /#quickActionRecordExpense \.quick-action-sub\{display:block\}/);
  // (3) FAB band Active card text se door
  assert.match(css, /#kpiCardActive\.home-kpi-card\.kpi-card-active\{padding-inline-end:/);
  // (4) Wada compact
  assert.match(css, /#wadaHomeCard\.wada-home-card\{padding:var\(--space-2\) var\(--space-3\);/);
  // (2) Cash card satar chhoti: headline total dohraana band
  assert.ok(!nav.includes('Cash in hand {total}'));
  assert.ok(nav.includes('"{older} earlier + {today} today"'));
  // Dues breakdown satar card par, box Dashboard mein wired
  assert.ok(index.includes('id="kpiDuesBreakdownSub"'));
  assert.match(app, /renderInstallPendingBox\(sectionEl\)/);
  assert.match(app, /applyInstallationPendingEdit\(state\.customers/);
  assert.match(app, /connectionFeeCollected: result\.collected/);
  assert.match(app, /duesBreakdown\(state, referenceDate\)/);
  // Backup pattern: dono fields pehle se backup merge list mein hain
  const core = read('core.js');
  assert.ok(core.includes("'connectionFee','connectionFeeCollected'"));
  // b21 keys EN+UR dono mein barabar
  const keys = [...nav.matchAll(/^\s+(b21_[a-z_]+):/gm)].map((m) => m[1]);
  const counts = {};
  for (const key of keys) counts[key] = (counts[key] || 0) + 1;
  assert.ok(Object.keys(counts).length >= 25);
  assert.ok(Object.values(counts).every((count) => count === 2), JSON.stringify(counts));
});
