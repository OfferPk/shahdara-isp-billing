// Dues aging trio re-audit batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dashboard-dues-aging.js';
import * as O from '../dashboard-overdue-list.js';
import * as U from '../dashboard-upcoming-dues.js';
const t=(name,fn)=>test(name,()=>assert.equal(fn(),true));
const REF = new Date('2026-12-20T12:00:00+05:00');
const cust = (o = {}) => ({ id: 'Fake-1', name: 'Pattern Fake', mohalla: 'Fake Mohalla', bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: 1500, status: 'pending', payments: [] }], ...o });
const upBill = { month: '2026-12', dueDate: '2026-12-21', dueAmount: 1500, status: 'pending', payments: [] };
const evilState = () => { const s = {}; Object.defineProperty(s, 'customers', { get() { throw new Error('g'); } }); return s; };
const badBills = () => { const c = { id: 'bad', name: 'P' }; Object.defineProperty(c, 'bills', { get() { throw new Error('b'); } }); return c; };

t('1 overdue strict flags: false-string alive, on/1 excluded', () =>
  O.calculateOverdueList({ customers: [cust({ archived: 'false' })] }, REF).rows.length === 1 &&
  O.calculateOverdueList({ customers: [cust({ isFreeConnection: 'false' })] }, REF).rows.length === 1 &&
  O.calculateOverdueList({ customers: [cust({ archived: 'on' })] }, REF).rows.length === 0 &&
  O.calculateOverdueList({ customers: [cust({ isFreeConnection: 1 })] }, REF).rows.length === 0);
t('2 upcoming strict flags: false-string alive, true-string/on free excluded', () =>
  U.calculateUpcomingDues({ customers: [cust({ archived: 'false', bills: [upBill] })] }, REF).totalCount === 1 &&
  U.calculateUpcomingDues({ customers: [cust({ isFreeConnection: 'true', bills: [upBill] })] }, REF).totalCount === 0 &&
  U.calculateUpcomingDues({ customers: [cust({ isFreeConnection: 'on', bills: [upBill] })] }, REF).totalCount === 0);
t('3 aging strict flags: false-string alive, 1/on free excluded', () =>
  A.calculateDuesAgingBreakdown({ customers: [cust({ archived: 'false' })] }, REF).totalAccounts === 1 &&
  A.calculateDuesAgingBreakdown({ customers: [cust({ isFreeConnection: 1 })] }, REF).totalAccounts === 0 &&
  A.calculateDuesAgingBreakdown({ customers: [cust({ isFreeConnection: 'on' })] }, REF).totalAccounts === 0);
t('4 overdue canonical id dedupe case/space/leading-zero', () =>
  O.calculateOverdueList({ customers: [cust(), cust({ id: ' fake-1 ' })] }, REF).rows.length === 1 &&
  O.calculateOverdueList({ customers: [cust({ id: '001' }), cust({ id: '1' })] }, REF).rows.length === 1);
t('5 upcoming canonical id dedupe', () =>
  U.calculateUpcomingDues({ customers: [cust({ bills: [upBill] }), cust({ id: 'FAKE-1', bills: [upBill] })] }, REF).totalCount === 1);
t('6 aging canonical id dedupe', () =>
  A.calculateDuesAgingBreakdown({ customers: [cust(), cust({ id: ' fake-1' })] }, REF).totalAccounts === 1);
t('7 overdue invalid first bill does not block valid same-month bill', () =>
  O.calculateOverdueList({ customers: [cust({ bills: [{ month: '2026-11', dueDate: 'bad', dueAmount: 1500 }, { month: '2026-11', dueDate: '2026-11-10', dueAmount: 1500 }] })] }, REF).rows.length === 1);
t('8 upcoming outside-window first bill does not block in-window same-month bill', () =>
  U.calculateUpcomingDues({ customers: [cust({ bills: [{ month: '2026-12', dueDate: '2026-12-01', dueAmount: 1500 }, { month: '2026-12', dueDate: '2026-12-21', dueAmount: 1500 }] })] }, REF).totalCount === 1);
t('9 overdue free duplicate first does not hide paying same-id row', () =>
  O.calculateOverdueList({ customers: [cust({ isFreeConnection: true }), cust()] }, REF).rows.length === 1);
t('10 overdue throwing customers/bills getters never crash', () =>
  O.calculateOverdueList(evilState(), REF).rows.length === 0 &&
  O.calculateOverdueList({ customers: [badBills(), cust()] }, REF).rows.length === 1);
t('11 upcoming throwing customers/bills getters never crash', () =>
  U.calculateUpcomingDues(evilState(), REF).totalCount === 0 &&
  U.calculateUpcomingDues({ customers: [badBills(), cust({ bills: [upBill] })] }, REF).totalCount === 1);
t('12 aging throwing customers/bills getters never crash', () =>
  A.calculateDuesAgingBreakdown(evilState(), REF).totalAccounts === 0 &&
  A.calculateDuesAgingBreakdown({ customers: [badBills(), cust()] }, REF).totalAccounts === 1);
t('13 overdue render + section html survive throwing accessors', () => {
  O.renderOverdueList({ getElementById: () => { throw new Error('x'); } }, O.calculateOverdueList({ customers: [cust()] }, REF));
  const evil = {}; Object.defineProperty(evil, 'rows', { get() { throw new Error('r'); } });
  return O.overdueListSectionHtml(evil) === '';
});
t('14 upcoming render + section html survive throwing accessors', () => {
  U.renderUpcomingDues({ getElementById: () => { throw new Error('x'); } }, U.calculateUpcomingDues({ customers: [] }, REF));
  const evil = {}; Object.defineProperty(evil, 'days', { get() { throw new Error('d'); } });
  return U.upcomingDuesSectionHtml(evil) === '';
});
t('15 overdue forged totalCount cannot hide rows or inflate line', () => {
  const s = O.calculateOverdueList({ customers: [cust()] }, REF); s.totalCount = 0;
  let html = '', line = '';
  const doc = { getElementById: (id) => id === 'dolOverdueRows' ? { set innerHTML(v) { html = v; } } : id === 'dolOverdueLine' ? { set textContent(v) { line = v; } } : null };
  O.renderOverdueList(doc, s);
  return html.length > 0 && line.includes('1');
});
t('16 upcoming forged totalCount/dayCount cannot hide bills or inflate count', () => {
  const s = U.calculateUpcomingDues({ customers: [cust({ bills: [upBill] })] }, REF); s.totalCount = 0;
  let html = '';
  const doc = { getElementById: (id) => id === 'dudUpcomingDays' ? { set innerHTML(v) { html = v; } } : null };
  U.renderUpcomingDues(doc, s);
  const forged = U.upcomingDuesSectionHtml({ days: [{ label: 'x', dayTotalCents: 100, dayCount: 99, bills: [{ customerName: 'F', amountCents: 100 }] }] });
  return html.length > 0 && !forged.includes('99');
});
t('17 amount separators: lakh comma, Arabic separator, Arabic decimal read', () =>
  O.calculateOverdueList({ customers: [cust({ bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: '1,500' }] })] }, REF).totalCents === 150000 &&
  U.calculateUpcomingDues({ customers: [cust({ bills: [{ month: '2026-12', dueDate: '2026-12-21', dueAmount: '١٬٥٠٠' }] })] }, REF).totalCount === 1 &&
  O.calculateOverdueList({ customers: [cust({ bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: '1500٫50' }] })] }, REF).totalCents === 150050);
t('18 fullwidth digits fold in month/dueDate/addDays/label/number-sort', () =>
  O.calculateOverdueList({ customers: [cust({ bills: [{ month: '２０２６-１１', dueDate: '2026-11-10', dueAmount: 1500 }] })] }, REF).rows.length === 1 &&
  U.calculateUpcomingDues({ customers: [cust({ bills: [{ month: '2026-12', dueDate: '２０２６-１２-２１', dueAmount: 1500 }] })] }, REF).totalCount === 1 &&
  A.formatDateYmd(A.parseBillDueDate({ dueDate: '２０２６-１１-１０', month: '2026-11' })) === '2026-11-10' &&
  U.addDaysYmd('２０２６-１２-２０', 1) === '2026-12-21' &&
  U.formatDayLabel('２０２６-１２-２１') === '21 Dec 2026' &&
  O.calculateOverdueList({ customers: [cust({ id: 'a', customerNumber: '１０' }), cust({ id: 'b', customerNumber: '2' })] }, REF).rows[0].customerId === 'b');
t('19 aging csv/briefing percent clamped to 100', () => {
  const data = { totalAccounts: 1, totalOutstanding: 100, criticalOverduePkr: 100, criticalOverduePercent: 250, weightedAverageDays: 5, buckets: [{ label: 'x', rangeLabel: 'y', customerCount: 1, unpaidBillsCount: 1, totalOverdue: 100, percentOfTotal: 250 }], customers: [], areas: [] };
  return !A.generateDuesAgingCsv(data, REF).includes('250%') && !A.generateDuesAgingBriefing(data, REF).includes('250%');
});
t('20 aging briefing CR/LF in names cannot inject lines', () =>
  !A.generateDuesAgingBriefing({ totalAccounts: 1, totalOutstanding: 100, buckets: [], areas: [], customers: [{ name: 'Fake\r\nINJECTED', area: 'A\r\nB', totalDue: 100, oldestOverdueDays: 5, phone: '0300\r\nX' }] }, REF).includes('\nINJECTED'));

