// Batch26 Due List (Chief, 2026-12-30):
// 1) Collect due-now seam — January bill December ki wasooli mein
//    nahi; suggested/payable sirf due bills + baqaya + charges,
//    future alag named (advance tick par hi), installation
//    Collect mein bill payment kabhi nahi.
// 2) Bill/Package Reminder onAfterChange Due card + pill taaza,
//    search/filter/scroll mehfooz.
// 3) Ek number har shakl mein ek satar; WhatsApp satar wa.me,
//    Call satar tel:, aria wohi amal, edit field mapping barqarar.
// 4) Card lafz search — waada/charges/baqaya/arrears + Urdu
//    shaklein AND-token, naam match aur exact-ID achhootay.
// 5) Chhoti: ghalat calendar waada tareekh scorer/chip/draft
//    teeno se ghayab.
// Pattern-fake only — asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const { buildSmartDuesRecovery } = await import('../owner-insights.js');
const {
  recoveryCollectSeam, recoveryPhoneLines, recoveryPhoneHref,
  recoveryCanonicalPhoneDigits, recoveryRowMatches,
  recoveryExactIdForQuery, recoveryDraftDetails,
} = await import('../owner-ui.js');
const { getCustomerPaymentDefaults } = await import('../nav-quick-collect.js');

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-30T12:00:00+05:00');
const rowsOf = (r) => r.groups.flatMap((g) => g.customers);

let n = 0;
const bill = (month, dueAmount, payments = []) => ({
  id: `b${++n}`, month, dueAmount, status: 'pending', payments,
  dueDate: `${month}-05`,
});
const cust = (id, extra = {}) => ({
  id, customerNumber: 102, name: `Pattern ${id}`, phone: '03001234567',
  mohalla: 'Pattern Mohalla', packageSpeed: '10 Mbps',
  monthlySellingAmount: 2000, serviceStatus: 'active', archived: false,
  bills: [], manualBaqaya: [], ...extra,
});

// ---------- 1) Collect due-now ----------
test('B26 Due1: seam — due-now 2000, future/installation alag named', () => {
  const seam = recoveryCollectSeam({
    customerId: 'fake-1', outstandingCents: 650000,
    dueBillDuesCents: 200000, manualBaqayaCents: 0, chargesCents: 0,
    futureBillCents: 200000, futureMonth: '2027-01',
    installationPendingCents: 250000, installationStatus: 'pending',
  });
  assert.equal(seam.dueNowCents, 200000);
  assert.equal(seam.suggestedCents, 200000);
  assert.equal(seam.payableCents, 200000);
  assert.equal(seam.futureBillCents, 200000);
  assert.equal(seam.futureMonth, '2027-01');
  assert.equal(seam.installationPendingCents, 250000);
});

test('B26 Due1: QC defaults — January suggested/payable mein nahi, installation named magar kul se bahar', () => {
  const c = cust('qc-future', {
    bills: [bill('2026-12', 2000), bill('2027-01', 2000)],
    connectionFee: 5000, connectionFeeCollected: 2500,
  });
  const d = getCustomerPaymentDefaults({ customers: [c] }, 'qc-future', REF, []);
  assert.equal(d.totalDues, 2000, 'totalDues sirf due bill');
  assert.equal(d.suggestedAmount, 2000, 'suggested 4000 nahi');
  assert.equal(d.payableTotal, 2000);
  assert.equal(d.dueNowCents, 200000);
  assert.equal(d.futureBillCents, 200000);
  assert.equal(d.futureMonth, '2027-01');
  assert.deepEqual(d.futureBills.map((b) => b.month), ['2027-01']);
  assert.equal(d.installationPendingCents, 250000);
  assert.equal(d.installationStatus, 'pending');
});

test('B26 Due1: sirf future bill — payable 0, suggested advance rakam', () => {
  const c = cust('qc-future-only', {
    bills: [
      bill('2026-12', 2000, [{ id: 'p1', amount: 2000, date: '2026-12-05', method: 'Cash' }]),
      bill('2027-01', 2000),
    ],
  });
  const d = getCustomerPaymentDefaults({ customers: [c] }, 'qc-future-only', REF, []);
  assert.equal(d.totalDues, 0);
  assert.equal(d.payableTotal, 0);
  assert.equal(d.suggestedAmount, 2000, 'advance tick ke saath future rakam');
  assert.equal(d.futureBillCents, 200000);
});

test('B26 Due1: installation unknown — pending andazay se nahi', () => {
  const c = cust('qc-install-unknown', {
    bills: [bill('2026-12', 2000)],
    connectionFee: 5000,
  });
  const d = getCustomerPaymentDefaults({ customers: [c] }, 'qc-install-unknown', REF, []);
  assert.equal(d.installationPendingCents, 0);
  assert.equal(d.installationStatus, 'unknown');
  assert.equal(d.payableTotal, 2000);
});

test('B26 Due1: seam Collect tak — owner-ui, app.js, QC named satrein (source pin)', () => {
  const ui = read('owner-ui.js');
  const app = read('app.js');
  const qc = read('nav-quick-collect.js');
  assert.ok(ui.includes('dueCollectSeam:recoveryCollectSeam(collectRow)'));
  assert.ok(app.includes('openCollect:(customerId,options)=>window.quickCollectModalController?.open?.(customerId,options)'));
  assert.ok(qc.includes('openCustomerCollectionForm(defaultCustomerId, options)'));
  assert.ok(qc.includes("t('qc_head_future_bill'"));
  assert.ok(qc.includes("t('qc_head_installation_not_bill'"));
  assert.ok(qc.includes('advance tick par hi wasool hoga'));
  assert.ok(qc.includes('Collect mein bill payment nahi banta'));
});

// ---------- 2) Reminder refresh ----------
test('B26 Due2: Bill + Package Reminder dono refreshOwnerCenter (source pin)', () => {
  const app = read('app.js');
  const hits = app.match(/onAfterChange: \(\) => \{ try \{ renderCustomers\(\); \} catch \{\} try \{ topDefaultersModalController\?\.refresh\(\); \} catch \{\} try \{ refreshOwnerCenter\(\); \} catch \{\} \}/g) ?? [];
  assert.equal(hits.length, 2, 'Bill Reminder + Package Reminder dono');
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('const recoveryScrollY='));
  assert.ok(ui.includes('window.scrollTo(0,recoveryScrollY)'), 'scroll mehfooz');
});

// ---------- 3) Phone canonical + href ----------
test('B26 Due3: 0092/92/+92/3…/03… ek hi satar, field mapping barqarar', () => {
  for (const form of ['00923001234567', '923001234567', '+92 300 1234567', '3001234567', '03001234567', '0300-1234567']) {
    assert.equal(recoveryCanonicalPhoneDigits(form), '03001234567', form);
  }
  const lines = recoveryPhoneLines({
    phone: '00923001234567', whatsappPhone: '3001234567', alternatePhone: '+923001234567',
  });
  assert.deepEqual(lines, [{ kind: 'call-whatsapp', field: 'phone', value: '00923001234567' }]);
  const two = recoveryPhoneLines({ phone: '03001234567', whatsappPhone: '00923217654321' });
  assert.deepEqual(two.map((l) => [l.kind, l.field]),
    [['call', 'phone'], ['whatsapp', 'whatsappPhone']]);
});

test('B26 Due3: WhatsApp satar wa.me, Call/Alternate tel:, aria wohi amal', () => {
  assert.equal(recoveryPhoneHref({ kind: 'whatsapp', value: '03217654321' }),
    'https://wa.me/923217654321');
  assert.equal(recoveryPhoneHref({ kind: 'whatsapp', value: '00923217654321' }),
    'https://wa.me/923217654321');
  assert.equal(recoveryPhoneHref({ kind: 'call', value: '03001234567' }), 'tel:+923001234567');
  assert.equal(recoveryPhoneHref({ kind: 'alternate', value: '3001234567' }), 'tel:+923001234567');
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('href="${escapeHtml(recoveryPhoneHref(line))}"'));
  assert.ok(ui.includes("t('due_whatsapp_aria'"), 'whatsapp aria alag');
  assert.ok(!ui.includes('<a href="tel:${escapeHtml(line.value'), 'har satar tel: nahi');
});

// ---------- 4) Card lafz search ----------
const searchRow = (extra = {}) => ({
  customerId: 'fake-1', customerNumber: 102, name: 'Pattern Ali',
  area: 'Pattern Mohalla', package: '10 Mbps', group: 'Low Priority',
  waadaDue: false, promiseDate: null, chargesCents: 0,
  manualBaqayaCents: 0, arrearsCents: 0, billArrearsCents: 0,
  installationPendingCents: 0, ...extra,
});
const searchCust = { name: 'Pattern Ali', phone: '03001234567' };
const matches = (row, query) => recoveryRowMatches(row, searchCust, { query });

test('B26 Due4: waada/charges/baqaya/arrears + Urdu token AND', () => {
  const waadaRow = searchRow({ promiseDate: '2027-01-03' });
  assert.equal(matches(waadaRow, 'waada'), true);
  assert.equal(matches(waadaRow, 'وعدہ'), true);
  assert.equal(matches(waadaRow, 'ali waada'), true);
  assert.equal(matches(searchRow(), 'waada'), false);
  assert.equal(matches(searchRow({ chargesCents: 50000 }), 'charges'), true);
  assert.equal(matches(searchRow({ chargesCents: 50000 }), 'چارجز'), true);
  assert.equal(matches(searchRow(), 'charges'), false);
  assert.equal(matches(searchRow({ manualBaqayaCents: 70000 }), 'baqaya'), true);
  assert.equal(matches(searchRow({ manualBaqayaCents: 70000 }), 'بقایا'), true);
  assert.equal(matches(searchRow({ billArrearsCents: 90000, arrearsCents: 90000 }), 'arrears'), true);
  assert.equal(matches(searchRow(), 'arrears'), false);
  // Do token = dono shartein.
  assert.equal(matches(searchRow({ promiseDate: '2027-01-03', chargesCents: 1 }), 'waada charges'), true);
  assert.equal(matches(searchRow({ promiseDate: '2027-01-03' }), 'waada charges'), false);
  assert.equal(matches(searchRow({ installationPendingCents: 1, manualBaqayaCents: 1 }), 'installation baqaya'), true);
});

test('B26 Due4: naam match barqarar, exact-ID achhoota', () => {
  assert.equal(matches(searchRow(), 'ali'), true, 'aam naam search waisa hi');
  assert.equal(recoveryExactIdForQuery('waada #102'), '102');
  assert.equal(recoveryExactIdForQuery('چارجز #102'), '102');
  assert.equal(matches(searchRow({ promiseDate: '2027-01-03' }), 'waada #102'), true);
  assert.equal(matches(searchRow(), 'waada #102'), false, 'waada shart ke baghair exact bhi nahi');
  assert.equal(matches(searchRow({ customerNumber: 777, promiseDate: '2027-01-03' }), 'waada #102'), false);
  assert.equal(matches(searchRow(), '#102'), true, 'bare exact-ID waisa hi');
});

// ---------- 5) Ghalat calendar waada ----------
test('B26 Due5: 2026-02-31 waada scorer High/chip/draft teeno se ghayab', () => {
  const c = cust('bad-waada', {
    bills: [bill('2026-12', 2000)],
    promiseDate: '2026-02-31', promiseAmount: 2000,
  });
  const row = rowsOf(buildSmartDuesRecovery({ customers: [c] }, REF, null, new Map()))
    .find((r) => r.customerId === 'bad-waada');
  assert.ok(row, 'customer list mein rehta hai');
  assert.equal(row.promiseDate, null);
  assert.equal(row.promiseAmount, null);
  assert.equal(row.waadaDue, false);
  assert.equal(row.waadaOverdue, false);
  assert.equal(row.highPriorityFloor, false, 'jhoota High floor nahi');
  const details = recoveryDraftDetails(
    { promiseDate: '2026-02-31', promiseAmount: 2000, outstanding: 2000 }, null, REF);
  assert.equal(details.promiseDate, null);
  assert.equal(details.promiseAmount, null);
  // Asal tareekh waisi ki waisi.
  const good = recoveryDraftDetails(
    { promiseDate: '2026-12-31', promiseAmount: 2000, outstanding: 2000 }, null, REF);
  assert.equal(good.promiseDate, '2026-12-31');
  assert.equal(good.promiseAmount, 2000);
});
