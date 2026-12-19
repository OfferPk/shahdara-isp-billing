import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizePartnerLedgerEntries, cleanPartnerLedgerEntry, sanitizePartnerSettlements,
  formatPartnerPKR, createPartnerSettlement,
} from '../partner-settlement.js';
import {
  normalizeStaffPerformanceNote, normalizeStaffPerformanceNoteList,
  staffPerformanceNoteCsv, staffPerformanceNoteSummaryText, staffPerformanceNoteEntryText,
} from '../staff-performance.js';
import {
  saveDashboardPlace, loadDashboardPlace, collectDashboardPlace,
  restoreDashboardPlace, bindDashboardPlaceKeeping,
} from '../dashboard-place.js';

const E = (o) => ({ id: 'l1', partner: 'Nasir', type: 'drawing', amount: 5000, date: '2026-10-10', note: '', ...o });
const N = (o) => ({ id: 'SPN-1', staff: 'Saad', period: '2026-11', strengths: 'Good', areasToImprove: 'Notes', reviewer: 'Owner', ...o });
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('1 strict money: bool/hex rejected, Urdu digits folded', () => {
  assert.equal(sanitizePartnerLedgerEntries([E({ amount: true })]).length, 0);
  assert.equal(sanitizePartnerLedgerEntries([E({ amount: '0x10' })]).length, 0);
  assert.equal(sanitizePartnerLedgerEntries([E({ amount: '۵۰۰۰' })])[0].amount, 5000);
});
test('2 sub-rupee amount never becomes a zero drawing', () => {
  assert.equal(sanitizePartnerLedgerEntries([E({ amount: 0.4 })]).length, 0);
  assert.throws(() => cleanPartnerLedgerEntry(E({ amount: 0.4 })), /amount/);
});
test('3 duplicate ledger id counted once', () => {
  assert.equal(sanitizePartnerLedgerEntries([E({}), E({})]).length, 1);
});
test('4 note placeholder and bidi cleaned', () => {
  assert.equal(sanitizePartnerLedgerEntries([E({ note: 'N/A' })])[0].note, '');
  assert.equal(sanitizePartnerLedgerEntries([E({ note: 'cash\u202Eevil' })])[0].note.includes('\u202E'), false);
});
test('5 ledger id trimmed, placeholder id replaced', () => {
  assert.equal(sanitizePartnerLedgerEntries([E({ id: '  l9  ' })])[0].id, 'l9');
  assert.notEqual(sanitizePartnerLedgerEntries([E({ id: 'N/A' })])[0].id, 'N/A');
});
test('6 settlement rows: negative figures and duplicate partner refused', () => {
  const slip = (rows) => [{ month: '2026-10', revenue: 1000, expenses: 0, profit: 1000, perPartner: rows }];
  assert.equal(sanitizePartnerSettlements(slip([{ partner: 'Nasir', share: 500, drawings: -9, capital: 0, netPayout: 509 }])).length, 0);
  assert.equal(sanitizePartnerSettlements(slip([
    { partner: 'Nasir', share: 500, drawings: 0, capital: 0, netPayout: 500 },
    { partner: 'nasir', share: 999, drawings: 0, capital: 0, netPayout: 999 },
  ]))[0].perPartner.length, 1);
});
test('7 duplicate month slips: first wins', () => {
  const slip = (partner) => ({ month: '2026-10', revenue: 1, expenses: 0, profit: 1, perPartner: [{ partner, share: 1, drawings: 0, capital: 0, netPayout: 1 }] });
  assert.equal(sanitizePartnerSettlements([slip('Nasir'), slip('Aqib')]).length, 1);
});
test('8 formatPartnerPKR strict money with Urdu digits', () => {
  assert.equal(formatPartnerPKR(true), 'Not set');
  assert.ok(formatPartnerPKR('۵۰۰۰').includes('5,000'));
});
test('9 create settlement refuses forged rows and garbage stamp', () => {
  assert.throws(() => createPartnerSettlement({ month: '2026-10', revenue: 1, expenses: 0, profit: 1, perPartner: [{ partner: 'X', share: 1, drawings: 0, capital: 0, netPayout: 1 }] }));
  const slip = createPartnerSettlement({ month: '2026-10', revenue: 1, expenses: 0, profit: 1, perPartner: [{ partner: 'Nasir', share: 1, drawings: 0, capital: 0, netPayout: 1 }] }, { confirmedAt: 'not-a-date' });
  assert.notEqual(slip.confirmedAt, 'not-a-date');
});
test('10 placeholder staff/reviewer refused', () => {
  assert.equal(normalizeStaffPerformanceNote(N({ staff: 'N/A' })), null);
  assert.equal(normalizeStaffPerformanceNote(N({ reviewer: '-' })), null);
});
test('11 zero-width staff refused, bidi cleaned', () => {
  assert.equal(normalizeStaffPerformanceNote(N({ staff: '\u200B\u200B' })), null);
  assert.equal(normalizeStaffPerformanceNote(N({ strengths: 'Good\u202Eevil' })).strengths.includes('\u202E'), false);
});
test('12 one note per staff and period, case and Urdu digits folded', () => {
  assert.equal(normalizeStaffPerformanceNoteList([N({}), N({ id: 'SPN-2', staff: 'saad' })]).length, 1);
  assert.equal(normalizeStaffPerformanceNoteList([N({}), N({ id: 'SPN-2', period: '۲۰۲۶-۱۱' })]).length, 1);
});
test('13 CSV formula injection neutralised', () => {
  assert.equal(staffPerformanceNoteCsv([N({ strengths: '=2+2' })]).includes('"=2+2"'), false);
});
test('14 summary latest is the latest period', () => {
  assert.ok(staffPerformanceNoteSummaryText([N({ id: 'a', staff: 'Zaid', period: '2026-09' }), N({ id: 'b', staff: 'Ali', period: '2026-12' })]).includes('Ali, 2026-12'));
});
test('15 entry text never doubles the full stop', () => {
  assert.equal(staffPerformanceNoteEntryText(N({ strengths: 'Good.' })).includes('Good..'), false);
});
test('16 huge scrollY refused', () => {
  assert.equal(saveDashboardPlace(store(), { scrollY: 1e12, openSectionId: null }), false);
});
test('17 whitespace or bidi section id refused', () => {
  assert.equal(saveDashboardPlace(store(), { scrollY: 10, openSectionId: '   ' }), false);
  assert.equal(saveDashboardPlace(store(), { scrollY: 10, openSectionId: 'sec\u202E' }), false);
});
test('18 collect: strict scroll, throwing page, invalid first section skipped', () => {
  assert.equal(collectDashboardPlace(null, { scrollY: true }).scrollY, 0);
  assert.equal(collectDashboardPlace({ getElementById() { throw new Error('x'); } }, { scrollY: 5 }).scrollY, 5);
  assert.equal(collectDashboardPlace({ getElementById: () => ({ querySelectorAll: () => [{ id: '  ' }, { id: 'realSec' }] }) }, { scrollY: 0 }).openSectionId, 'realSec');
});
test('19 restore guards: throwing tab hook still scrolls', () => {
  const st = store();
  saveDashboardPlace(st, { scrollY: 640, openSectionId: 'sec1' });
  let scrolled = null;
  const place = restoreDashboardPlace({ getElementById: () => ({}) }, { scrollTo: (x, y) => { scrolled = y; } }, st, () => { throw new Error('x'); });
  assert.equal(place.scrollY, 640);
  assert.equal(scrolled, 640);
});
test('20 bind guards: throwing animation frame does not kill scroll keeping', () => {
  const st = store(); const handlers = {}; let rafCalls = 0;
  const vp = {
    scrollY: 111,
    addEventListener: (t, f) => { handlers[t] = f; },
    removeEventListener: () => { throw new Error('x'); },
    requestAnimationFrame: (fn) => { rafCalls++; if (rafCalls === 1) throw new Error('raf'); fn(); },
  };
  const stop = bindDashboardPlaceKeeping(vp, null, st);
  handlers.scroll();
  vp.scrollY = 222;
  handlers.scroll();
  stop();
  assert.equal(loadDashboardPlace(st).scrollY, 222);
});
