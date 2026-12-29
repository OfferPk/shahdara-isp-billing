// Batch22 Dashboard (Chief, 2026-12-29): installation edit
// dirty-field, Clear confirm/undo + unknown/over refuse, closing
// live=snapshot ek definition + cumulative saaf label.
// Pattern-fake only — asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateDashboard, buildMonthlyClosingSnapshot, monthPendingCents,
  updateCustomerProfile
} from '../core.js';
import {
  applyInstallationPendingEdit, applyInstallationClear,
  duesBreakdown, monthlyClosingReport, installPendingDashboardHtml,
  installPendingErrorText
} from '../dashboard-install-pending.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-29T12:00:00+05:00');

const fakeCustomers = () => ([
  { id: 'fake-1', name: 'Pattern One', mohalla: 'Pattern Mohalla', connectionFee: 20000, connectionFeeCollected: 5000, bills: [], manualBaqaya: [] },
  { id: 'fake-2', name: 'Pattern Two', mohalla: 'Pattern Mohalla', connectionFee: 10000, connectionFeeCollected: 10000, bills: [], manualBaqaya: [] },
  { id: 'fake-3', name: 'Pattern Three', mohalla: 'Pattern Mohalla', connectionFee: 15000, connectionFeeCollected: null, bills: [], manualBaqaya: [] },
  { id: 'fake-4', name: 'Pattern Four', mohalla: 'Pattern Mohalla', connectionFee: null, connectionFeeCollected: null, bills: [], manualBaqaya: [] },
  { id: 'fake-5', name: 'Pattern Five', mohalla: 'Pattern Mohalla', connectionFee: 8000, connectionFeeCollected: 10000, bills: [], manualBaqaya: [] },
  { id: 'fake-6', name: 'Pattern Six', mohalla: 'Pattern Mohalla', connectionFee: null, connectionFeeCollected: 7000, bills: [], manualBaqaya: [] }
]);

test('B22 edit UI-prefill: sirf diye hue badalna qist hai, kul fee nahi barhti', () => {
  const customers = fakeCustomers();
  // Asal UI scenario: dono khaanay prefilled (pending 15000, paid
  // 5000) aatay hain; operator sirf diye hue 5000 → 17000 karta hai.
  const html = installPendingDashboardHtml({
    state: { customers, monthlyClosings: [] }, lang: 'en', referenceDate: REF
  });
  const prefill = (attr, id) => html.match(
    new RegExp(`data-b21-${attr}="${id}"[^>]*value="([^"]*)"`))[1];
  assert.equal(prefill('pending', 'fake-1'), '15000');
  assert.equal(prefill('paid', 'fake-1'), '5000');
  const qist = applyInstallationPendingEdit(customers, 'fake-1', {
    pending: prefill('pending', 'fake-1'), paid: '17000'
  });
  assert.equal(qist.ok, true);
  // Pehle fee 15000+17000=32000 ban jati thi; ab fee barqarar.
  assert.deepEqual([qist.fee, qist.collected, qist.pending], [20000, 17000, 3000]);
  assert.equal(qist.feeChanged, false);
  assert.equal(qist.row.name, 'Pattern One');
  assert.deepEqual(qist.previous, { fee: 20000, collected: 5000, pending: 15000, status: 'partial' });

  // Sirf pending badalna: diye hue barqarar, fee preview-confirm
  // ke liye feeChanged saaf batata hai.
  const pendingOnly = applyInstallationPendingEdit(customers, 'fake-1', {
    pending: '12000', paid: prefill('paid', 'fake-1')
  });
  assert.deepEqual([pendingOnly.fee, pendingOnly.collected, pendingOnly.pending], [17000, 5000, 12000]);
  assert.equal(pendingOnly.feeChanged, true);

  // Dono badlay: nayi kul fee dono ka jama, feeChanged true.
  const both = applyInstallationPendingEdit(customers, 'fake-1', { pending: '4000', paid: '18000' });
  assert.deepEqual([both.fee, both.collected, both.pending, both.feeChanged], [22000, 18000, 4000, true]);

  // Kuch na badla: no-change refuse, roster waisa ka waisa.
  const same = applyInstallationPendingEdit(customers, 'fake-1', { pending: '15000', paid: '5000' });
  assert.deepEqual([same.ok, same.code], [false, 'no-change']);
  assert.equal(same.customers, customers);
  assert.match(installPendingErrorText('no-change', 'en'), /Koi tabdeeli nahi/);
  assert.match(installPendingErrorText('no-change', 'ur'), /کوئی تبدیلی نہیں/);
});

test('B22 edit khaali khaana saaf matlab 0, record-nahi khaali tabdeeli nahi', () => {
  const customers = fakeCustomers();
  // Bhara pending khaali = baqaya 0 likhna (diye barqarar, fee
  // preview confirm mein dikhegi).
  let result = applyInstallationPendingEdit(customers, 'fake-1', { pending: '', paid: '5000' });
  assert.deepEqual([result.ok, result.fee, result.collected, result.pending], [true, 5000, 5000, 0]);
  // Bhara paid khaali = diye hue 0, kul fee barqarar, baqaya poora.
  result = applyInstallationPendingEdit(customers, 'fake-1', { pending: '15000', paid: '' });
  assert.deepEqual([result.ok, result.fee, result.collected, result.pending], [true, 20000, 0, 20000]);
  // Unknown: paid khaana pehle se khaali hai, khaali chorna tabdeeli
  // nahi — sirf pending gina jata hai, diye fee − pending.
  result = applyInstallationPendingEdit(customers, 'fake-3', { pending: '6000', paid: '' });
  assert.deepEqual([result.ok, result.fee, result.collected, result.pending], [true, 15000, 9000, 6000]);
  // Not-written: pending likhna pehla record, paid khaali = 0 diye.
  result = applyInstallationPendingEdit(customers, 'fake-4', { pending: '9000', paid: '' });
  assert.deepEqual([result.ok, result.fee, result.collected, result.pending], [true, 9000, 0, 9000]);
  // Dono khaali, record bhi khaali: empty refuse (purani wajah).
  result = applyInstallationPendingEdit(customers, 'fake-4', { pending: '', paid: '' });
  assert.deepEqual([result.ok, result.code], [false, 'empty']);
  // Programmatic single-field (Due wasooli raasta) waisa hi chalta hai.
  result = applyInstallationPendingEdit(customers, 'fake-1', { paid: '17000' });
  assert.deepEqual([result.ok, result.fee, result.pending], [true, 20000, 3000]);
  // Over record edit se theek hota hai: diye fee tak kam = clear.
  result = applyInstallationPendingEdit(customers, 'fake-5', { pending: '0', paid: '8000' });
  assert.deepEqual([result.ok, result.fee, result.collected, result.pending, result.status],
    [true, 8000, 8000, 0, 'clear']);
});

test('B22 Clear: unknown/over/already/no-fee refuse, record gharrta-mitata nahi', () => {
  const customers = fakeCustomers();
  for (const [id, code] of [
    ['fake-3', 'unknown-collected'], // fee likhi, diye record nahi
    ['fake-5', 'over-collected'], // diye 10000 > fee 8000
    ['fake-2', 'already-clear'],
    ['fake-4', 'no-fee'], // kuch likha hi nahi
    ['fake-6', 'no-fee'] // sirf diye likhay, fee andazay se nahi
  ]) {
    const result = applyInstallationClear(customers, id);
    assert.deepEqual([result.ok, result.code], [false, code], id);
    assert.equal(result.customers, customers, `${id} roster achhoota`);
    assert.ok(result.row.name.startsWith('Pattern'), `${id} naam confirm ke liye`);
  }
  assert.match(installPendingErrorText('unknown-collected', 'en'), /record nahi hai/);
  assert.match(installPendingErrorText('over-collected', 'ur'), /زیادہ لکھے ہیں/);
  // Asal roster kabhi mutate nahi hua.
  assert.equal(customers[2].connectionFeeCollected, null);
  assert.equal(customers[4].connectionFeeCollected, 10000);
});

test('B22 Clear ok: naam + previous confirm/undo ke liye, undo purana wapas', () => {
  const customers = fakeCustomers();
  const result = applyInstallationClear(customers, 'fake-1');
  assert.equal(result.ok, true);
  assert.deepEqual([result.fee, result.collected, result.pending], [20000, 20000, 0]);
  assert.equal(result.row.name, 'Pattern One'); // confirm subject khaali nahi
  assert.deepEqual(result.previous, { fee: 20000, collected: 5000, pending: 15000, status: 'partial' });

  // Undo wahi raasta jo app.js chalata hai: previous profile par.
  let state = { customers, monthlyClosings: [], expenses: [] };
  state = updateCustomerProfile(state, result.savedId, {
    connectionFee: result.fee, connectionFeeCollected: result.collected
  }, REF);
  state = updateCustomerProfile(state, result.savedId, {
    connectionFee: result.previous.fee ?? null,
    connectionFeeCollected: result.previous.collected ?? null
  }, REF);
  const restored = state.customers.find((c) => c.id === 'fake-1');
  assert.deepEqual([restored.connectionFee, restored.connectionFeeCollected], [20000, 5000]);

  // Unknown edit ka undo record-nahi (null) bhi wapas lata hai.
  const edit = applyInstallationPendingEdit(customers, 'fake-3', { pending: '6000', paid: '' });
  assert.equal(edit.previous.collected, null);
  state = updateCustomerProfile(state, edit.savedId, {
    connectionFee: edit.fee, connectionFeeCollected: edit.collected
  }, REF);
  state = updateCustomerProfile(state, edit.savedId, {
    connectionFee: edit.previous.fee ?? null,
    connectionFeeCollected: edit.previous.collected ?? null
  }, REF);
  assert.equal(state.customers.find((c) => c.id === 'fake-3').connectionFeeCollected, null);
});

function closingState() {
  return {
    customers: [
      {
        id: 'fake-1', name: 'Pattern One', archived: false,
        connectionFee: 20000, connectionFeeCollected: 5000,
        bills: [
          { month: '2026-12', dueAmount: 2000, payments: [{ id: 'p1', amount: 500, date: '2026-12-10', method: 'Cash' }] },
          { month: '2026-11', dueAmount: 1000, payments: [] }
        ],
        manualBaqaya: [{ id: 'MBQ-1', amount: 700, date: '2026-10-01', createdAt: '2026-10-01T00:00:00.000Z' }]
      },
      {
        id: 'fake-2', name: 'Pattern Two', archived: true,
        connectionFee: 10000, connectionFeeCollected: 0,
        bills: [{ month: '2026-12', dueAmount: 9999, payments: [] }],
        manualBaqaya: []
      },
      {
        id: 'fake-3', name: 'Pattern Three', archived: false,
        connectionFee: null, connectionFeeCollected: null,
        bills: [{ month: '2026-12', dueAmount: null, payments: [] }],
        manualBaqaya: []
      }
    ],
    expenses: [],
    monthlyClosings: [{ month: '2026-11', pending: 1000 }]
  };
}

test('B22 closing: archived live = snapshot, allocation na mile poori due nahi', () => {
  const state = closingState();
  const breakdown = duesBreakdown(state, REF);
  // Live: sirf fake-1 ka Dec baqaya 1500; archived 9999 aur
  // unpriced bill bahar.
  assert.equal(breakdown.thisMonthCents, 150000);
  // Snapshot wahi figure — closing par live badalta nahi.
  const snapshot = buildMonthlyClosingSnapshot(state, '2026-12', REF);
  assert.equal(snapshot.pending, 1500);
  assert.equal(snapshot.pending, breakdown.thisMonthCents / 100);
  assert.equal(snapshot.pendingBillCount, 1);
  // currentMonthDue alag purana figure hai (archived shamil pin
  // barqarar) — closing live woh nahi, duesBreakdown hai.
  assert.equal(monthPendingCents(state, '2026-12').pendingCents, 150000);
  // Allocation bilkul na mile to 0, poori due kabhi nahi gharri.
  const noAlloc = monthPendingCents(state, '2026-12', { byCustomerMonth: new Map() });
  assert.deepEqual(noAlloc, { pendingCents: 0, pendingBillCount: 0 });
  // Purana Total Dues invariant barqarar (archived bahar, manual andar).
  assert.equal(calculateDashboard(state, REF).totalDue, breakdown.oldTotalCents / 100);
  assert.equal(breakdown.oldTotalCents, 150000 + 100000 + 70000);
});

test('B22 closing cumulative label saaf, ab-bhi-baqaya alag satar', () => {
  const state = closingState();
  const report = monthlyClosingReport(state, 1500, REF);
  assert.deepEqual(report.rows.map((r) => [r.month, r.pending, r.cumulative, r.saved]), [
    ['2026-11', 1000, 1000, true],
    ['2026-12', 1500, 2500, false]
  ]);
  const en = installPendingDashboardHtml({ state, lang: 'en', referenceDate: REF });
  assert.match(en, /Mahina-aakhir pending/);
  assert.match(en, /Sab mahinon ke pending ka jama \(adaigi se kam nahi hota\)/);
  assert.match(en, /Ab bhi kul baqaya \(live\)/);
  assert.match(en, /adaigi se kam nahi hota; ab bhi baqaya alag satar mein hai/);
  // Headline cumulative nahi, ab-bhi-baqaya hai (3200).
  assert.match(en, /Monthly closing report<\/strong> · Ab bhi kul baqaya \(live\) <strong>PKR 3,200<\/strong>/);
  // Edit hint: dirty-field + khaali matlab saaf.
  assert.match(en, /Sirf badla hua khaana gina jata hai/);
  assert.match(en, /Khaali khaana matlab 0/);
  const ur = installPendingDashboardHtml({ state, lang: 'ur', referenceDate: REF });
  assert.match(ur, /تمام مہینوں کے بقایا کا مجموعہ \(ادائیگی سے کم نہیں ہوتا\)/);
  assert.match(ur, /اب بھی کل بقایا \(لائیو\)/);
  assert.match(ur, /صرف بدلا ہوا خانہ گنا جاتا ہے/);
});

test('B22 wiring pins: confirm/undo app.js mein, dashboard.css achhooti, i18n parity', () => {
  const app = read('app.js');
  const nav = read('nav-language.js');
  const css = read('dashboard.css');
  // Clear hamesha confirm, naam subject, purana→naya line.
  assert.match(app, /const needsConfirm = isClear \|\| result\.feeChanged/);
  // Batch23: confirm pehchan #number + naam + Urdu naam hai.
  assert.match(app, /subject: installPendingRowSubject\(result\.row\)/);
  assert.match(app, /t\('b22_confirm_line', langNow/);
  // Undo purani fee/collected wapas likhta hai.
  assert.match(app, /actionLabel: t\('b22_undo', langNow\)/);
  assert.match(app, /connectionFee: prev\.fee \?\? null/);
  assert.match(app, /connectionFeeCollected: prev\.collected \?\? null/);
  // Style module se inject hota hai; dashboard.css mein b21/b22 nahi.
  assert.ok(!css.includes('b21-') && !css.includes('b22-'));
  // b22 keys EN+UR dono mein barabar.
  const keys = [...nav.matchAll(/^\s+(b22_[a-z_]+):/gm)].map((m) => m[1]);
  const counts = {};
  for (const key of keys) counts[key] = (counts[key] || 0) + 1;
  assert.ok(Object.keys(counts).length >= 10, JSON.stringify(counts));
  assert.ok(Object.values(counts).every((count) => count === 2), JSON.stringify(counts));
});
