// Dues forecast/velocity/at-risk re-audit 2 — 20 counted fixes.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../collection-forecaster.js';
import * as V from '../collection-velocity.js';
import * as A from '../at-risk-signals.js';

const OCT = new Date(Date.UTC(2026, 9, 21, 12));
let seq = 0;
const bill = (month, dueAmount, payments = [], extra = {}) => ({ month, dueAmount, payments, ...extra });
const cust = (id, mohalla, bills, extra = {}) => ({ id, customerNumber: ++seq + 200, name: 'Fake ' + id, mohalla, bills, ...extra });
const vc = payments => ({ customers: [{ id: 'v1', customerNumber: 1, bills: [{ month: '2026-10', dueAmount: 1, payments }] }] });
const pay = (id, date, amount, extra = {}) => ({ id, date, amount, ...extra });
const ac = (o = {}) => ({ id: 'C-101', name: 'Fake One', mohalla: 'BANII', ...o });
const late = (id, days = [10, 10, 10]) => ({ customerId: id, latenessDays: days });
const arr = extra => F.buildCollectionForecast({ customers: [cust('x' + (++seq), 'BANII', [bill('2026-09', 20000, [], extra), bill('2026-10', 1000)])] }, '2026-10', OCT).arrearsCents;

const checks = [
  // Forecaster
  ['F1 compound placeholder mohalla fallback area, Urdu/single-A stay', () => {
    const f = F.buildCollectionForecast({ customers: [
      cust('m1', 'unknown - n/a', [bill('2026-10', 10000)], { area: 'BANII' }),
      cust('m2', 'نامعلوم', [bill('2026-10', 10000)]),
      cust('m3', 'A', [bill('2026-10', 10000)])
    ] }, '2026-10', OCT);
    const labels = f.areas.map(a => a.label);
    return labels.includes('Banii') && labels.some(l => l.includes('نامعلوم')) && labels.includes('A')
      && !labels.some(l => /unknown/i.test(l));
  }],
  ['F2 compound placeholder id distinct + tatweel id dup once', () => {
    const a = F.buildCollectionForecast({ customers: [cust('n/a/unknown', 'BANII', [bill('2026-10', 10000)]), cust('n/a/unknown', 'BANII', [bill('2026-10', 10000)])] }, '2026-10', OCT).billedCents;
    const b = F.buildCollectionForecast({ customers: [cust('C-101', 'BANII', [bill('2026-10', 10000)]), cust('C-10\u06401', 'BANII', [bill('2026-10', 10000)])] }, '2026-10', OCT).billedCents;
    return a === 2000000 && b === 1000000;
  }],
  ['F3 Rs/PKR/space-grouped/tatweel offset money', () =>
    arr({ depositOffsetAmount: 'Rs 5,000' }) === 1500000
    && arr({ depositOffsetAmount: 'PKR 5000' }) === 1500000
    && arr({ depositOffsetAmount: '5 000' }) === 1500000
    && arr({ badDebtWriteOffAmount: '۵\u0640000' }) === 1500000
    && arr({ depositOffsetAmount: '$5000' }) === 2000000],
  ['F4 slash/dot/single-digit month canonical, ambiguous reject', () => {
    const a = F.buildCollectionForecast({ customers: [cust('s1', 'BANII', [bill('2026/10', 10000)])] }, '2026/10', OCT);
    const b = F.buildCollectionForecast({ customers: [cust('s2', 'BANII', [bill('2026.9', 10000), bill('2026-10', 1000)])] }, '2026-10', OCT);
    const c = F.buildCollectionForecast({ customers: [cust('s3', 'BANII', [bill('10-2026', 10000)])] }, '10-2026', OCT);
    return a.month === '2026-10' && a.billedCents === 1000000 && b.arrearsCents === 1000000 && c.month === '2026-10' && c.billedCents === 0;
  }],
  ['F5 fallback offset fields, primary wins', () =>
    arr({ depositOffsetAmount: 'n/a', deposit_offset_amount: 5000 }) === 1500000
    && arr({ bad_debt_write_off_amount: '5000' }) === 1500000
    && arr({ depositOffsetAmount: 5000, deposit_offset_amount: 19000 }) === 1500000],
  ['F6 fallback customer identity dedupe', () => {
    const a = F.buildCollectionForecast({ customers: [
      { customer_id: 'C-101', mohalla: 'BANII', bills: [bill('2026-10', 10000)] },
      { customer_id: 'c-101', mohalla: 'BANII', bills: [bill('2026-10', 10000)] }
    ] }, '2026-10', OCT).billedCents;
    return a === 1000000;
  }],
  ['F7 revision stamp slash/single-digit forms', () => {
    const a = F.buildCollectionForecast({ customers: [cust('r9', 'BANII', [
      bill('2026-09', 10000, [], { depositOffsetAmount: 0, updatedAt: '2026-09-01' }),
      bill('2026-09', 10000, [], { depositOffsetAmount: 9000, updatedAt: '2026/9/2' }),
      bill('2026-10', 1000)])] }, '2026-10', OCT).arrearsCents;
    return a === 100000;
  }],
  ['F8 applied-before slash date settles', () => {
    const a = F.buildCollectionForecast({ customers: [cust('d9', 'BANII', [
      bill('2026-09', 10000, [{ id: 'p9', date: '2026/9/30', amount: 10000 }]),
      bill('2026-10', 1000)])] }, '2026-10', OCT).arrearsCents;
    return a === 0;
  }],
  // Velocity
  ['V1 compound gone status + compound placeholder payment id', () =>
    V.buildCollectionVelocity(vc([pay('p1', '2026-10-03', 1000, { status: 'voided/deleted' }), pay('p2', '2026-10-03', 500, { status: 'paid' })]), '2026-10').totalCents === 50000
    && V.buildCollectionVelocity(vc([pay('n/a-unknown', '2026-10-03', 1000), pay('n/a-unknown', '2026-10-03', 1000)]), '2026-10').totalCents === 200000],
  ['V2 gone flag safe spellings, false/nahi stay', () =>
    V.buildCollectionVelocity(vc([
      pay('p1', '2026-10-03', 1000, { deleted: 'haan' }),
      pay('p2', '2026-10-03', 1000, { cancelled: 'YES.' }),
      pay('p3', '2026-10-03', 1000, { archived: 'ｙｅｓ' }),
      pay('p4', '2026-10-03', 500, { deleted: 'nahi', status: 'paid' }),
      pay('p5', '2026-10-03', 250, { deleted: false, status: 'active' })
    ]), '2026-10').totalCents === 75000],
  ['V3 Rs/PKR/space/tatweel amount, dollar reject', () =>
    V.buildCollectionVelocity(vc([pay('p1', '2026-10-03', 'Rs 1,000')]), '2026-10').totalCents === 100000
    && V.buildCollectionVelocity(vc([pay('p1', '2026-10-03', '1 000')]), '2026-10').totalCents === 100000
    && V.buildCollectionVelocity(vc([pay('p1', '2026-10-03', '۱\u0640000')]), '2026-10').totalCents === 100000
    && V.buildCollectionVelocity(vc([pay('p1', '2026-10-03', '$1000')]), '2026-10').totalCents === 0],
  ['V4 slash/dot/single-digit date+month', () =>
    V.buildCollectionVelocity(vc([pay('p1', '2026/10/3', 1000)]), '2026/10').totalCents === 100000
    && V.buildCollectionVelocity(vc([pay('p1', '2026.9.3', 1000)]), '2026.9').totalCents === 100000
    && V.buildCollectionVelocity(vc([pay('p1', '2026/2/30', 1000)]), '2026-02').totalCents === 0],
  ['V5 fallback amount/date/id fields', () =>
    V.buildCollectionVelocity(vc([{ paymentId: 'P-1', paymentDate: '2026-10-03', paidAmount: 1000 },
      { paymentId: 'p-1', paymentDate: '2026-10-03', paidAmount: 1000 }]), '2026-10').totalCents === 100000
    && V.buildCollectionVelocity(vc([pay('p9', '2026-10-03', 'n/a', { paidAmount: 500 })]), '2026-10').totalCents === 50000],
  ['V6 status fallback field', () =>
    V.buildCollectionVelocity(vc([pay('p1', '2026-10-03', 1000, { status: 'n/a', paymentStatus: 'voided' }),
      pay('p2', '2026-10-03', 500, { paymentStatus: 'paid' })]), '2026-10').totalCents === 50000],
  // At-risk
  ['A1 compound placeholder name/mohalla/id, Urdu/single stay', () => {
    const r = A.buildAtRiskList({ customers: [
      ac({ name: 'unknown/n/a', mohalla: 'n/a - unknown', area: 'BANII' }),
      ac({ id: 'C-102', name: 'نامعلوم' }),
      ac({ id: 'C-103', name: 'A' })
    ], paymentLateness: [late('C-101'), late('C-102'), late('C-103')], today: '2026-10-21' }).rows;
    const byId = Object.fromEntries(r.map(x => [x.customerId, x]));
    return byId['C-101'].customerName === 'C-101' && byId['C-101'].mohalla === 'BANII'
      && byId['C-102'].customerName === 'نامعلوم' && byId['C-103'].customerName === 'A';
  }],
  ['A2 fallback join fields', () => {
    const r1 = A.buildAtRiskList({ customers: [ac()], paymentLateness: [{ customer_id: 'C-101', daysLate: [10, 10, 10] }], today: '2026-10-21' }).rows;
    const r2 = A.buildAtRiskList({ customers: [ac()], satisfactionNotes: [{ customer_id: 'C-101', satisfaction: 'unhappy' }], today: '2026-10-21' }).rows;
    const r3 = A.buildAtRiskList({ customers: [ac()], lastActivity: [{ customer_id: 'C-101', lastActivityDate: '2026-01-01' }], today: '2026-10-21' }).rows;
    const r4 = A.buildAtRiskList({ customers: [ac()], repeatFaults: [{ customer_id: 'C-101', faultCount: 4 }], today: '2026-10-21' }).rows;
    return r1.length === 1 && r2.length === 1 && r3.length === 1 && r4.length === 1 && r4[0].signals[0].detail.includes('4 tickets');
  }],
  ['A3 rating safe spellings, happy no signal', () => {
    const n = rating => A.buildAtRiskList({ customers: [ac()], satisfactionNotes: [{ customerId: 'C-101', rating }], today: '2026-10-21' }).rows.length;
    return n('Unhappy!') === 1 && n('very-unhappy') === 1 && n('not_happy') === 1 && n('ｕｎｈａｐｐｙ') === 1 && n('happy') === 0 && n('very happy') === 0;
  }],
  ['A4 gone compound/status-fallback/haan, false/active/offline stay', () => {
    const rows = A.buildAtRiskList({ customers: [
      ac({ status: 'archived/disconnected' }),
      ac({ id: 'C-102', lifecycleState: 'churned' }),
      ac({ id: 'C-103', archived: 'haan' }),
      ac({ id: 'C-104', name: 'Fake Live', archived: 'nahi', status: 'offline' }),
      ac({ id: 'C-105', name: 'Fake Active', deleted: false, status: 'active' })
    ], paymentLateness: ['C-101', 'C-102', 'C-103', 'C-104', 'C-105'].map(id => late(id)), today: '2026-10-21' }).rows;
    return rows.map(r => r.customerId).sort().join() === 'C-104,C-105';
  }],
  ['A5 slash/dot/single-digit dates', () =>
    A.validAtRiskDate('2026/10/21') === true && A.validAtRiskDate('2026.10.1') === true
    && A.validAtRiskDate('2026/2/30') === false
    && A.buildAtRiskList({ customers: [ac()], lastActivity: [{ customerId: 'C-101', lastDate: '2026/1/1' }], today: '2026/10/21' }).rows.length === 1],
  ['A6 threshold fallback spellings + tatweel digits', () => {
    const th = A.normalizeAtRiskThresholds({ late_days: '۵', recent_months: 2, min_late_months: 1, gap_days: '۳\u06400' });
    return th.lateDays === 5 && th.recentMonths === 2 && th.minLateMonths === 1 && th.gapDays === 30;
  }],
];

for (const [name, fn] of checks) {
  test(name, () => { assert.ok(fn()); });
}
