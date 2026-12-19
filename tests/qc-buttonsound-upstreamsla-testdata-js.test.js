// QC button-press-sound / upstream-sla-log / test-data-separation-note
// JS batch pins (20 fixes). Synthetic pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isButtonSoundEnabled, setButtonSoundEnabled, variantForButton,
  playButtonClick, setupButtonPressFeedback
} from '../button-press-sound.js';
import {
  buildUpstreamSlaLog, buildUpstreamSlaCsv, monthHoursFor,
  upstreamIncidentDurationHours, upstreamSlaCsvFilename
} from '../upstream-sla-log.js';
import {
  normalizeTestDataSeparationNote, normalizeTestDataSeparationNoteList,
  recordTestDataSeparationNote, clearTestDataSeparationNote,
  testDataSeparationNoteForSet, normalizeTestDataSeparationLedgerRecords,
  splitTestDataRecords, testDataSeparationNoteCsv,
  testDataSeparationNoteHtml, validTestDataSeparationDay
} from '../test-data-separation-note.js';

const store = (v) => ({ getItem: () => v, setItem(k, val) { this.v = val; } });
function fakeCtx() {
  const rec = { osc: [] };
  const ctx = { currentTime: 1, state: 'running', destination: {}, resume: () => Promise.resolve(),
    createOscillator: () => { const o = { type: null, frequency: { setValueAtTime(v) { o.f = v; } }, connect() {}, start() {}, stop() {} }; rec.osc.push(o); return o; },
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }) };
  return { ctx, rec };
}
function fakeDoc() {
  const ls = {};
  return { addEventListener(t, f) { (ls[t] ??= []).push(f); }, removeEventListener() {},
    fire(ev) { for (const f of ls.pointerdown || []) f(ev); } };
}
function mkBtn(o = {}) {
  const el = { disabled: false, getAttribute: () => null,
    closest: (s) => s.split(',').map((x) => x.trim()).includes('button') ? el : null, ...o };
  return el;
}
const complaint = (o = {}) => ({ id: 'CMP-101', customerId: 'AREA_OUTAGE', customerName: 'AREA_OUTAGE',
  zone: 'Fixture Zone', issueCategory: 'Main Uplink / NayaPay Down',
  reportedAt: '2026-10-03T01:00', resolvedAt: '2026-10-03T04:30', downtimeHours: 3.5,
  status: 'Resolved', resolutionNote: 'restored', ...o });
const overheads = (amount = 35000) => ({ templates: [{ id: 'upstream-bandwidth', defaultAmount: amount }], postings: [] });
const emptyState = { customers: [], expenses: [] };
const note = (o = {}) => ({ id: 'TDS-1', setRef: 'SET-1', records: ['CUST-T1', 'BILL-T1'],
  method: 'marked TEST prefix', dateCreated: '2026-11-05', dateCleared: '', ...o });

test('1 storage off spellings trim/case/bool/number stay off, garbage defaults on', () => {
  for (const v of [' FALSE ', 'False', 'off', 'no', 0, false]) assert.equal(isButtonSoundEnabled(store(v)), false, String(v));
  assert.equal(isButtonSoundEnabled(store('garbage')), true);
  assert.equal(isButtonSoundEnabled(store(' TRUE ')), true);
});
test('2 setEnabled string false/0/off writes 0, never truthy 1', () => {
  for (const v of ['false', '0', 'off', false]) { const s = store(null); setButtonSoundEnabled(s, v); assert.equal(s.v, '0', String(v)); }
  const s = store(null); setButtonSoundEnabled(s, 'true'); assert.equal(s.v, '1');
});
test('3 play enabled false-spellings are a no-op', () => {
  for (const v of ['false', 0, '0', 'off']) {
    const { ctx, rec } = fakeCtx(); let vib = 0;
    playButtonClick('standard', { audioCtx: ctx, vibrate: () => vib++, enabled: v });
    assert.equal(rec.osc.length, 0, String(v)); assert.equal(vib, 0);
  }
});
test('4 proto/constructor variant falls back to standard own-property only', () => {
  for (const v of ['__proto__', 'constructor', 'toString']) {
    const { ctx, rec } = fakeCtx();
    playButtonClick(v, { audioCtx: ctx, vibrate: () => {}, enabled: true });
    assert.equal(rec.osc[0].type, 'triangle', v); assert.equal(rec.osc[0].f, 1500, v);
  }
});
test('5 variantForButton forged closest throw returns standard', () => {
  assert.equal(variantForButton({ closest: () => { throw new Error('x'); } }), 'standard');
});
test('6 handler guards: aria-disabled case, disabled string, secondary pointer skip; missing getAttribute still clicks', () => {
  const doc = fakeDoc(); const { ctx, rec } = fakeCtx();
  setupButtonPressFeedback({ document: doc, storage: store('1'), createAudioContext: () => ctx, vibrate: () => {} });
  doc.fire({ button: 0, isPrimary: true, target: mkBtn({ getAttribute: () => ' TRUE ' }) });
  doc.fire({ button: 0, isPrimary: true, target: mkBtn({ disabled: 'true' }) });
  doc.fire({ button: 0, isPrimary: false, target: mkBtn() });
  assert.equal(rec.osc.length, 0);
  const el = mkBtn(); delete el.getAttribute;
  doc.fire({ button: 0, isPrimary: true, target: el });
  assert.equal(rec.osc.length, 1);
});
test('7 downtime strict bool/array/hex/scientific refuse, Urdu digit folds', () => {
  for (const v of [true, [5], '0x10', '1e1', { valueOf: () => 5 }])
    assert.equal(upstreamIncidentDurationHours(complaint({ downtimeHours: v, resolvedAt: '' })), null, String(v));
  assert.equal(upstreamIncidentDurationHours(complaint({ downtimeHours: '۵' })), 5);
  assert.equal(upstreamIncidentDurationHours(complaint({ downtimeHours: '3.5' })), 3.5);
});
test('8 status fold resolved fallback; open incident with stale stored hours is unmeasured', () => {
  assert.equal(upstreamIncidentDurationHours(complaint({ status: ' resolved ', downtimeHours: null, resolvedAt: '2026-10-03T02:30' })), 1.5);
  assert.equal(upstreamIncidentDurationHours(complaint({ status: 'Open', downtimeHours: 9, resolvedAt: '' })), null);
  assert.equal(upstreamIncidentDurationHours(complaint({ status: 'In Progress', downtimeHours: 9, resolvedAt: '' })), null);
});
test('9 category case/whitespace variant still counts as upstream', () => {
  const c = buildUpstreamSlaLog([complaint({ issueCategory: '  main uplink  /  nayapay down ' })], overheads(), emptyState, '2026-10');
  assert.equal(c.incidentCount, 1); assert.equal(c.totalDowntimeHours, 3.5);
});
test('10 duplicate incident id case-variant counted once', () => {
  const c = buildUpstreamSlaLog([complaint(), complaint({ id: ' cmp-101 ' })], overheads(), emptyState, '2026-10');
  assert.equal(c.incidentCount, 1); assert.equal(c.totalDowntimeHours, 3.5);
});
test('11 impossible reported date excluded, Urdu-digit reported date included', () => {
  const c = buildUpstreamSlaLog([
    complaint({ id: 'CMP-201', reportedAt: '2026-10-32T01:00' }),
    complaint({ id: 'CMP-202', reportedAt: '۲۰۲۶-۱۰-۰۳T۰۱:۰۰' })
  ], overheads(), emptyState, '2026-10');
  assert.equal(c.incidentCount, 1); assert.equal(c.incidents[0].id, 'CMP-202');
});
test('12 month Urdu/trim folds, year 0000 refused', () => {
  assert.equal(monthHoursFor(' ۲۰۲۶-۱۰ '), 744);
  assert.equal(monthHoursFor('0000-02'), null);
  const c = buildUpstreamSlaLog([complaint()], overheads(), emptyState, '۲۰۲۶-۱۰');
  assert.equal(c.month, '2026-10'); assert.equal(c.incidentCount, 1);
});
test('13 suggested rebate never exceeds the bandwidth bill', () => {
  const c = buildUpstreamSlaLog([complaint({ downtimeHours: 900 })], overheads(35000), emptyState, '2026-10');
  assert.equal(c.availabilityPct, 0); assert.equal(c.suggestedRebate, 35000);
});
test('14 SLA CSV formula guard and filename month sanitize', () => {
  const c = buildUpstreamSlaLog([complaint({ zone: '=cmd', resolutionNote: '@sum' })], overheads(), emptyState, '2026-10');
  const csv = buildUpstreamSlaCsv(c);
  assert.ok(csv.includes("'=cmd")); assert.ok(csv.includes("'@sum"));
  assert.equal(upstreamSlaCsvFilename({ month: '../../etc' }), 'upstream-sla-claim-month_filtered.csv');
  assert.equal(upstreamSlaCsvFilename({ month: '2026-10' }), 'upstream-sla-claim-2026-10_filtered.csv');
});
test('15 placeholder/invisible/bidi id, setRef, method, records refused or cleaned', () => {
  for (const o of [{ id: '-' }, { id: 'n/a' }, { setRef: 'unknown' }, { method: '\u200b\u200b' }, { records: ['-', '\u200b'] }])
    assert.equal(normalizeTestDataSeparationNote(note(o)), null, JSON.stringify(o));
  const n = normalizeTestDataSeparationNote(note({ method: 'marked\u202eTEST\nprefix', setRef: 'SET\u200b-1' }));
  assert.ok(n); assert.ok(!/[\u202e\n\u200b]/.test(n.method + n.setRef));
});
test('16 duplicate note id case-variant once in list and record', () => {
  assert.equal(normalizeTestDataSeparationNoteList([note(), note({ id: ' tds-1 ' })]).length, 1);
  assert.equal(recordTestDataSeparationNote([note()], note({ id: 'tds-1', setRef: 'SET-9' })).length, 1);
});
test('17 Urdu-digit dates fold, year 0000 refused', () => {
  const n = normalizeTestDataSeparationNote(note({ dateCreated: '۲۰۲۶-۱۱-۰۵', dateCleared: '۲۰۲۶-۱۱-۰۶' }));
  assert.equal(n.dateCreated, '2026-11-05'); assert.equal(n.dateCleared, '2026-11-06');
  assert.equal(validTestDataSeparationDay('0000-01-01'), false);
});
test('18 ledger duplicate ref once, unsafe amount refused, numeric ref folds', () => {
  assert.deepEqual(normalizeTestDataSeparationLedgerRecords([
    { ref: 'CUST-T1', amount: 3000 }, { ref: ' cust-t1 ', amount: 3000 },
    { ref: 'BIG', amount: Number.MAX_SAFE_INTEGER + 1 }, { ref: 123, amount: 500 }
  ]), [{ ref: 'CUST-T1', amount: 3000 }, { ref: '123', amount: 500 }]);
});
test('19 test-data CSV formula guard, CR cleaned from labels', () => {
  const csv = testDataSeparationNoteCsv([note({ method: '=cmd', setRef: 'SET\rX' })]);
  assert.ok(csv.includes("'=cmd"), csv);
  assert.ok(!csv.includes('\rX'), csv); assert.ok(csv.includes('SET X'), csv);
});
test('20 canonical clear/lookup/records: case, double-space, numeric, Urdu date', () => {
  const cleared = clearTestDataSeparationNote([note({ setRef: 'SET  1' })], ' tds-1 ', '۲۰۲۶-۱۱-۰۶');
  assert.equal(cleared[0].dateCleared, '2026-11-06');
  assert.ok(testDataSeparationNoteForSet([note({ setRef: 'SET  1' })], 'set 1'));
  const split = splitTestDataRecords([note({ records: ['CUST  T1', 123] })],
    [{ ref: 'cust t1', amount: 100 }, { ref: '123', amount: 50 }, { ref: 'LIVE-1', amount: 25 }]);
  assert.equal(split.testTotal, 150); assert.equal(split.liveTotal, 25);
  const html = testDataSeparationNoteHtml(note({ setRef: '<a> & "b"' }));
  assert.ok(html.includes('&lt;a&gt; &amp; &quot;b&quot;'), html);
});
