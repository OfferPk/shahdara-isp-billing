// Installation drop-cable / drop-cable-history / fiber-drum JS batch.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanDropCableCondition, validDropCableDate, normalizeDropCableRecord,
  normalizeDropCableList, historyForDropCableCustomer, dropCableCsv,
  dropCableCustomerHtml,
} from '../drop-cable.js';
import {
  validDropCableHistoryDate, normalizeDropCableHistoryList,
  addDropCableHistoryFollowUp, dropCableHistoryText, dropCableHistoryCsv,
} from '../drop-cable-history.js';
import {
  sanitizeFiberDrums, addDrum, recordCut, drumUsedMeters, drumRemainingMeters,
} from '../fiber-drum-tracker.js';

const entry = { id: '1', customer: 'Fake A', date: '2026-12-01', reason: 'sag', replacedBy: 'Tech', cableLengthM: 10, followUps: [] };

test('1 condition is case-insensitive', () => {
  assert.equal(cleanDropCableCondition(' Poor '), 'poor');
});
test('2 Urdu-digit drop date normalizes to ASCII', () => {
  assert.equal(validDropCableDate('۲۰۲۶-۱۲-۱۹'), '2026-12-19');
});
test('3 bidi/ZWSP stripped from id, customer, note', () => {
  const r = normalizeDropCableRecord({ id: 'a\u200b1', customer: 'Ali\u202e Raza', date: '2026-12-01', condition: 'poor', routeNote: 'x\u200by' });
  assert.deepEqual([r.id, r.customer, r.routeNote], ['a1', 'Ali Raza', 'xy']);
});
test('4 drop CSV neutralizes formula cells and CR', () => {
  const csv = dropCableCsv([{ id: '1', customer: '=cmd', date: '2026-12-01', condition: 'poor', routeNote: '+x\r y' }]);
  assert.ok(csv.includes("'=cmd") && csv.includes("'+x y") && !csv.includes('\r'));
});
test('5 archived/deleted drop records are excluded', () => {
  assert.equal(normalizeDropCableList([{ id: '1', customer: 'Fake A', date: '2026-12-01', condition: 'poor', archived: true }]).length, 0);
});
test('6 customer match ignores repeated whitespace', () => {
  assert.equal(historyForDropCableCustomer([{ id: '1', customer: 'Ali  Raza', date: '2026-12-01', condition: 'poor' }], 'Ali Raza').length, 1);
});
test('7 single quote escaped in drop HTML', () => {
  assert.ok(dropCableCustomerHtml([], "O'Brien").includes('O&#39;Brien'));
});
test('8 Urdu-digit history date accepted and stored ASCII', () => {
  assert.equal(validDropCableHistoryDate('۲۰۲۶-۱۲-۱۹'), true);
  assert.equal(normalizeDropCableHistoryList([{ ...entry, date: '۲۰۲۶-۱۲-۰۱' }])[0].date, '2026-12-01');
});
test('9 Urdu-digit length with Arabic decimal separator parses', () => {
  assert.equal(normalizeDropCableHistoryList([{ ...entry, cableLengthM: '۱۲٫۵' }])[0].cableLengthM, 12.5);
});
test('10 hex/exponent length strings are refused', () => {
  assert.equal(normalizeDropCableHistoryList([{ ...entry, cableLengthM: '0x10' }])[0].cableLengthM, null);
  assert.equal(normalizeDropCableHistoryList([{ ...entry, cableLengthM: '1e3' }])[0].cableLengthM, null);
});
test('11 follow-ups deduped, date-ordered, latest is max date', () => {
  const text = dropCableHistoryText({ ...entry, followUps: [
    { date: '2026-12-10', note: 'ok' }, { date: '2026-12-05', note: 'check' }, { date: '2026-12-05', note: 'check' }] });
  assert.ok(text.includes('2 dated follow-up notes, latest 2026-12-10'));
});
test('12 archived/deleted history entries are excluded', () => {
  assert.equal(normalizeDropCableHistoryList([{ ...entry, archived: true }]).length, 0);
  assert.equal(normalizeDropCableHistoryList([{ ...entry, deleted: true }]).length, 0);
});
test('13 duplicate follow-up append is a no-op', () => {
  const once = addDropCableHistoryFollowUp([entry], '1', { date: '2026-12-05', note: 'check' });
  const twice = addDropCableHistoryFollowUp(once, '1', { date: '2026-12-05', note: 'check' });
  assert.equal(twice[0].followUps.length, 1);
});
test('14 history CSV neutralizes formula cells', () => {
  const csv = dropCableHistoryCsv([{ ...entry, customer: '@cmd', reason: '=x' }]);
  assert.ok(csv.includes('"\'@cmd"') && csv.includes('"\'=x"'));
});
test('15 blank jacket mark is refused, never fake zero', () => {
  assert.throws(() => recordCut(
    [{ drumId: 'DRUM-101', label: 'Fake drum', initialLength: 100, cuts: [] }], [],
    { drumId: 'DRUM-101', date: '2026-12-01', startMark: '', endMark: 10 }), /Jacket marks/);
});
test('16 boolean/null drum length and marks are refused', () => {
  assert.equal(sanitizeFiberDrums([{ drumId: 'DRUM-101', label: 'Fake', initialLength: true, cuts: [] }]).length, 0);
  const clean = sanitizeFiberDrums([{ drumId: 'DRUM-101', label: 'Fake', initialLength: 100,
    cuts: [{ date: '2026-12-01', startMark: null, endMark: 5 }] }]);
  assert.equal(clean[0].cuts.length, 0);
});
test('17 duplicate drumId is reassigned, never shared', () => {
  const clean = sanitizeFiberDrums([
    { drumId: 'DRUM-101', label: 'A fake', initialLength: 100, cuts: [] },
    { drumId: 'DRUM-101', label: 'B fake', initialLength: 50, cuts: [] }]);
  assert.deepEqual(clean.map((d) => d.drumId), ['DRUM-101', 'DRUM-102']);
});
test('18 forged negative/Infinity metersUsed never subtracts', () => {
  assert.equal(drumUsedMeters({ cuts: [{ metersUsed: -50 }, { metersUsed: Infinity }, { metersUsed: 'x' }] }), 0);
  assert.equal(drumRemainingMeters({ initialLength: 10, cuts: [{ metersUsed: 25 }] }), 0);
});
test('19 Urdu-digit drum length parses, hex length refused', () => {
  assert.equal(addDrum([], { label: 'Fake drum', initialLength: '۱۰۰' })[0].initialLength, 100);
  assert.equal(sanitizeFiberDrums([{ label: 'Fake', initialLength: '0x64', cuts: [] }]).length, 0);
});
test('20 forged createdAt dropped, bidi label stripped, cutId stays unique', () => {
  const clean = sanitizeFiberDrums([{ label: 'Fake\u202e drum', initialLength: 10, createdAt: 'not-a-date', cuts: [] }]);
  assert.equal(clean[0].createdAt, '');
  assert.equal(clean[0].label, 'Fake drum');
  const cut = recordCut(
    [{ drumId: 'DRUM-101', label: 'Fake', initialLength: 100,
       cuts: [{ cutId: 'DRUM-101-C2', date: '2026-12-01', startMark: 0, endMark: 1 }] }], [],
    { drumId: 'DRUM-101', date: '2026-12-02', startMark: 1, endMark: 2 }).cut;
  assert.equal(cut.cutId, 'DRUM-101-C3');
});
