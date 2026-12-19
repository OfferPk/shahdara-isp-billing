// Dues List JS batch (slot5 refill2057-b): nav-accessibility + phase3 +
// telecom-charts guards. Pattern-fake data only; no real customer data.
// Lane note: help-guide/lazy-telecom were claimed first, then dropped at
// push when open PRs #3084/#3086/#3087 were found holding them; this lane
// is file-disjoint from every open/parked PR at claim-swap and push.
// 20 counted fixes, one pin each (probe orig 0/20 -> patched 20/20):
//  A1 announcePaymentSuccess Urdu-digit/comma amount folds to PKR figure
//  A2 announcePaymentSuccess forged receipt (negative/Infinity) never
//     announced; placeholder name/receipt never spoken
//  A3 announceToScreenReader priority fold + NaN timeout safe default
//  A4 getFocusableElements excludes aria-hidden/inert/tabindex<-1 controls
//  A5 isLabelledControl placeholder aria-label / missing labelledby not labelled
//  A6 labelFormControls "Example:" placeholder refused; one broken control
//     does not stop the rest being labelled
//  A7 ensureDialogAccessibleName whitespace label + placeholder heading repaired
//  P1 pktDate/sixMonths invalid reference date folds to today, never throws
//  P2 addMonths Urdu-digit month folds; invalid month/step refused
//  P3 expense amount Urdu digits fold; boolean/hex amounts refused
//  P4 canonicalPackage Urdu digits + leading-zero speed fold to one package
//  P5 canonicalMohalla placeholder refused; bidi characters fold
//  P6 outstandingAtMonthEnd forged payment/due money never inflates dues
//  P7 paymentEntries forged state/customer/bill/payment shapes never throw
//  P8 payroll summary impossible calendar dates never count as workdays
//  T1 renderTelecomCharts null state/options never throws
//  T2 renderTelecomCharts invalid referenceDate folds to today
//  T3 one telecom chart throwing does not kill the remaining charts
//  T4 renderTelecomCharts without a document returns cleanly
//  T5 renderTelecomCharts reports how many charts rendered
import test from 'node:test';
import assert from 'node:assert/strict';
import * as a11y from '../nav-accessibility.js';
import * as p3 from '../phase3.js';

const el = (attrs = {}) => ({
  attrs, hidden: false, style: {}, textContent: '',
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
  setAttribute(k, v) { this.attrs[k] = String(v); },
  removeAttribute(k) { delete this.attrs[k]; },
  closest() { return null; },
});
const throws = (fn) => { try { fn(); return false; } catch { return true; } };

test('A1 announcePaymentSuccess Urdu-digit amount folds', () => {
  const m = a11y.announcePaymentSuccess(
    { amount: '۱٬۵۰۰', customerName: 'Pattern Fake', receiptNumber: 'R-1' },
    { language: 'en', doc: null },
  );
  assert.ok(m.includes('PKR 1,500') && !m.includes('NaN'));
});

test('A2 announcePaymentSuccess forged receipt never announced', () => {
  assert.equal(a11y.announcePaymentSuccess({ amount: -5, customerName: 'TODO' }, { doc: null }), '');
  assert.equal(a11y.announcePaymentSuccess({ amount: Infinity, customerName: 'X' }, { doc: null }), '');
  const ok = a11y.announcePaymentSuccess({ amount: 500, customerName: ' TODO ' }, { doc: null });
  assert.ok(ok.includes('subscriber') && !ok.includes('TODO') && !ok.includes('Receipt #'));
});

test('A3 announce priority fold and NaN timeout safe', () => {
  const regions = {};
  const doc = {
    body: { appendChild(n) { regions[n.id] = n; } },
    createElement: () => el(),
    getElementById: id => regions[id] || null,
  };
  assert.equal(a11y.announceToScreenReader('Dues alert', { priority: ' Assertive ', timeout: NaN, doc }), 'Dues alert');
  assert.equal(regions[a11y.A11Y_ALERT_REGION_ID].textContent, 'Dues alert');
});

test('A4 getFocusableElements excludes aria-hidden/inert/tabindex-2', () => {
  const good = el(); good.tagName = 'BUTTON';
  const hidden = el(); hidden.closest = s => (s.includes('aria-hidden') ? {} : null);
  const inert = el(); inert.closest = s => (s.includes('inert') ? {} : null);
  const neg = el({ tabindex: '-2' });
  const out = a11y.getFocusableElements({ querySelectorAll: () => [good, hidden, inert, neg] });
  assert.deepEqual(out, [good]);
});

test('A5 isLabelledControl placeholder/missing labelledby not labelled', () => {
  const container = { querySelectorAll: () => [], getElementById: () => null };
  assert.equal(a11y.isLabelledControl(el({ 'aria-label': ' TODO ' }), container), false);
  assert.equal(a11y.isLabelledControl(el({ 'aria-labelledby': 'missingId' }), container), false);
});

test('A6 labelFormControls example placeholder refused, bad control isolated', () => {
  const bad = { type: 'text', getAttribute() { throw new Error('boom'); }, closest: () => null };
  const good = el({ placeholder: 'Example: 0300-0000000', title: 'Customer phone' });
  good.type = 'tel'; good.closest = () => null;
  const container = { querySelectorAll: s => (s === 'label' ? [] : [bad, good]) };
  assert.equal(a11y.labelFormControls(container), 1);
  assert.equal(good.attrs['aria-label'], 'Customer phone');
});

test('A7 ensureDialogAccessibleName whitespace/placeholder repaired', () => {
  const d = el({ 'aria-label': '   ' }); d.id = 'duesListDialog';
  d.querySelector = () => ({ textContent: 'TODO' });
  assert.equal(a11y.ensureDialogAccessibleName(d), true);
  assert.equal(d.attrs['aria-label'], 'Dues List Dialog');
});


test('P1 pktDate invalid date folds to today, never throws', () => {
  assert.match(p3.pktDate(new Date('garbage')), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(p3.sixMonths('garbage').length, 6);
});

test('P2 addMonths Urdu-digit month folds, invalid refused', () => {
  assert.equal(p3.addMonths('۲۰۲۶-۰۱', 1), '2026-02');
  assert.ok(throws(() => p3.addMonths('2026-13', 1)));
  assert.ok(throws(() => p3.addMonths('2026-01', 1.5)));
  assert.ok(throws(() => p3.addMonths('garbage', 1)));
});

test('P3 expense amount Urdu folds, boolean/hex refused', () => {
  const s = { expenses: [] };
  const ok = p3.addExpense(s, { date: '2026-09-01', amount: '۵۰۰', category: 'Electricity' });
  assert.equal(ok.expenses[0].amount, 500);
  assert.ok(throws(() => p3.addExpense(s, { date: '2026-09-01', amount: true, category: 'Electricity' })));
  assert.ok(throws(() => p3.addExpense(s, { date: '2026-09-01', amount: '0x10', category: 'Electricity' })));
});

test('P4 canonicalPackage Urdu digits and leading zero fold', () => {
  assert.equal(p3.canonicalPackage('۱۵ Mbps').key, '15mbps-unlimited');
  assert.equal(p3.canonicalPackage('015 Mbps').key, '15mbps-unlimited');
  assert.equal(p3.canonicalPackage('۵ Mbps').label, '5 Mbps');
});

test('P5 canonicalMohalla placeholder refused, bidi folds', () => {
  assert.equal(p3.canonicalMohalla('TODO'), null);
  assert.equal(p3.canonicalMohalla('N/A'), null);
  assert.equal(p3.canonicalMohalla('BAN\u202eII').key, p3.canonicalMohalla('BANII').key);
});

test('P6 outstanding forged payment/due money never inflates dues', () => {
  const state = { customers: [{ id: 'C1', bills: [
    { month: '2026-09', dueAmount: 1000, payments: [
      { id: 'p1', date: '2026-09-10', amount: -500 },
      { id: 'p2', date: '2026-09-11', amount: true },
      { id: 'p3', date: '2026-09-12', amount: '۴۰۰' },
    ] },
    { month: '2026-08', dueAmount: true, payments: [] },
  ] }] };
  assert.equal(p3.outstandingAtMonthEnd(state, '2026-09', new Date('2026-09-30T00:00:00Z')).total, 600);
});

test('P7 paymentEntries forged shapes never throw', () => {
  assert.deepEqual(p3.paymentEntries(null), []);
  const b = p3.paymentEntries({ customers: [null, { id: 'C1', bills: 'nope' },
    { id: 'C2', bills: [{ month: '2026-09', payments: [null, { id: 'p1', amount: 100, date: '2026-09-01' }] }] }] });
  assert.equal(b.length, 1);
});

test('P8 payroll summary impossible dates never count', () => {
  const s = p3.buildManualPayrollSummary(
    { saadAttendanceDays: ['2026-09-01', '2026-09-31'], umairWorkdays: ['2026-09-02', '2026-02-30', '2026-09-03'] },
    '2026-09');
  assert.equal(s.attendanceDayCount, 1);
  assert.equal(s.umairWorkdayCount, 2);
  assert.equal(s.umairMonthlyExpense, 2000);
});

// Telecom charts render into a fake document installed before import.
const chartEls = {};
let badSetter = false;
globalThis.document = {
  documentElement: { getAttribute: () => 'light' },
  getElementById(id) {
    if (!(id in chartEls)) {
      chartEls[id] = { id, dataset: {}, _html: '',
        set innerHTML(v) { if (badSetter && id === 'dashboardOtdrChart') throw new Error('boom'); this._html = v; },
        get innerHTML() { return this._html; },
        addEventListener() {} };
    }
    return chartEls[id];
  },
};
const tc = await import('../telecom-charts.js');

test('T1 renderTelecomCharts null state/options never throws', () => {
  tc.renderTelecomCharts(null, new Date(), null);
});

test('T2 renderTelecomCharts invalid referenceDate folds', () => {
  tc.renderTelecomCharts({ customers: [] }, 'garbage', {});
});

test('T3 one chart throw does not kill the rest', () => {
  badSetter = true;
  try { tc.renderTelecomCharts({ customers: [] }, new Date(), {}); }
  finally { badSetter = false; }
  assert.ok(String(chartEls.dashboardSolarChart?._html || '').length > 0);
});

test('T4 renderTelecomCharts without document returns cleanly', () => {
  const saved = globalThis.document;
  delete globalThis.document;
  try { assert.equal(tc.renderTelecomCharts({ customers: [] }, new Date(), {}), 0); }
  finally { globalThis.document = saved; }
});

test('T5 renderTelecomCharts reports rendered count', () => {
  const n = tc.renderTelecomCharts({ customers: [] }, new Date(), {});
  assert.ok(typeof n === 'number' && n > 0);
});
