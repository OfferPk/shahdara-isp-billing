import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validChangeRequestDate, normalizeChangeRequest, normalizeChangeRequestList,
  findChangeRequest, removeChangeRequest, setChangeRequestStatus,
  changeRequestMohallaOf, filterChangeRequests, changeRequestsHtml,
  changeRequestsCsv, changeRequestFilename,
} from '../change-requests.js';
import {
  normalizeVulnerableNote, normalizeVulnerableNoteList, findVulnerableNote,
  removeVulnerableNote, updateVulnerableNote, vulnerableNoteCsv,
} from '../vulnerable-note.js';
import {
  validAccessibilityNoteDay, normalizeAccessibilityNote,
  normalizeAccessibilityNoteList, findAccessibilityNote,
  accessibilityNotesByScreen, accessibilityNoteScreenStatus,
  accessibilityNoteCsv,
} from '../accessibility-note.js';

// Pattern-fake data only.

test('1 CR placeholder id/customer/decline-reason refused, optional fields null', () => {
  assert.equal(normalizeChangeRequest({ id: 'N/A', customerId: 'c-1', type: 'other' }), null);
  assert.equal(normalizeChangeRequest({ id: 'r-1', customerId: 'not set', type: 'other' }), null);
  assert.equal(normalizeChangeRequest({ id: 'r-1', customerId: 'c-1', type: 'other', status: 'declined', declineReason: 'N/A' }), null);
  const row = normalizeChangeRequest({ id: 'r-1', customerId: 'c-1', type: 'other', customerName: 'Not set', handler: '-', detail: 'unknown' });
  assert.equal(row.customerName, null); assert.equal(row.handler, null); assert.equal(row.detail, null);
  assert.equal(setChangeRequestStatus([row], 'r-1', 'declined', { declineReason: 'tbd' }).refusal, 'decline-needs-reason');
});

test('2 CR numeric id/customer accepted as text', () => {
  const row = normalizeChangeRequest({ id: 7, customerId: 42, type: 'other' });
  assert.equal(row.id, '7'); assert.equal(row.customerId, '42');
});

test('3 CR bidi/ZW forge stripped from text fields', () => {
  const row = normalizeChangeRequest({ id: 'r-1', customerId: 'c-1', type: 'other', customerName: 'Ali\u202eKhan\u200b', handler: 'Sa\u200bad' });
  assert.equal(row.customerName, 'Ali Khan'); assert.equal(row.handler, 'Sa ad');
});

test('4 CR type/status spelling folded in record, filter and status move', () => {
  const row = normalizeChangeRequest({ id: 'r-1', customerId: 'c-1', type: 'Package Change', status: 'IN-PROGRESS' });
  assert.equal(row.type, 'package_change'); assert.equal(row.status, 'in_progress');
  assert.equal(filterChangeRequests([row], { type: 'package change', status: 'in progress' }).length, 1);
  assert.equal(setChangeRequestStatus([row], 'r-1', 'Done').applied, true);
});

test('5 CR Urdu-digit date folded to ASCII, filename too', () => {
  assert.equal(normalizeChangeRequest({ id: 'r-1', customerId: 'c-1', type: 'other', dateRequested: '۲۰۲۶-۱۱-۰۲' }).dateRequested, '2026-11-02');
  assert.equal(changeRequestFilename('۲۰۲۶-۱۱-۰۲'), 'change-requests-2026-11-02.csv');
});

test('6 CR duplicate id deduped in stored list, id ops case-insensitive', () => {
  const list = normalizeChangeRequestList([
    { id: 'r-1', customerId: 'c-1', type: 'other' },
    { id: 'R-1', customerId: 'c-2', type: 'relocation' },
  ]);
  assert.equal(list.length, 1);
  assert.equal(findChangeRequest(list, 'R-1').customerId, 'c-1');
  assert.equal(removeChangeRequest(list, 'R-1').length, 0);
});

test('7 CR placeholder mohalla falls back to area', () => {
  assert.equal(changeRequestMohallaOf({ customerId: 'c-1' }, [{ id: 'c-1', mohalla: 'Not set', area: 'Bani' }]), 'Bani');
  assert.equal(changeRequestMohallaOf({ customerId: 'c-1' }, [{ id: 'C-1', mohalla: 'Kishti' }]), 'Kishti');
});

test('8 CR CSV formula guard and names-option guard', () => {
  const csv = changeRequestsCsv([{ id: 'r-1', customerId: 'c-1', customerName: '=2+2', type: 'other' }]);
  assert.ok(csv.includes("'=2+2"));
  const html = changeRequestsHtml(
    [{ id: 'r-1', customerId: 'c-1', customerName: 'Real Name', type: 'other' }],
    { names: { 'c-1': { x: 1 } } },
  );
  assert.ok(html.includes('Real Name'));
  assert.ok(!html.includes('[object Object]'));
});

test('9 CR year 0000 date refused', () => {
  assert.equal(validChangeRequestDate('0000-01-01'), null);
});

test('10 VN placeholder id/customer refused, numeric accepted', () => {
  assert.equal(normalizeVulnerableNote({ id: 'N/A', customerId: 'Cust A' }), null);
  assert.equal(normalizeVulnerableNote({ id: 'VN-1', customerId: 'unknown' }), null);
  assert.equal(normalizeVulnerableNote({ id: 3, customerId: 9 }).customerId, '9');
});

test('11 VN stored duplicate id/customer deduped, one note per customer', () => {
  const list = normalizeVulnerableNoteList([
    { id: 'VN-1', customerId: 'Cust A' },
    { id: 'vn-1', customerId: 'Cust B' },
    { id: 'VN-2', customerId: 'cust a' },
  ]);
  assert.equal(list.length, 1);
});

test('12 VN need-label spelling and separators folded', () => {
  const note = normalizeVulnerableNote({ id: 'VN-1', customerId: 'Cust A', needs: ['no phone', 'needs_extra_time', 'Family Member Present'] });
  assert.deepEqual(note.needs, ['no-phone', 'needs-extra-time', 'family-member-present']);
  assert.deepEqual(normalizeVulnerableNote({ id: 'VN-1', customerId: 'Cust A', needs: 'elderly; no-phone' }).needs, ['elderly', 'no-phone']);
});

test('13 VN placeholder/bidi note cleaned', () => {
  assert.equal(normalizeVulnerableNote({ id: 'VN-1', customerId: 'Cust A', note: 'N/A' }).note, '');
  assert.equal(normalizeVulnerableNote({ id: 'VN-1', customerId: 'Cust A', note: 'Knock\u202eloudly' }).note, 'Knock loudly');
});

test('14 VN id lookup/remove/update case-insensitive', () => {
  const list = [{ id: 'VN-1', customerId: 'Cust A', needs: [], note: '' }];
  assert.ok(findVulnerableNote(list, 'vn-1'));
  assert.equal(removeVulnerableNote(list, 'vn-1').length, 0);
  assert.equal(updateVulnerableNote(list, 'vn-1', { note: 'New.' })[0].note, 'New.');
});

test('15 VN CSV formula guard', () => {
  assert.ok(vulnerableNoteCsv([{ id: 'VN-1', customerId: 'Cust A', note: '=cmd' }]).includes("'=cmd"));
});

test('16 AN placeholder id/screen/issue refused, numeric id ok, workaround placeholder empty', () => {
  assert.equal(normalizeAccessibilityNote({ id: 'N/A', screen: 'Add', issue: 'x', date: '2026-11-04' }), null);
  assert.equal(normalizeAccessibilityNote({ id: 'AN-1', screen: 'Not set', issue: 'x', date: '2026-11-04' }), null);
  assert.equal(normalizeAccessibilityNote({ id: 5, screen: 'Add', issue: 'x', workaround: 'N/A', date: '2026-11-04' }).workaround, '');
});

test('17 AN Urdu-digit date folded, year 0000 refused', () => {
  assert.equal(normalizeAccessibilityNote({ id: 'AN-1', screen: 'Add', issue: 'x', date: '۲۰۲۶-۱۱-۰۴' }).date, '2026-11-04');
  assert.equal(validAccessibilityNoteDay('0000-02-29'), false);
});

test('18 AN duplicate id case-variant deduped, lookup folded', () => {
  const list = normalizeAccessibilityNoteList([
    { id: 'AN-1', screen: 'Add', issue: 'x', date: '2026-11-04' },
    { id: 'an-1', screen: 'Add', issue: 'y', date: '2026-11-04' },
  ]);
  assert.equal(list.length, 1);
  assert.ok(findAccessibilityNote(list, 'an-1'));
});

test('19 AN screen spacing/bidi grouped together, placeholder screen skipped', () => {
  const groups = accessibilityNotesByScreen([
    { id: 'AN-1', screen: 'Add  Customer', issue: 'x', date: '2026-11-04' },
    { id: 'AN-2', screen: 'Add\u202e Customer', issue: 'y', date: '2026-11-05' },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(accessibilityNoteScreenStatus([], ['Not set', 'Add']).length, 1);
});

test('20 AN CSV formula guard and exact-duplicate note deduped', () => {
  assert.ok(accessibilityNoteCsv([{ id: 'AN-1', screen: 'Add', issue: '=cmd', date: '2026-11-04' }]).includes("'=cmd"));
  const list = normalizeAccessibilityNoteList([
    { id: 'AN-1', screen: 'Add', issue: 'Small text', date: '2026-11-04' },
    { id: 'AN-2', screen: 'add', issue: 'small text', date: '2026-11-04' },
  ]);
  assert.equal(list.length, 1);
});
