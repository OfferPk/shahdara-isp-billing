// Dues aging trio re-audit 2 batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dashboard-dues-aging.js';
import * as O from '../dashboard-overdue-list.js';
import * as U from '../dashboard-upcoming-dues.js';
const t = (name, fn) => test(name, () => assert.equal(fn(), true));
const REF = new Date('2026-12-20T12:00:00+05:00');
const cust = (o = {}) => ({ id: 'Fake-1', name: 'Pattern Fake', mohalla: 'Fake Mohalla', bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: 1500, status: 'pending', payments: [] }], ...o });
const up = { month: '2026-12', dueDate: '2026-12-21', dueAmount: 1500, status: 'pending', payments: [] };
const thrower = (obj, prop) => { Object.defineProperty(obj, prop, { get() { throw new Error('g'); } }); return obj; };

t('1 aging placeholder name/phone/area fall back, never shown raw', () => {
  const r = A.calculateDuesAgingBreakdown({ customers: [cust({ name: '—', area: '—', mohalla: '-' })] }, REF);
  const brief = A.generateDuesAgingBriefing({ totalOutstanding: 100, totalAccounts: 1, customers: [{ name: 'Pattern Fake', area: 'Fake', totalDue: 100, oldestOverdueDays: 5, phone: 'N/A' }], buckets: [], areas: [] }, REF);
  return r.customers[0].name === 'Unnamed' && r.customers[0].area === 'Unassigned' && brief.includes('No phone');
});
t('2 overdue/upcoming placeholder name and mohalla fall back to area/unnamed', () => {
  const od = O.calculateOverdueList({ customers: [cust({ mohalla: '—', area: 'Fake Area' })] }, REF);
  const uc = U.calculateUpcomingDues({ customers: [cust({ mohalla: 'N/A', area: 'Fake Area', bills: [up] })] }, REF);
  const odHtml = O.overdueListSectionHtml({ rows: [{ customerName: '-', mohalla: '—', daysOverdue: 3, oldestDueLabel: '10 Nov 2026', amountCents: 10000 }] });
  const ucHtml = U.upcomingDuesSectionHtml({ days: [{ label: '21 Dec 2026', dayTotalCents: 10000, bills: [{ customerName: 'N/A', mohalla: '—', month: '2026-12', amountCents: 10000 }] }] });
  return od.rows[0].mohalla === 'Fake Area' && uc.days.flatMap((d) => d.bills)[0].mohalla === 'Fake Area'
    && !odHtml.includes('>-<') && !ucHtml.includes('N/A') && !ucHtml.includes('—');
});
t('3 slash/dot YMD due dates read exactly across the trio', () =>
  A.formatDateYmd(A.parseBillDueDate({ month: '2026-11', dueDate: '2026/11/10' })) === '2026-11-10'
  && O.calculateOverdueList({ customers: [cust({ bills: [{ month: '2026-11', dueDate: '2026/11/10', dueAmount: 1500, payments: [] }] })] }, REF).rows.length === 1
  && U.calculateUpcomingDues({ customers: [cust({ bills: [{ ...up, dueDate: '2026.12.21' }] })] }, REF).totalCount === 1
  && U.addDaysYmd('2026/12/31', 1) === '2027-01-01' && U.formatDayLabel('2026/11/05') === '5 Nov 2026');
t('4 slash month read and allocation still found under the raw month key', () => {
  const bill = { month: '2026/11', dueDate: '2026-11-10', dueAmount: 1500, payments: [{ amount: 500 }] };
  return O.calculateOverdueList({ customers: [cust({ bills: [bill] })] }, REF).totalCents === 100000
    && A.calculateDuesAgingBreakdown({ customers: [cust({ bills: [bill] })] }, REF).totalOutstanding === 1000;
});
t('5 currency-alias amount strings read across the trio', () =>
  O.calculateOverdueList({ customers: [cust({ bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: 'Rs. 1,500', payments: [] }] })] }, REF).totalCents === 150000
  && U.calculateUpcomingDues({ customers: [cust({ bills: [{ ...up, dueAmount: 'PKR 1500' }] })] }, REF).totalCents === 150000
  && A.calculateDuesAgingBreakdown({ customers: [cust({ bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: '1500/-', payments: [] }] })] }, REF).totalOutstanding === 1500);
t('6 csv fullwidth and zero-width formula prefixes defused', () => {
  const csv = A.generateDuesAgingCsv({ customers: [{ id: '1', name: '＝Pattern', mohalla: '＋Fake', area: '@Fake', totalDue: 1, unpaidBills: [] }, { id: '2', name: '\u200b=Pattern', totalDue: 1, unpaidBills: [] }], buckets: [] }, REF);
  return csv.includes("'＝Pattern") && csv.includes("'＋Fake") && !csv.includes('"\u200b=');
});
t('7 briefing unicode line separators and bidi controls cannot inject', () => {
  const brief = A.generateDuesAgingBriefing({ customers: [{ name: 'Pattern\u2028FAKE\u202eLine', area: 'Fake', totalDue: 1, oldestOverdueDays: 1, phone: '0300' }], buckets: [], areas: [] }, REF);
  return !brief.includes('\u2028') && !brief.includes('\u202e');
});
t('8 csv tatweel and soft hyphen stripped from names', () => {
  const csv = A.generateDuesAgingCsv({ customers: [{ id: '1', name: 'Pat\u0640tern\u00adFake', totalDue: 1, unpaidBills: [] }], buckets: [] }, REF);
  return !csv.includes('\u0640') && !csv.includes('\u00ad') && csv.includes('PatternFake');
});
t('9 throwing getters in forged summaries never crash section/svg/csv/briefing', () =>
  typeof O.overdueListSectionHtml({ rows: [thrower({}, 'daysOverdue')] }) === 'string'
  && typeof A.renderDuesAgingSvg(thrower({ totalOutstanding: 100 }, 'buckets')) === 'string'
  && typeof A.generateDuesAgingCsv({ customers: [thrower({}, 'unpaidBills')], buckets: [] }, REF) === 'string'
  && typeof A.generateDuesAgingBriefing({ customers: [thrower({}, 'name')], buckets: [], areas: [] }, REF) === 'string'
  && A.parseBillDueDate(thrower({ month: '2026-11' }, 'dueDate')) !== null);
t('10 render setter and closest throwers never crash', () => {
  const bad = {}; Object.defineProperty(bad, 'textContent', { set() { throw new Error('s'); } });
  O.renderOverdueList({ getElementById: (id) => (id === 'dolOverdueTotal' ? bad : null) }, { totalCents: 100, rows: [] });
  const els = { dudSevenDayTotal: { textContent: '', closest() { throw new Error('c'); } }, dudSevenDayLine: {}, dudUpcomingDays: {}, dudUpcomingEmpty: {} };
  U.renderUpcomingDues({ getElementById: (id) => els[id] || null }, { totalCents: 0, startDate: '2026-12-20', endDate: '2026-12-26', days: [] });
  return true;
});
t('11 forged totals recomputed from rows/bills, never displayed', () => {
  const els = { dolOverdueTotal: {}, dolOverdueLine: {}, dolOverdueRows: {}, dolOverdueEmpty: {} };
  O.renderOverdueList({ getElementById: (id) => els[id] || null }, { totalCents: 99999900, rows: [{ customerName: 'Pattern Fake', amountCents: 10000, daysOverdue: 2 }] });
  const html = U.upcomingDuesSectionHtml({ days: [{ label: '21 Dec 2026', dayTotalCents: 99999900, bills: [{ customerName: 'Pattern Fake', month: '2026-12', amountCents: 10000 }] }] });
  const els2 = { dudSevenDayTotal: {}, dudSevenDayLine: {}, dudUpcomingDays: {}, dudUpcomingEmpty: {} };
  U.renderUpcomingDues({ getElementById: (id) => els2[id] || null }, { totalCents: 99999900, startDate: '2026-12-20', endDate: '2026-12-26', days: [{ label: '21 Dec 2026', dayTotalCents: 99999900, bills: [{ customerName: 'Pattern Fake', month: '2026-12', amountCents: 10000 }] }] });
  return !els.dolOverdueTotal.textContent.includes('999') && !html.includes('999') && !String(els2.dudSevenDayTotal.textContent).includes('999');
});
t('12 overdue alphanumeric customer numbers sort naturally', () => {
  const mk = (id, num) => cust({ id, customerNumber: num });
  return O.calculateOverdueList({ customers: [mk('A', 'A-10'), mk('B', 'A-2')] }, REF).rows[0].customerNumber === 'A-2';
});
t('13 aging customer and area sort ties break by name', () => {
  const r = A.calculateDuesAgingBreakdown({ customers: [cust({ id: '2', name: 'Zeta Fake', area: 'Zeta', mohalla: 'Zeta' }), cust({ id: '1', name: 'Alpha Fake', area: 'Alpha', mohalla: 'Alpha' })] }, REF);
  return r.customers[0].name === 'Alpha Fake' && r.areas[0].areaName === 'Alpha';
});
t('14 aging bucket PKR figures always add up to the customer total', () => {
  const c = cust({ bills: [{ month: '2026-11', dueDate: '2026-11-20', dueAmount: 0.5, payments: [] }, { month: '2026-10', dueDate: '2026-10-01', dueAmount: 0.5, payments: [] }] });
  const r = A.calculateDuesAgingBreakdown({ customers: [c] }, REF);
  return r.totalOutstanding === 1 && r.buckets.reduce((sum, b) => sum + b.totalOverdue, 0) === 1;
});
t('15 archived/free y and enabled spellings excluded across the trio', () =>
  O.calculateOverdueList({ customers: [cust({ archived: 'y' })] }, REF).rows.length === 0
  && U.calculateUpcomingDues({ customers: [cust({ archived: 'enabled', bills: [up] })] }, REF).totalCount === 0
  && A.calculateDuesAgingBreakdown({ customers: [cust({ isFreeConnection: 'y' })] }, REF).totalAccounts === 0);
t('16 canonical id dedupe folds NFC and zero-width spellings', () =>
  O.calculateOverdueList({ customers: [cust({ id: 'Fake-é' }), cust({ id: 'Fake-e\u0301' })] }, REF).rows.length === 1
  && U.calculateUpcomingDues({ customers: [cust({ id: 'Fake-1', bills: [up] }), cust({ id: 'Fake\u200b-1', bills: [up] })] }, REF).totalCount === 1);
t('17 escapeHtml throwing toString returns empty, never crashes', () =>
  A.escapeHtml({ toString() { throw new Error('x'); } }) === '');
t('18 bucket key and days-overdue read numeric and Urdu-digit strings', () =>
  A.resolveAgingBucketKey('45') === 'b31_60'
  && A.calculateDaysOverdue(new Date(Date.UTC(2026, 10, 10, 7)), '۲۰۲۶-۱۲-۲۰') === 40);
t('19 modal area options refresh drops stale areas', () => {
  const areaSelect = { options: [{ value: 'all', textContent: 'All' }, { value: 'Old Fake', textContent: 'Old Fake' }], value: 'all', dataset: {}, addEventListener() {}, appendChild(o) { this.options.push(o); }, remove(i) { this.options.splice(i, 1); } };
  const modal = { dataset: {}, addEventListener() {}, setAttribute() {}, removeAttribute() {} };
  const els = { duesAgingModal: modal, duesAgingAreaSelect: areaSelect };
  globalThis.document = { getElementById: (id) => els[id] || null, querySelectorAll: () => [], createElement: () => ({}) };
  try {
    A.setupDuesAgingModal({ customers: [cust({ area: 'New Fake', mohalla: 'New Fake' })] }, { referenceDate: REF }).refresh();
  } finally { delete globalThis.document; }
  const vals = areaSelect.options.map((o) => o.value);
  return vals.includes('New Fake') && !vals.includes('Old Fake');
});
