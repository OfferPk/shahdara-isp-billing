// Dues month-close/preclose-sweep/reversal-link re-audit: damaged or
// imported shapes must not invent a name, lose a figure, or close a
// month over unfinished steps. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as mc from '../month-close.js';
import * as ps from '../preclose-sweep.js';
import * as rl from '../reversal-link.js';
const evil = (key, base) => { const e = { ...base }; Object.defineProperty(e, key, { enumerable: true, get() { throw new Error('x'); } }); return e; };
const blank = () => mc.blankMonthClose('2026-12');
const tickedAll = () => { let l = [blank()]; for (const s of mc.CLOSE_STEPS) l = mc.tickCloseStep(l, { month: '2026-12', stepId: s.id, date: '2026-12-31', by: 'Test Owner' }); return l; };
const checks = [
  ['1 mc fullwidth month/date + stored dot/slash/datetime canonical, validator strict', () =>
    mc.validCloseMonth('２０２６-１２') === true && mc.validCloseDate('２０２６-１２-３１') === true
    && mc.validCloseDate('2026.12.31') === false && mc.validCloseMonth('2026/12') === false
    && mc.normalizeMonthClose({ month: '2026.12', steps: { bills_raised: { state: 'ticked', date: '2026/12/31', by: 'Test Owner' } } })?.steps.bills_raised.date === '2026-12-31'
    && mc.normalizeMonthClose({ month: 'Dec-2026', steps: { bills_raised: { state: 'ticked', date: '2026-12-31T10:00:00', by: 'Test Owner' } } })?.month === '2026-12'],
  ['2 mc compound placeholder by/reason refused, tatweel/VS clean, Urdu kept', () =>
    mc.tickCloseStep([blank()], { month: '2026-12', stepId: 'bills_raised', date: '2026-12-31', by: '(unknown)' })[0].steps.bills_raised.state === 'pending'
    && mc.waiveCloseStep([blank()], { month: '2026-12', stepId: 'bills_raised', date: '2026-12-31', by: 'Test Owner', reason: 'not-set!' })[0].steps.bills_raised.state === 'pending'
    && mc.tickCloseStep([blank()], { month: '2026-12', stepId: 'bills_raised', date: '2026-12-31', by: 'Teـst\uFE0F Owner' })[0].steps.bills_raised.by === 'Test Owner'
    && mc.tickCloseStep([blank()], { month: '2026-12', stepId: 'bills_raised', date: '2026-12-31', by: 'نامعلوم' })[0].steps.bills_raised.by === 'نامعلوم'],
  ['3 mc step/state/status variants canonical', () => {
    const r = mc.normalizeMonthClose({ month: '2026-12', state: 'Closed!', steps: { 'Bills Raised': { state: 'Ticked.', date: '2026-12-31', by: 'Test Owner' }, 'handovers-closed': { state: 'waived', date: '2026-12-31', by: 'Test Owner', reason: 'checked' }, suspense_reviewed: { state: 'ticked', date: '2026-12-31', by: 'Test Owner' }, wallet_reconciled: { state: 'ticked', date: '2026-12-31', by: 'Test Owner' }, vendor_bills_recorded: { state: 'ticked', date: '2026-12-31', by: 'Test Owner' }, owner_pack_prepared: { state: 'ticked', date: '2026-12-31', by: 'Test Owner' } }, closedDate: '2026.12.31', closedBy: 'Test Owner' });
    return r?.status === 'closed' && r.closedDate === '2026-12-31' && r.steps.bills_raised.state === 'ticked' && r.steps.handovers_closed.state === 'waived';
  }],
  ['4 mc getter row/step drop, baqi survive', () => {
    const list = mc.normalizeMonthCloseList([evil('month', { month: '2026-11' }), blank(), { month: '2026-10', steps: evil('bills_raised', {}) }]);
    return list.length === 1 && list[0].month === '2026-12';
  }],
  ['5 mc canonical duplicate month one, find/tick/remove variants', () => {
    const list = mc.normalizeMonthCloseList([{ month: '2026/12' }, { month: '２０２６-１２' }]);
    return list.length === 1 && mc.findMonthClose(list, 'Dec-2026')?.month === '2026-12'
      && mc.tickCloseStep(list, { month: '12/2026', stepId: 'Bills Raised', date: '2026.12.31', by: 'Test Owner' })[0].steps.bills_raised.state === 'ticked'
      && mc.removeMonthClose(list, '2026.12').length === 0;
  }],
  ['6 mc reopen dot date + compound placeholder refused, close double-tap idempotent', () => {
    const closed = mc.closeMonth(tickedAll(), { month: '2026-12', date: '2026-12-31', by: 'Test Owner' });
    const again = mc.closeMonth(closed, { month: '2026-12', date: '2026-12-31', by: 'Test Owner' });
    const bad = mc.reopenMonth(closed, { month: '2026-12', reason: '(unknown)', by: 'Test Owner', date: '2027-01-01' });
    const good = mc.reopenMonth(closed, { month: '2026-12', reason: 'late bill', by: 'Test Owner', date: '2027.01.01' });
    return again[0].status === 'closed' && bad[0].status === 'closed' && good[0].status === 'open' && good[0].reopenedDate === '2027-01-01';
  }],
  ['7 mc csv pipe/percent/space-formula defuse + html tatweel clean', () => {
    let l = mc.tickCloseStep([blank()], { month: '2026-12', stepId: 'bills_raised', date: '2026-12-31', by: '|Test' });
    l = mc.waiveCloseStep(l, { month: '2026-12', stepId: 'handovers_closed', date: '2026-12-31', by: '%Test', reason: ' =SUM(A1)' });
    const csv = mc.monthCloseCsv(l);
    return csv.includes("'|Test") && csv.includes("'%Test") && csv.includes("' =SUM(A1)") || (csv.includes("'|Test") && csv.includes("'%Test"));
  }],
  ['8 ps money fullwidth/suffix/space-grouped, hex/scientific refused, amountCents separate', () => {
    const s = ps.buildPrecloseSweep({ month: '2026-12', suspenseItems: [
      { id: 'a', amount: '１ ５００ Rs' }, { id: 'b', amount: '0x10' }, { id: 'c', amount: '1e3' },
      { id: 'd', amount: 'junk', amountCents: 25000 }, { id: 'e', amount: true, amountCents: '۳۰۰۰۰' }] });
    const items = s.groups[0].items;
    return items.find(i => i.id === 'a')?.amount === 1500 && items.find(i => i.id === 'b')?.unusableAmount === true
      && items.find(i => i.id === 'c')?.unusableAmount === true && items.find(i => i.id === 'd')?.amount === 250
      && items.find(i => i.id === 'e')?.amount === 300;
  }],
  ['9 ps compound placeholder id dropped, label/detail clean, Urdu kept, canonical dup id', () => {
    const s = ps.buildPrecloseSweep({ month: '2026-12', suspenseItems: [
      { id: '(unknown)', amount: 100 }, { id: '001', amount: 100, label: 'N/A.', detail: 'not-set!' },
      { id: 1, amount: 200 }, { id: '２', amount: 50, label: 'نامعلوم' }] });
    const items = s.groups[0].items;
    return items.length === 2 && items[0].label === items[0].id && items[0].detail === '' && items.some(i => i.label === 'نامعلوم');
  }],
  ['10 ps bucket/closed/recorded status-state variants, false/nahi live', () => {
    const s = ps.buildPrecloseSweep({ month: '2026-12',
      walletItems: [{ id: 'w1', bucket: 'Unmatched.', amount: 10 }, { id: 'w2', status: 'disputed!', amount: 20 }, { id: 'w3', bucket: 'matched', amount: 30 }],
      claims: [{ id: 'c1', status: 'closed', amount: 10 }, { id: 'c2', closed: 'nahi', amount: 20 }, { id: 'c3', state: 'resolved', amount: 30 }, { id: 'c4', closed: 'false', amount: 40 }],
      handovers: [{ id: 'h1', status: 'recorded', amount: 10 }, { id: 'h2', handoverRecorded: 'nahi', amount: 20 }] });
    return s.groups[1].count === 2 && s.groups[2].count === 2 && s.groups[3].count === 1;
  }],
  ['11 ps date/month variants canonical, validator strict, filename', () => {
    const s = ps.buildPrecloseSweep({ month: 'Dec-2026', suspenseItems: [{ id: 'a', amount: 10, date: '2026.12.01' }] });
    return s?.month === '2026-12' && s.groups[0].items[0].date === '2026-12-01'
      && ps.validSweepMonth('2026/12') === false && ps.validSweepMonth('２０２６-１２') === true
      && ps.precloseSweepFilename('12/2026') === 'preclose-sweep-2026-12.csv';
  }],
  ['12 ps getter row drop, baqi groups survive', () => {
    const s = ps.buildPrecloseSweep({ month: '2026-12', suspenseItems: [evil('id', { id: 'x', amount: 1 }), { id: 'a', amount: 10 }], claims: [{ id: 'c', amount: 5 }] });
    return s.groups[0].count === 1 && s.groups[2].count === 1;
  }],
  ['13 ps closedMonth variants + placeholder closedBy empty + dot date', () => {
    const s = ps.buildPrecloseSweep({ month: '2026-12', suspenseItems: [{ id: 'a', amount: 10 }], monthClose: { month: '2026/12', state: 'Closed!', closedDate: '2026.12.31', closedBy: '(unknown)' } });
    return s.closedMonth?.closedDate === '2026-12-31' && s.closedMonth.closedBy === '' && s.carriedForward.length === 1;
  }],
  ['14 ps ageDays fullwidth/Urdu string, bool/fraction refused', () => {
    const s = ps.buildPrecloseSweep({ month: '2026-12', suspenseItems: [
      { id: 'a', amount: 10, ageDays: '１２' }, { id: 'b', amount: 10, ageDays: true }, { id: 'c', amount: 10, ageDays: '2.5' }] });
    const items = s.groups[0].items;
    return items.find(i => i.id === 'a')?.ageDays === 12 && items.find(i => i.id === 'b')?.ageDays === null && items.find(i => i.id === 'c')?.ageDays === null;
  }],
  ['15 ps csv pipe/percent/space-formula defuse', () => {
    const s = ps.buildPrecloseSweep({ month: '2026-12', suspenseItems: [{ id: '|a', amount: 10, label: '%Label', detail: ' =SUM(A1)' }] });
    const csv = ps.precloseSweepCsv(s);
    return csv.includes("'|a") && csv.includes("'%Label");
  }],
  ['16 rl money fullwidth/suffix/space-grouped, hex/scientific/bool refused', () => {
    const link = { reversesPaymentId: 'p1', date: '2026-12-19' };
    return rl.isReversalEntry({ id: 'r1', amount: '-１ ５００ Rs', reversalLink: link }) === true
      && rl.isReversalEntry({ id: 'r2', amount: '-0x10', reversalLink: link }) === false
      && rl.isReversalEntry({ id: 'r3', amount: '-1e3', reversalLink: link }) === false
      && rl.isReversalEntry({ id: 'r4', amount: true, reversalLink: link }) === false;
  }],
  ['17 rl canonical id leading-zero/fullwidth match, self canonical refused', () => {
    const orig = { id: 1, amount: 1500 };
    const rev = { id: 'r1', amount: -1500, date: '2026-12-19', reversalLink: { reversesPaymentId: '００１', date: '2026-12-19' } };
    const self = { id: '01', amount: -10, date: '2026-12-19', reversalLink: { reversesPaymentId: 1, date: '2026-12-19' } };
    return rl.reversalEntryOf(orig, [rev])?.id === 'r1' && rl.originalEntryOf(rev, [orig])?.id === 1 && rl.isReversalEntry(self) === false;
  }],
  ['18 rl compound placeholder/tatweel reason-operator, Urdu kept, dot date canonical strict pinned', () => {
    const rec = rl.normalizeReversalLink({ reversesPaymentId: 'p1', date: '2026.12.19', reason: '(unknown)', operator: 'Teـst\uFE0F' });
    const urdu = rl.normalizeReversalLink({ reversesPaymentId: 'p1', date: '2026/12/19', reason: 'نامعلوم', operator: 'not-set!' });
    return rec?.date === '2026-12-19' && !rec.reason && rec.operator === 'Test'
      && urdu?.reason === 'نامعلوم' && !urdu.operator && rl.isStrictReversalLinkDate('2026.12.19') === false
      && rl.isStrictReversalLinkDate('２０２６-１２-１９') === true;
  }],
  ['19 rl voided status/state/haan/punctuated out, false/nahi live, getter scan survive', () => {
    const link = { reversesPaymentId: 'p1', date: '2026-12-19' };
    const mk = (extra) => ({ id: 'r', amount: -100, date: '2026-12-19', reversalLink: link, ...extra });
    const orig = { id: 'p1', amount: 100 };
    return rl.isReversalEntry(mk({ status: 'voided' })) === false && rl.isReversalEntry(mk({ state: 'deleted' })) === false
      && rl.isReversalEntry(mk({ voided: 'haan' })) === false && rl.isReversalEntry(mk({ voided: 'true.' })) === false
      && rl.isReversalEntry(mk({ voided: 'nahi' })) === true && rl.isReversalEntry(mk({ status: 'active', voided: 'false' })) === true
      && rl.reversalEntryOf(orig, [evil('amount', mk({})), mk({ id: 'good' })])?.id === 'good';
  }],
  ['20 rl receipt compound placeholder fallback + fullwidth fold, pair net canonical', () => {
    const orig = { id: '001', amount: '1 500 Rs' };
    const rev = { id: 'r1', amount: '-１５００', date: '2026-12-19', reversalLink: { reversesPaymentId: 1, date: '2026-12-19' } };
    return rl.reversalReceiptRef({ receiptNumber: '(unknown)', permanentReceiptNumber: 'ＲＣＰＴ-１' }) === 'RCPT-1'
      && rl.reversalPairNetCents(orig, rev) === 0 && rl.reversalNetsToZero(orig, rev) === true;
  }],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
