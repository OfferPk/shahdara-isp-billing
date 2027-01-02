// Chief idea 2027-01-02 (11:01 hourly, Gemini HAAN): ghar-wiring vs
// fiber fault alag ginti board — sirf aggregate ginti, zaati data
// board par kabhi nahi. Pattern-fake sirf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildFaultCauseBoard, faultCauseBoardHtml, canonicalFaultCause } from '../fault-cause-board.js';
import {
  sanitizeComplaints, setComplaintStatus, updateComplaint, canonicalComplaintFaultCause,
} from '../complaint-register.js';
import { TRANSLATIONS } from '../nav-language.js';

const ref = new Date('2027-01-15T10:00:00+05:00');
const rows = [
  { id: 'CMP-1', status: 'Resolved', faultCause: 'home', resolvedAt: '2027-01-03T10:00', customerName: 'Pattern Fake A', customerId: 'FAKE-1' },
  { id: 'CMP-2', status: 'Resolved', faultCause: 'home', resolvedAt: '2027-01-04T10:00', customerName: 'Pattern Fake B' },
  { id: 'CMP-3', status: 'Resolved', faultCause: 'home', resolvedAt: '2027-01-05T10:00' },
  { id: 'CMP-4', status: 'Resolved', faultCause: 'drop', resolvedAt: '2027-01-06T10:00' },
  { id: 'CMP-5', status: 'Resolved', faultCause: 'main', resolvedAt: '2026-12-20T10:00' },
  { id: 'CMP-6', status: 'Resolved', faultCause: '', resolvedAt: '2027-01-07T10:00' },
  { id: 'CMP-7', status: 'Open', faultCause: 'power', resolvedAt: '' },
  { id: 'CMP-1', status: 'Resolved', faultCause: 'power', resolvedAt: '2027-01-08T10:00' },
  { id: 'CMP-8', status: 'Resolved', faultCause: 'bijli', resolvedAt: '2026-12-21T10:00' },
  null, 'junk', { status: 'Resolved' },
];

test('board: aggregate ginti, repeat wajah pehle, duplicate/open bahar', () => {
  const view = buildFaultCauseBoard(rows, ref);
  assert.equal(view.month, '2027-01');
  assert.deepEqual(view.rows.map((r) => r.cause), ['home', 'drop', 'main', 'power']);
  assert.deepEqual(view.rows.map((r) => r.month), [3, 1, 0, 0]);
  assert.deepEqual(view.rows.map((r) => r.total), [3, 1, 1, 1]);
  assert.equal(view.rows[0].share, 75);
  assert.equal(view.rows[0].repeatFirst, true);
  assert.equal(view.rows[0].delta, 3);
  assert.equal(view.rows[2].delta, -1);
  assert.equal(view.summary.resolvedMonth, 5);
  assert.equal(view.summary.unrecordedMonth, 1);
  assert.equal(view.summary.topCause, 'home');
});

test('board html: zaati data nahi, khaali imaandari, hint', () => {
  const html = faultCauseBoardHtml(buildFaultCauseBoard(rows, ref), {
    hint_home: 'Carry spare router',
  });
  assert.match(html, /Home router \/ wiring<\/strong> — <bdi>3<\/bdi> this month · <bdi>75%<\/bdi>/);
  assert.match(html, /Repeat fault — check first/);
  assert.match(html, /Carry spare router/);
  assert.ok(!/Pattern Fake|FAKE-1|CMP-/.test(html), 'zaati data board par nahi');
  assert.match(faultCauseBoardHtml(buildFaultCauseBoard([], ref)), /No resolved complaint/);
  assert.equal(canonicalFaultCause(' Drop Fiber '), 'drop');
  assert.equal(canonicalFaultCause('unknown-thing'), '');
});

test('register: wajah band karte waqt mehfooz, reopen par saaf, sanitize', () => {
  const base = sanitizeComplaints([{
    id: 'CMP-9', customerId: 'FAKE-9', customerName: 'Pattern Fake',
    issueCategory: 'Router / Wi-Fi Config', reportedAt: '2027-01-02T09:00', status: 'Open',
  }]);
  assert.equal(base[0].faultCause, '');
  const resolved = setComplaintStatus(base, 'CMP-9', 'Resolved', { faultCause: 'Ghar' });
  assert.equal(resolved[0].faultCause, 'home');
  const edited = updateComplaint(resolved, 'CMP-9', { faultCause: 'main fiber' });
  assert.equal(edited[0].faultCause, 'main');
  const junk = updateComplaint(edited, 'CMP-9', { faultCause: 'customer phone 0300' });
  assert.equal(junk[0].faultCause, '', 'sirf chaar code, free text kabhi nahi');
  const reopened = setComplaintStatus(resolved, 'CMP-9', 'Open');
  assert.equal(reopened[0].faultCause, '');
  assert.equal(canonicalComplaintFaultCause('bijli'), 'power');
  // Backup/restore raasta sanitize se guzarta hai: wajah bachti hai.
  const roundTrip = sanitizeComplaints(JSON.parse(JSON.stringify(resolved)));
  assert.equal(roundTrip[0].faultCause, 'home');
});

test('wiring/i18n: analytics section, card select, 18 keys parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderFaultCauseBoard\(\)/);
  assert.match(app, /faultCauseSection/);
  assert.match(app, /buildFaultCauseBoard\(loadComplaints\(\), new Date\(\)\)/);
  const register = readFileSync(new URL('../complaint-register.js', import.meta.url), 'utf8');
  assert.match(register, /data-complaint-field="faultCause"/);
  const keys = ['heading', 'summary', 'empty', 'note', 'label', 'home', 'drop', 'main', 'power',
    'not_recorded', 'this_month', 'all_time', 'vs_prev', 'repeat_first',
    'hint_home', 'hint_drop', 'hint_main', 'hint_power'].map((k) => `faultcause_${k}`);
  for (const key of keys) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
  }
});
