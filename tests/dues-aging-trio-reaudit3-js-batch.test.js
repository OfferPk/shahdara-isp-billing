// Dues aging trio re-audit 3 pin: dashboard-dues-aging + dashboard-overdue-list
// + dashboard-upcoming-dues (20 fixes). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dashboard-dues-aging.js';
import * as O from '../dashboard-overdue-list.js';
import * as U from '../dashboard-upcoming-dues.js';
const REF = new Date('2026-12-20T12:00:00+05:00');
const cust = (o = {}) => ({ id: 'Fake-1', name: 'Pattern Fake', mohalla: 'Dummy Mohalla', bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: 1500, status: 'pending', payments: [] }], ...o });
const up = { month: '2026-12', dueDate: '2026-12-21', dueAmount: 1500, status: 'pending', payments: [] };
const cases = [
 ['A1 single-digit slash/dot due+month canonical', () =>
   A.formatDateYmd(A.parseBillDueDate({ month: '2026-11', dueDate: '2026/11/5' })) === '2026-11-05'
   && A.formatDateYmd(A.parseBillDueDate({ month: '2026/9' })) === '2026-09-05'
   && A.calculateDuesAgingBreakdown({ customers: [cust({ bills: [{ month: '2026/9', dueDate: '2026.9.5', dueAmount: 1500, payments: [] }] })] }, REF).totalOutstanding === 1500],
 ['A2 bracket/fullwidth id dedupe, stored spelling kept', () =>
   A.calculateDuesAgingBreakdown({ customers: [cust(), cust({ id: '[fake-1].', name: 'Other Fake' })] }, REF).totalAccounts === 1
   && A.calculateDuesAgingBreakdown({ customers: [cust({ id: 'Ｆａｋｅ-1' }), cust()] }, REF).customers[0].id === 'Ｆａｋｅ-1'],
 ['A3 Urdu rupee + colon amount', () =>
   A.calculateDuesAgingBreakdown({ customers: [cust({ bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: '۱٬۵۰۰ روپے', payments: [] }] })] }, REF).totalOutstanding === 1500
   && A.calculateDuesAgingBreakdown({ customers: [cust({ bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: 'PKR: 1,500', payments: [] }] })] }, REF).totalOutstanding === 1500],
 ['A4 compound placeholder name/area/phone, pure Urdu kept', () => {
   const r = A.calculateDuesAgingBreakdown({ customers: [cust({ name: 'unknown / n/a', area: 'null - none', mohalla: 'unknown / null' })] }, REF);
   const brief = A.generateDuesAgingBriefing({ totalOutstanding: 100, totalAccounts: 1, customers: [{ name: 'Pattern Fake', area: 'Fake', totalDue: 100, oldestOverdueDays: 5, phone: 'unknown / null' }], buckets: [], areas: [] }, REF);
   const ur = A.calculateDuesAgingBreakdown({ customers: [cust({ name: 'احمد رضا' })] }, REF);
   return r.customers[0].name === 'Unnamed' && r.customers[0].area === 'Unassigned' && brief.includes('No phone') && ur.customers[0].name === 'احمد رضا'; }],
 ['A5 fallback fields customerName/billMonth/due_date/amountDue', () => {
   const r = A.calculateDuesAgingBreakdown({ customers: [{ id: 'Fake-9', customerName: 'Pattern Fake', mohalla: 'Dummy Mohalla', bills: [{ billMonth: '2026-11', due_date: '2026/11/5', amountDue: 'Rs 900', payments: [] }] }] }, REF);
   return r.customers[0]?.name === 'Pattern Fake' && r.totalOutstanding === 900 && r.customers[0].oldestDueDate === '2026-11-05'; }],
 ['A6 CSV/briefing bracket view', () => {
   const csv = A.generateDuesAgingCsv({ customers: [{ id: '[1].', name: '[Pattern Fake].', area: '[Dummy].', totalDue: 1, unpaidBills: [] }], buckets: [] }, REF);
   const brief = A.generateDuesAgingBriefing({ customers: [{ name: '[Pattern Fake].', area: '[Dummy].', totalDue: 1, oldestOverdueDays: 1, phone: '0300' }], buckets: [], areas: [] }, REF);
   return csv.includes('"Pattern Fake"') && !csv.includes('[Pattern') && brief.includes('Pattern Fake (Dummy)') && !brief.includes('[Pattern'); }],
 ['A7 SVG bracket label/key view', () => {
   const svg = A.renderDuesAgingSvg({ totalOutstanding: 100, totalAccounts: 1, buckets: [{ key: '[b0_30].', label: '[0-30 Days].', color: '#10b981', totalOverdue: 100, customerCount: 1, percentOfTotal: 100 }] });
   return svg.includes('data-bucket-key="b0_30"') && svg.includes('>0-30 Days<') && !svg.includes('[0-30'); }],
 ['O1 single-digit slash/dot due+month canonical', () =>
   O.calculateOverdueList({ customers: [cust({ bills: [{ month: '2026/9', dueDate: '2026/9/5', dueAmount: 1500, payments: [] }] })] }, REF).rows[0]?.oldestDueDate === '2026-09-05'],
 ['O2 bracket/fullwidth id dedupe + bracket name/mohalla view', () => {
   const r = O.calculateOverdueList({ customers: [cust({ name: '[Pattern Fake].', mohalla: '[Dummy Mohalla].' }), cust({ id: '[fake-1].', name: 'Other Fake' })] }, REF);
   const fw = O.calculateOverdueList({ customers: [cust({ id: 'Ｆａｋｅ-1' }), cust()] }, REF);
   return r.rows.length === 1 && r.rows[0].customerName === 'Pattern Fake' && r.rows[0].mohalla === 'Dummy Mohalla' && fw.rows.length === 1; }],
 ['O3 Urdu rupee/colon/fullwidth currency amount', () =>
   O.calculateOverdueList({ customers: [cust({ bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: '1500 روپے', payments: [] }] })] }, REF).totalCents === 150000
   && O.calculateOverdueList({ customers: [cust({ bills: [{ month: '2026-11', dueDate: '2026-11-10', dueAmount: 'Ｒｓ： 1,500', payments: [] }] })] }, REF).totalCents === 150000],
 ['O4 compound placeholder name/mohalla fallback, pure Urdu kept', () => {
   const r = O.calculateOverdueList({ customers: [cust({ name: 'unknown / n/a', mohalla: 'null - none', area: 'Dummy Area' })] }, REF);
   const ur = O.calculateOverdueList({ customers: [cust({ name: 'احمد رضا' })] }, REF);
   return r.rows[0].customerName === '' && r.rows[0].mohalla === 'Dummy Area' && ur.rows[0].customerName === 'احمد رضا'; }],
 ['O5 fallback fields customerId/customerName/billMonth/due_date/amountDue', () => {
   const r = O.calculateOverdueList({ customers: [{ customerId: 'Fake-9', customerName: 'Pattern Fake', mohalla: 'Dummy Mohalla', bills: [{ billMonth: '2026-11', due_date: '2026/11/5', amountDue: 'Rs 900', payments: [] }] }] }, REF);
   return r.rows[0]?.customerId === 'Fake-9' && r.rows[0].customerName === 'Pattern Fake' && r.totalCents === 90000 && r.rows[0].oldestDueDate === '2026-11-05'; }],
 ['O6 section HTML bracket+compound placeholder view', () => {
   const html = O.overdueListSectionHtml({ rows: [{ customerName: '[Pattern Fake].', mohalla: 'unknown / null', daysOverdue: 3, oldestDueLabel: '[10 Nov 2026].', amountCents: 10000 }] });
   return html.includes('Pattern Fake') && !html.includes('[Pattern') && !html.includes('unknown') && html.includes('10 Nov 2026') && !html.includes('[10'); }],
 ['O7 fullwidth customerNumber natural sort, stored spelling kept', () => {
   const mk = (id, num) => cust({ id, customerNumber: num });
   return O.calculateOverdueList({ customers: [mk('A', 'A-10'), mk('B', 'Ａ-２')] }, REF).rows[0].customerNumber === 'Ａ-２'; }],
 ['U1 single-digit slash/dot due canonical + addDays/label', () =>
   U.calculateUpcomingDues({ customers: [cust({ bills: [{ ...up, dueDate: '2026/12/21' }] })] }, REF).totalCount === 1
   && U.addDaysYmd('2026/12/5', 1) === '2026-12-06' && U.formatDayLabel('2026.12.5') === '5 Dec 2026'
   && U.calculateUpcomingDues({ customers: [cust({ bills: [{ month: '2026/12', dueDate: '2026-12-21', dueAmount: 1500, payments: [] }] })] }, REF).totalCount === 1],
 ['U2 bracket/fullwidth id dedupe + bracket name view', () => {
   const r = U.calculateUpcomingDues({ customers: [cust({ name: '[Pattern Fake].', bills: [up] }), cust({ id: '[fake-1].', bills: [up] })] }, REF);
   const fw = U.calculateUpcomingDues({ customers: [cust({ id: 'Ｆａｋｅ-1', bills: [up] }), cust({ bills: [up] })] }, REF);
   return r.totalCount === 1 && r.days.flatMap((d) => d.bills)[0].customerName === 'Pattern Fake' && fw.totalCount === 1; }],
 ['U3 Urdu rupee + colon amount', () =>
   U.calculateUpcomingDues({ customers: [cust({ bills: [{ ...up, dueAmount: 'روپے ۱٬۵۰۰' }] })] }, REF).totalCents === 150000
   && U.calculateUpcomingDues({ customers: [cust({ bills: [{ ...up, dueAmount: 'Rs:1500' }] })] }, REF).totalCents === 150000],
 ['U4 compound placeholder name/mohalla fallback, pure Urdu kept', () => {
   const r = U.calculateUpcomingDues({ customers: [cust({ name: 'unknown / n/a', mohalla: 'null - none', area: 'Dummy Area', bills: [up] })] }, REF);
   const ur = U.calculateUpcomingDues({ customers: [cust({ name: 'احمد رضا', bills: [up] })] }, REF);
   const b = r.days.flatMap((d) => d.bills)[0];
   return b.customerName === '' && b.mohalla === 'Dummy Area' && ur.days.flatMap((d) => d.bills)[0].customerName === 'احمد رضا'; }],
 ['U5 fallback fields customerId/customerName/billMonth/due_date/amountDue', () => {
   const r = U.calculateUpcomingDues({ customers: [{ customerId: 'Fake-9', customerName: 'Pattern Fake', mohalla: 'Dummy Mohalla', bills: [{ billMonth: '2026-12', due_date: '2026/12/21', amountDue: 'Rs 900', payments: [] }] }] }, REF);
   const b = r.days.flatMap((d) => d.bills)[0];
   return b?.customerId === 'Fake-9' && b.customerName === 'Pattern Fake' && r.totalCents === 90000 && b.month === '2026-12'; }],
 ['U6 section HTML bracket+compound placeholder view', () => {
   const html = U.upcomingDuesSectionHtml({ days: [{ label: '[21 Dec 2026].', dayTotalCents: 10000, bills: [{ customerName: '[Pattern Fake].', mohalla: 'unknown / null', month: '[2026-12].', amountCents: 10000 }] }] });
   return html.includes('21 Dec 2026') && !html.includes('[21') && html.includes('Pattern Fake') && !html.includes('unknown') && html.includes('2026-12') && !html.includes('[2026'); }],
];
for (const [name, fn] of cases) test(name, () => assert.equal(fn(), true));
