// Add Customer device-compatibility / emergency-kit / help-guide JS batch:
// placeholder, Urdu-digit, duplicate, forge, CSV-formula and prototype guards.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../device-compatibility-note.js';
import * as E from '../emergency-kit-checklist.js';
import * as H from '../help-guide.js';

const note = { id: 'DCN-1', device: 'Field Phone A', appVersion: '1.11.0', result: 'works well', issueNote: '', dateTested: '2026-11-05' };
const kit = { id: 'EK-1', vehicle: 'Bike-01', expected: ['Spare ONU', 'Drop cable', 'Splicer'], present: ['Spare ONU'], critical: ['Splicer'], date: '2026-11-05', checker: 'Checker One' };

test('D1 placeholder device/id/version refused, placeholder issue note cleared', () => {
  assert.equal(D.normalizeDeviceCompatibilityNote({ ...note, device: 'unknown' }), null);
  assert.equal(D.normalizeDeviceCompatibilityNote({ ...note, id: 'test' }), null);
  assert.equal(D.normalizeDeviceCompatibilityNote({ ...note, appVersion: 'n/a' }), null);
  assert.equal(D.normalizeDeviceCompatibilityNote({ ...note, issueNote: 'none' }).issueNote, '');
});
test('D2 Urdu-digit date folds, year 0000 refused', () => {
  assert.equal(D.validDeviceCompatibilityNoteDay('۲۰۲۶-۱۱-۰٥'), true);
  assert.equal(D.validDeviceCompatibilityNoteDay('0000-11-05'), false);
  assert.equal(D.normalizeDeviceCompatibilityNote({ ...note, dateTested: '۲۰۲۶-۱۱-۰۵' }).dateTested, '2026-11-05');
});
test('D3 result spelling variants fold', () => {
  assert.equal(D.foldDeviceCompatibilityNoteResult('works_well'), 'works well');
  assert.equal(D.foldDeviceCompatibilityNoteResult('Works  With-Issues'), 'works with issues');
  assert.equal(D.foldDeviceCompatibilityNoteResult("doesn't work"), 'does not work');
});
test('D4 list dedupes case-variant id and same pair once', () => {
  const rows = D.normalizeDeviceCompatibilityNoteList([note,
    { ...note, id: 'dcn-1', appVersion: '2.0.0' },
    { ...note, id: 'DCN-2', device: 'Field  Phone A', appVersion: 'v1.11.0' }]);
  assert.equal(rows.length, 1);
  assert.equal(D.deviceCompatibilityNoteCounts([note, note]).total, 1);
});
test('D5 bidi/control/newline forge stripped from text', () => {
  const n = D.normalizeDeviceCompatibilityNote({ ...note, device: 'Field\u202ePhone\nA', issueNote: 'slow\u200b\nscreen' });
  assert.ok(n && !/[\u202e\u200b\n]/.test(n.device + n.issueNote));
});
test('D6 CSV formula cell guarded', () => {
  const csv = D.deviceCompatibilityNoteCsv([{ ...note, issueNote: '=cmd' }]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(!/(^|,)=cmd/m.test(csv));
});
test('D7 v-prefixed version canonical for pair lookup', () => {
  assert.equal(D.deviceCompatibilityNoteForPair([note], 'Field Phone A', 'v1.11.0').id, 'DCN-1');
  assert.equal(D.normalizeDeviceCompatibilityNote({ ...note, appVersion: 'V1.11.0' }).appVersion, '1.11.0');
});
test('E1 placeholder vehicle/checker/id refused', () => {
  assert.equal(E.recordEmergencyKitChecklist([], { ...kit, vehicle: 'unknown' }), null);
  assert.equal(E.recordEmergencyKitChecklist([], { ...kit, checker: 'n/a' }), null);
  assert.equal(E.recordEmergencyKitChecklist([], { ...kit, id: 'test' }), null);
});
test('E2 Urdu-digit date folds, year 0000 refused', () => {
  assert.equal(E.validEmergencyKitChecklistDate('۲۰۲۶-۱۱-۰۵'), true);
  assert.equal(E.validEmergencyKitChecklistDate('0000-11-05'), false);
  assert.equal(E.recordEmergencyKitChecklist([], { ...kit, date: '۲۰۲۶-۱۱-۰۵' })[0].date, '2026-11-05');
});
test('E3 case-variant id deduped, find/remove case-insensitive', () => {
  assert.equal(E.normalizeEmergencyKitChecklistList([kit, { ...kit, id: 'ek-1', checker: 'Other' }]).length, 1);
  assert.equal(E.findEmergencyKitChecklist([kit], 'ek-1').id, 'EK-1');
  assert.equal(E.removeEmergencyKitChecklist([kit], 'ek-1').length, 0);
});
test('E4 items collapse, placeholder dropped, present/critical canonical', () => {
  const r = E.recordEmergencyKitChecklist([], { ...kit,
    expected: ['Drop  cable', 'none', 'Splicer'], present: ['drop cable'], critical: ['SPLICER'] })[0];
  assert.deepEqual(r.expected, ['Drop cable', 'Splicer']);
  assert.deepEqual(r.present, ['Drop cable']);
  assert.deepEqual(r.critical, ['Splicer']);
});
test('E5 CSV formula cell guarded', () => {
  assert.ok(E.emergencyKitChecklistCsv([{ ...kit, checker: '=cmd' }]).includes("'=cmd"));
});
test('E6 duplicate annotation once, placeholder note refused', () => {
  const base = E.recordEmergencyKitChecklist([], kit);
  const a = E.addEmergencyKitChecklistAnnotation(base, 'EK-1', { date: '2026-11-06', note: 'Borrowed splicer.' });
  const b = E.addEmergencyKitChecklistAnnotation(a, 'EK-1', { date: '2026-11-06', note: 'Borrowed splicer.' });
  assert.equal(b[0].annotations.length, 1);
  assert.equal(E.addEmergencyKitChecklistAnnotation(base, 'EK-1', { date: '2026-11-06', note: 'n/a' })[0].annotations.length, 0);
});
test('E7 bidi/newline forge stripped, vehicle lookup collapses spaces', () => {
  const r = E.recordEmergencyKitChecklist([], { ...kit, vehicle: 'Bike\u202e-01\nVan', checker: 'Checker\nOne' })[0];
  assert.ok(!/[\u202e\n]/.test(r.vehicle + r.checker));
  assert.equal(E.emergencyKitChecklistsForVehicle([{ ...kit, vehicle: 'Field  Bike' }], 'field bike').length, 1);
});
test('H1 prototype topic keys resolve null', () => {
  assert.equal(H.helpTopicContent('__proto__'), null);
  assert.equal(H.helpTopicContent('constructor'), null);
  assert.equal(H.helpTopicContent('toString'), null);
  assert.equal(H.helpTopicContent(42), null);
});
test('H2 button markup empty for unknown/injected topic, known renders', () => {
  assert.equal(H.helpButtonMarkup('no_such'), '');
  assert.equal(H.helpButtonMarkup('x" onmouseover="evil'), '');
  assert.ok(H.helpButtonMarkup('add_customer').includes('data-help="add_customer"'));
});
test('H3 search folds hyphen/underscore query to topic', () => {
  assert.ok(H.searchHelpTopics('add-customer').some((r) => r.key === 'add_customer'));
  assert.ok(H.searchHelpTopics('add_customer').some((r) => r.key === 'add_customer'));
});
test('H4 handbook index survives damaged results, dedupes, escapes quote', () => {
  assert.ok(H.handbookIndexListHtml(null).includes('help-guide-empty'));
  const html = H.handbookIndexListHtml([null,
    { key: 'add_customer', title: "O'Brien" },
    { key: 'add_customer', title: 'Dup' },
    { key: 'x"evil', title: '<b>Y</b>' },
    { key: 'no_title' }]);
  assert.equal((html.match(/data-help=/g) || []).length, 2);
  assert.ok(html.includes('&#39;'));
  assert.ok(!html.includes('<b>'));
  assert.ok(html.includes('&quot;'));
});
test('H5 dialog showModal/close throwing never breaks the screen', () => {
  const els = {
    helpGuideDialog: { open: false, hidden: true,
      showModal() { throw new Error('x'); }, close() { throw new Error('y'); } },
    helpGuideTitle: {}, helpGuideBody: {}, helpGuideIndex: {},
  };
  const doc = { getElementById: (id) => els[id] || null };
  assert.equal(H.openHelpTopic('add_customer', doc), true);
  assert.equal(H.closeHelpGuide(doc), true);
  assert.equal(els.helpGuideDialog.hidden, true);
});
test('H6 init wiring failure does not stick, retry succeeds', () => {
  const bad = { getElementById: () => null, addEventListener() { throw new Error('x'); } };
  assert.equal(H.initHelpGuides(bad), false);
  const listeners = {};
  const good = { getElementById: () => null, addEventListener: (t, f) => { listeners[t] = f; } };
  assert.equal(H.initHelpGuides(good), true);
  assert.equal(typeof listeners.click, 'function');
});
