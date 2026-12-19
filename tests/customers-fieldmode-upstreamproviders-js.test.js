// Customers/QC JS batch: field-mode + upstream-providers damaged-shape
// guards (20 fixes). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as up from '../upstream-providers.js';
import * as fm from '../field-mode.js';

const prov = (o = {}) => ({ providers: [{ id: 'prov-nayatel', name: 'Nayatel', active: true, bills: [{ id: 'pb-1', date: '2026-10-05', amount: 1000, billMonth: '2026-10', method: '', note: '', seeded: false, mirrored: false }], pendingBill: null, ...o }] });

test('1 upstream seeded/mirrored/active string fold, seed mirror refused', () => {
  const c = up.sanitizeUpstreamProviders(prov({ active: 'false', bills: [{ id: 'pb-1', date: '2026-10-05', amount: 1000, seeded: 'true', mirrored: ' false ' }] }));
  assert.equal(c.providers[0].active, false);
  assert.equal(c.providers[0].bills[0].seeded, true);
  assert.equal(up.mirrorProviderBill(c, [], 'pb-1').reason, 'seeded');
});
test('2 upstream amount strict bool/hex/sub-paisa, Urdu comma accepted', () => {
  const c = up.sanitizeUpstreamProviders(prov({ bills: [
    { id: 'a', date: '2026-10-05', amount: true }, { id: 'b', date: '2026-10-05', amount: '0x10' },
    { id: 'c', date: '2026-10-05', amount: 0.001 }, { id: 'd', date: '2026-10-05', amount: '۱,۰۰۰' }] }));
  assert.equal(c.providers[0].bills.length, 1);
  assert.equal(c.providers[0].bills[0].amount, 1000);
});
test('3 upstream provider name fold, duplicate name bills merged once', () => {
  const c = up.sanitizeUpstreamProviders({ providers: [
    { id: 'p1', name: ' nayatel ', bills: [{ id: 'a', date: '2026-10-05', amount: 100 }] },
    { id: 'p2', name: 'NAYATEL', bills: [{ id: 'b', date: '2026-10-06', amount: 200 }] }] });
  assert.equal(c.providers.length, 1);
  assert.equal(c.providers[0].bills.length, 2);
});
test('4 upstream Urdu date/month fold, year 0000 refused', () => {
  const c = up.sanitizeUpstreamProviders(prov({ bills: [
    { id: 'a', date: '۲۰۲۶-۱۰-۰۵', amount: 100, billMonth: '۲۰۲۶-۱۰' },
    { id: 'b', date: '0000-10-05', amount: 100 }], pendingBill: { month: '0000-11', amount: 100, issuedDate: '2026-11-01' } }));
  assert.equal(c.providers[0].bills.length, 1);
  assert.equal(c.providers[0].bills[0].date, '2026-10-05');
  assert.equal(c.providers[0].pendingBill, null);
});
test('5 upstream byId/byName/add/create id-name fold', () => {
  assert.equal(up.providerByName(prov(), ' nayatel ')?.id, 'prov-nayatel');
  assert.equal(up.providerById(prov(), ' prov-nayatel ')?.name, 'Nayatel');
  assert.equal(up.addUpstreamProvider(prov(), 'NAYATEL').added, false);
  assert.equal(up.createProviderBill(prov(), { providerId: ' prov-nayatel ', amount: '۵۰۰', date: '2026-10-07' }).bill.amount, 500);
});
test('6 upstream category/notes name fold', () => {
  assert.equal(up.providerBillExpenseCategory(' nayatel '), 'Nayatel bill');
  assert.equal(up.providerBillExpenseNotes(' ptcl ', 'x'), 'Upstream: PTCL — x');
});
test('7 upstream mirror id whitespace clean', () => {
  assert.equal(up.isUpstreamMirrorExpense({ providerBillId: '  ' }), false);
  assert.equal(up.syncedUpstreamExpenseId(' pb-1 '), 'upb-pb-1');
});
test('8 upstream duplicate expense rows collapse on edit', () => {
  const row = id => ({ id, providerBillId: 'pb-1', date: '2026-10-05', amount: 1000, category: 'Nayatel bill', notes: '' });
  const r = up.editProviderBillMirror(prov(), [row('e1'), row('e2')], 'pb-1', { amount: 1200 });
  assert.equal(r.expenses.length, 1);
  assert.equal(r.expenses[0].amount, 1200);
});
test('9 upstream placeholder ids replaced, bidi text cleaned', () => {
  const c = up.sanitizeUpstreamProviders(prov({ id: 'unknown', bills: [{ id: 'null', date: '2026-10-05', amount: 100, method: '\u202eCash\u200b', note: 'a\u202eb' }] }));
  assert.notEqual(c.providers[0].id, 'unknown');
  assert.notEqual(c.providers[0].bills[0].id, 'null');
  assert.ok(!c.providers[0].bills[0].method.includes('\u202e'));
});
test('10 upstream pending Urdu month/amount, setPending id fold', () => {
  assert.equal(up.setProviderPendingBill(prov(), ' prov-nayatel ', { month: '۲۰۲۶-۱۱', amount: '۶۰,۵۷۵', issuedDate: '2026-11-01' }).provider.pendingBill.amount, 60575);
});
test('11 field zone placeholder area falls back to mohalla/unassigned', () => {
  assert.notEqual(fm.fieldModeZoneOf({ area: 'unknown', mohalla: 'Main Bazar' }).label, 'unknown');
  assert.equal(fm.fieldModeZoneOf({ area: ' - ', mohalla: '' }).key, '__unassigned__');
});
test('12 field zone target strict amounts, duplicate entry once', () => {
  const s = fm.fieldModeZoneSummary([{ id: 'c1', totalDues: '۱,۰۰۰' }, { id: 'c1', totalDues: 1000 }, { id: 'c2', totalDues: true }, { id: 'c3', totalDues: '0x10' }, { id: 'c4', totalDues: -5 }]);
  assert.deepEqual(s, { count: 4, totalDues: 1000 });
  const g = fm.groupFieldModeZones({ customers: [] }, [{ id: 'c1', area: 'Main Bazar', totalDues: '۱,۰۰۰' }, { id: 'c1', area: 'Main Bazar', totalDues: 1000 }, { id: 'c2', area: 'Main Bazar', totalDues: 'junk' }]);
  assert.equal(g[0].count, 2);
  assert.equal(g[0].totalDues, 1000);
});
test('13 field collected counters exclude voided/bool/hex/duplicate, Urdu amount counts', () => {
  const st = { customers: [{ id: 'c1', area: 'Main Bazar', mohalla: 'Main Bazar', bills: [{ payments: [
    { id: 'p1', date: '2026-11-10', amount: '۵۰۰' }, { id: 'p1', date: '2026-11-10', amount: 500 },
    { id: 'p2', date: '2026-11-10', amount: 900, voided: 'true' }, { id: 'p3', date: '2026-11-10', amount: true },
    { id: 'p4', date: '2026-11-10', amount: '0x10' }] }] }] };
  assert.deepEqual(fm.fieldModeCollectedToday(st, 'all', '2026-11-10'), { houses: 1, cash: 500 });
  assert.deepEqual(fm.fieldModeCollectedTodayForMohalla(st, 'Main Bazar', '2026-11-10'), { houses: 1, cash: 500 });
});
test('14 field search Urdu-digit phone and bidi query', () => {
  const e = { id: 'c1', name: 'Test Customer 11', phone: '0300-1234567', customerNumber: 42 };
  assert.equal(fm.fieldModeSearchMatches(e, e, '۰۳۰۰۱۲۳'), true);
  assert.equal(fm.fieldModeSearchMatches(e, e, '\u202etest\u200b'), true);
});
test('15 field speak strict amount, bidi name cleaned', () => {
  assert.ok(!fm.formatSpeakDueText('Test Customer', true).includes('Rupees 1'));
  assert.ok(fm.formatSpeakDueText('Test Customer', '۱,۰۰۰').includes('1,000'));
  assert.ok(!fm.formatSpeakDueText('Test\u202e Customer', 100).includes('\u202e'));
});
test('16 field receipt channel fold', () => {
  const h = fm.fieldModeReceiptActionMarkup({ hasPrint58: true, hasPngReceipt: true, preferredChannel: ' WA_PNG ' });
  assert.ok(h.indexOf('pngReceipt') < h.indexOf('print58'));
});
test('17 field package markup non-string speed and bool fee never crash/print', () => {
  const h = fm.fieldModePackageBoxMarkup({ packageSpeed: 123, monthlySellingAmount: true });
  assert.equal(typeof h, 'string');
  assert.ok(!h.includes('Rs. 1'));
});
test('18 field advance amount bool/hex refused', () => {
  assert.throws(() => fm.collectFieldModeAdvance({ customers: [] }, { id: 'c1', targetMonth: '2026-11' }, { amount: '0x10', method: 'Cash' }), /valid advance amount/);
});
test('19 field not-available outcome fold, object note clean, id trim', () => {
  const m = fm.fieldNotAvailableMark({ ' c1 ': { outcome: 'not home', note: { x: 1 } } }, {}, 'c1');
  assert.equal(m.outcome, 'not_home');
  assert.equal(m.note, '');
  assert.equal(fm.fieldNotAvailableReason('call-later')?.outcome, 'call_later');
});
test('20 field hash query/trailing fold', () => {
  assert.equal(fm.isFieldModeHash('#/field-mode?from=card'), true);
  assert.equal(fm.isFieldModeHash('#/FIELD-MODE/'), true);
});
