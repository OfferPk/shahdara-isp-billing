// Batch31 Dashboard + app.js canonical satrein (Chief, 2026-12-31):
// (1) Dashboard priced bill ek canonical gate par — dueAmount
// '1,500'/'۱۵۰۰' priced hai (bridge billed 150000c, unpriced 0,
// unpaid 1), kachra/boolean/negative unpriced, flagged zero priced.
// Core ka isPricedBill QC slot mein canonical ho raha hai; yahan gate
// canonicalMoneyCents par hai, integrator core export se milan karega
// (Month billed/rate core snapshot se aata hai, woh QC slot ka hai).
// (2) app.js voided har jagah isVoidedPayment (Transactions row par
// canonical transaction.voided), archived isArchivedCustomer, free
// isFreeCustomer (true/1/'true'/'1'/'yes'; likha 'false' zinda/free
// nahi), balance reply rakam canonicalMoneyCents. Derived boolean
// satrein (notebook entry, transaction.archived, report row.archived)
// achhooti. Pattern-fake sirf — asal data/number kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateDashboardKpis, calculateMonthBridge } from '../dashboard.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-10T07:00:00Z'); // 12:00 PKT, 10 Dec

const stateWithBill = (bill) => ({
  customers: [{
    id: 'fake-1', name: 'Pattern Fake', customerNumber: 9001,
    phone: '03000000000', mohalla: 'CHARYAA', area: 'CHARYAA',
    serviceStatus: 'active', connectionDate: '2026-01-01',
    bills: [{ month: '2026-12', dueDate: '2026-12-05', payments: [], ...bill }]
  }]
});

// ---- Fix 1: dashboard priced gate canonical ----

test('B31 fix1: dueAmount 1,500 comma/Urdu shakl priced — bridge billed 150000c, unpriced 0, unpaid 1', () => {
  for (const dueAmount of ['1,500', '۱۵۰۰', '١٥٠٠', 1500, '1500']) {
    const state = stateWithBill({ dueAmount });
    const kpis = calculateDashboardKpis(state, REF);
    assert.equal(kpis.unpricedBillsCount, 0, `dueAmount=${JSON.stringify(dueAmount)} unpriced nahi`);
    assert.equal(kpis.unpaidBillsCount, 1, 'unpaid 1');
    assert.equal(kpis.totalCurrentMonthBills, 1);
    const bridge = calculateMonthBridge(state, '2026-12');
    assert.equal(bridge.kpiBilledCents, 150000, 'bridge KPI billed poora 1500');
    assert.equal(bridge.reportsBilledCents, 150000, 'reports billed bhi wahi sach');
    assert.equal(bridge.billedDifferenceCents, 0, 'billed farq zero');
  }
});

test('B31 fix1: kachra/boolean/negative/khaali dueAmount unpriced, bridge billed 0', () => {
  for (const dueAmount of ['abc', '12abc', true, -5, 0, null, undefined, '']) {
    const state = stateWithBill({ dueAmount });
    const kpis = calculateDashboardKpis(state, REF);
    assert.equal(kpis.unpricedBillsCount, 1, `dueAmount=${JSON.stringify(dueAmount)} unpriced`);
    assert.equal(kpis.unpaidBillsCount, 0);
    assert.equal(calculateMonthBridge(state, '2026-12').kpiBilledCents, 0);
  }
});

test('B31 fix1: flagged zero bill priced rehta hai — paid 1, unpriced 0, billed 0', () => {
  const state = stateWithBill({ dueAmount: 0, isZeroPriced: true });
  const kpis = calculateDashboardKpis(state, REF);
  assert.equal(kpis.unpricedBillsCount, 0);
  assert.equal(kpis.paidBillsCount, 1);
  assert.equal(calculateMonthBridge(state, '2026-12').kpiBilledCents, 0);
});

test('B31 fix1: dashboard dono jagah ek isPricedBill gate, purana Number gate ghayab', () => {
  const dash = read('dashboard.js');
  assert.ok(dash.includes('isPricedBill,') && !dash.includes('function isPricedBill(bill)'), 'core canonical gate import, local naqal ghayab');
  assert.ok(read('core.js').includes('export function isPricedBill(bill)') &&
    read('core.js').includes('const cents = canonicalMoneyCents(bill?.dueAmount);'),
    'core gate canonicalMoneyCents par, dashboard wahi import karta hai');
  assert.ok(dash.includes('const pricedCentsOf = (bill) => (isPricedBill(bill) ? bridgeCentsOf(bill.dueAmount) : null);'),
    'bridge pricedCentsOf wahi gate');
  assert.ok(dash.includes('if (!isPricedBill(bill)) {'), 'unpriced ulta wahi gate');
  assert.ok(!dash.includes('Number(bill.dueAmount) <= 0'), 'purana ulta Number gate nahi');
  assert.ok(!dash.includes('const amount = Number(bill?.dueAmount);'), 'purana priced Number gate nahi');
});

// ---- Fix 2/3: app.js voided canonical ----

test('B31 fix2/3: app.js mein voided === true / !== true kahin nahi, har feeder isVoidedPayment', () => {
  const app = read('app.js');
  assert.ok(!app.includes('voided === true'), 'bare === true voided ghayab');
  assert.ok(!app.includes('voided !== true'), 'bare !== true voided ghayab');
  // Recent draft, autoPackage, proof meta, receipt history badge.
  assert.ok(app.includes('voided: isVoidedPayment(payment), billAmount: receiptData.nominalPrice'),
    'Recent draft canonical');
  assert.ok(app.includes('if (isVoidedPayment(payment)) return {};'), 'autoPackageFieldForDraft canonical');
  assert.ok(app.includes("${isVoidedPayment(payment) ? ' · VOID' : ''}"), 'proof meta canonical');
  assert.ok(app.includes("${isVoidedPayment(payment) ? ` · ${escapeHtml(t('prof_hist_void_badge'))}` : ''}"),
    'receipt history badge truthiness nahi, canonical');
  // Feeder satrein: collector, campaign, at-risk, slip, balance
  // reply, pucho, preclose, unusual, method recon.
  assert.ok(app.includes('.filter((p) => p && !isVoidedPayment(p))') && app.includes('canonicalPaymentDate(p.date)'),
    'at-risk canonical (Batch33: voided + tareekh dono canonical)');
  assert.ok(app.includes('voided: isVoidedPayment(p),'), 'unusual canonical');
  const feederCount = (app.match(/voided: isVoidedPayment\(payment\),/g) || []).length;
  assert.ok(feederCount >= 5, `collector/campaign/slip/pucho/method-recon feeder canonical (${feederCount})`);
  assert.ok(app.includes('if (!payment || isVoidedPayment(payment)) continue;'), 'preclose canonical');
});

test('B31 fix2: Transactions badge/gate row ke canonical transaction.voided par, derived archived achhoota', () => {
  const app = read('app.js');
  assert.ok(!app.includes('savedPayment?.voided'), 'savedPayment raw voided nahi parha jata');
  const rowVoided = (app.match(/transaction\.voided \?/g) || []).length;
  assert.equal(rowVoided, 3, 'VOID badge + voidBadgeMarkup + edit/delete/void gate, teeno row canonical');
  assert.ok(app.includes("const archivedBadge = transaction.archived === true"),
    'derived transaction.archived achhoota');
  assert.ok(app.includes("entry.voided ? t('notebook_voided')"), 'derived notebook entry.voided achhoota');
  assert.ok(app.includes('row.archived ?'), 'derived report row.archived achhoota');
});

test('B31 fix3: balance reply voided canonical + rakam canonicalMoneyCents', () => {
  const app = read('app.js');
  assert.ok(app.includes('canonicalBillMonth, canonicalMoneyCents'), 'canonicalMoneyCents import core se');
  assert.ok(app.includes('const amountCents = canonicalMoneyCents(payment.amount);'),
    "balance reply '1,500' rakam bhi parhta hai");
  assert.ok(app.includes('if (!date || amountCents === null || amountCents <= 0) continue;'));
  assert.ok(app.includes('lastPayment = { amount: amountCents / 100, date };'));
});

// ---- Fix 4: app.js archived/free canonical ----

test('B31 fix4: isFreeCustomer canonical pehchan, mark-paid/baqaya archived+free dono canonical', () => {
  const app = read('app.js');
  assert.ok(app.includes('function isFreeCustomer(customer) {'), 'free pehchan helper');
  assert.ok(app.includes("['true', '1', 'yes'].includes(value.trim().toLowerCase())"),
    "free qaida core jaisa, likha 'false' free nahi");
  const markPaid = (app.match(/isArchivedCustomer\(customer\) \|\| isFreeCustomer\(customer\)/g) || []).length;
  assert.ok(markPaid >= 3, `canMarkMonthPaid + onMarkMonthPaid + additional-pending canonical (${markPaid})`);
  assert.ok(app.includes('const canAdd = !isArchivedCustomer(customer) && !isFreeCustomer(customer);'),
    'manual baqaya canAdd canonical');
  assert.ok(app.includes('{ archived: isArchivedCustomer(customer) }'), 'baqaya section archived canonical');
  assert.ok(!app.includes('customer.archived === true || customer.isFreeConnection === true'),
    'mark-paid bare archived/free jodi ghayab');
  assert.ok(!app.includes('const canAdd = !customer.archived && customer.isFreeConnection !== true;'),
    'baqaya canAdd bare archived/free ghayab');
});

test('B31 fix4: archived raw satrein canonical — void summary, feeder, Customers/profile', () => {
  const app = read('app.js');
  assert.ok(!app.includes("${customer.archived === true ? ` · ${t('bill_row_archived')}`"),
    'void summary bare archived === true ghayab');
  assert.ok(app.includes("${isArchivedCustomer(customer) ? ` · ${t('bill_row_archived')}` : ''}"),
    'void summary canonical');
  assert.ok(app.includes('const archivedWithoutBill = isArchivedCustomer(customer) && !bill;'),
    'profile history canonical');
  assert.ok(app.includes('${isArchivedCustomer(customer) ? ` · ${t(\'cust_card_archived\')}` : \'\'}'),
    'global search badge canonical');
  assert.ok(app.includes('options.filter((c) => !isArchivedCustomer(c) ||'), 'upstream options canonical');
  assert.ok(app.includes('if (customer && !isArchivedCustomer(customer)) qc.open(customer.id);'),
    'add-payment QC gate canonical');
  assert.ok(app.includes('if (customer && !isArchivedCustomer(customer) && typeof qc?.open'),
    'current-bill shortcut canonical');
  assert.ok(app.includes('${isArchivedCustomer(customer) ? escapeHtml(t(\'addcust_dup_archived\')) : \'\'}'),
    'duplicate match badge canonical');
  // Feeder truthiness: at-risk, pucho, preclose, unusual, method recon.
  const feederFilter = (app.match(/filter\(\(c\) => !isArchivedCustomer\(c\)\)/g) || []).length;
  assert.ok(feederFilter >= 2, `at-risk + pucho feeder canonical (${feederFilter})`);
  const feederSkip = (app.match(/if \(isArchivedCustomer\(customer\)\) continue;/g) || []).length;
  assert.ok(feederSkip >= 3, `preclose + unusual + method-recon canonical (${feederSkip})`);
});
