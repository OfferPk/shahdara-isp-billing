/**
 * customers-statusboard-renewal-urdunote-js.test.js — Customers
 * status-board / renewal-reminder / urdu-note JS batch (20 fixes).
 * Placeholder, duplicate, Urdu-digit, status-fold, bidi and
 * CSV-formula guards. Synthetic pattern-fake data only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalBoardMohalla, isValidBoardDate, normalizeBoardOutage,
  buildStatusBoard, filterBoardRows, boardSummary, boardHtml,
  boardCsv, boardFilename,
} from '../status-board.js';
import {
  isStrictDate, normalizeTrackerEntry, normalizeTrackerEntryList,
  reminderStatus, isReminderSeen, markReminderSeen, unseenReminders,
  renewalReminderQueue, renewalReminderText, renewalReminderSummaryText,
  renewalReminderCsv,
} from '../renewal-reminder.js';
import { normalizeUrduNote, urduNoteMarkup } from '../urdu-note.js';

const TODAY = '2026-01-20';

test('S1 board Urdu-digit date folds and scheduled window counts', () => {
  assert.equal(isValidBoardDate('۲۰۲۶-۰۱-۲۰'), true);
  assert.equal(boardFilename('۲۰۲۶-۰۱-۲۰'), 'status-board-2026-01-20.csv');
  const board = buildStatusBoard({ mohallas: ['Bani'], today: TODAY,
    windows: [{ id: 'W1', date: '۲۰۲۶-۰۱-۲۰', status: 'scheduled', mohallas: ['Bani'] }] });
  assert.equal(board.rows[0].status, 'maintenance');
});

test('S2 segment name folds and duplicate segment mappings merge', () => {
  const board = buildStatusBoard({ today: TODAY,
    outages: [{ id: 'O', area: ' splitter\u200b  a ', status: 'open' }],
    segments: [{ segment: 'Splitter  A', mohallas: ['Bani'] },
      { segment: 'splitter a', mohallas: ['Kishti'] }] });
  assert.equal(board.rows.length, 2);
  assert.ok(board.rows.every((row) => row.status === 'outage'));
});

test('S3 outage status variants fold (Resolved is not an outage)', () => {
  const board = buildStatusBoard({ mohallas: ['Bani', 'Kishti'], today: TODAY,
    outages: [{ id: 'O1', area: 'Bani', status: 'Resolved' },
      { id: 'O2', area: 'Kishti', status: 'In Progress' }] });
  const by = Object.fromEntries(board.rows.map((row) => [row.mohalla, row.status]));
  assert.equal(by.Banii, 'normal');
  assert.equal(by.Kishtii, 'degraded');
});

test('S4 window status variants fold', () => {
  const board = buildStatusBoard({ mohallas: ['Bani', 'Kishti'], today: TODAY,
    windows: [{ id: 'W1', date: TODAY, status: 'Scheduled', mohallas: ['Bani'] },
      { id: 'W2', date: '2026-01-01', status: 'IN-PROGRESS', mohallas: ['Kishti'] }] });
  assert.ok(board.rows.every((row) => row.status === 'maintenance'));
});

test('S5 placeholder mohalla and outage area make no row', () => {
  assert.equal(canonicalBoardMohalla('unknown'), null);
  assert.equal(canonicalBoardMohalla('-'), null);
  assert.equal(normalizeBoardOutage({ id: 'O', area: 'N/A', status: 'open' }), null);
  assert.equal(buildStatusBoard({ mohallas: ['unknown', 'Bani'], today: TODAY }).rows.length, 1);
});

test('S6 bidi/ZW mohalla spellings fold to one row', () => {
  const board = buildStatusBoard({ mohallas: ['Bani', 'Ba\u200bni\u202e'], today: TODAY,
    outages: [{ id: 'O', area: '\u2066BANI\u2069', status: 'open' }] });
  assert.equal(board.rows.length, 1);
  assert.equal(board.rows[0].status, 'outage');
  assert.doesNotMatch(board.rows[0].mohalla, /[\u200b\u202e\u2066\u2069]/);
});

test('S7 duplicate outage/window ids count once, numeric id kept', () => {
  const board = buildStatusBoard({ mohallas: ['Bani'], today: TODAY,
    outages: [{ id: 7, area: 'Bani', status: 'open', causeNote: 'Fault' },
      { id: ' 7 ', area: 'Bani', status: 'open', causeNote: 'Fault' }],
    windows: [{ id: 'W-1', date: TODAY, status: 'scheduled', mohallas: ['Bani'] },
      { id: 'w-1', date: TODAY, status: 'scheduled', mohallas: ['Bani'] }] });
  assert.equal(board.rows[0].sources.length, 2);
  assert.equal(board.rows[0].outageId, '7');
});

test('S8 board CSV guards formula cells and quotes CR', () => {
  const csv = boardCsv({ rows: [
    { mohalla: '=cmd', status: 'outage', sourceLabel: '+fault\rnext', sources: [{ kind: 'outage', label: 'x' }] },
    { mohalla: 'Bani', status: 'outage', sourceLabel: '@x', sources: [] }] });
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("\"'+fault\rnext\""));
  assert.ok(csv.includes("'@x"));
});

test('S9 damaged board shapes never throw and status filter folds', () => {
  assert.equal(boardSummary({ rows: 'nope' }).total, 0);
  assert.equal(boardSummary(null).total, 0);
  assert.ok(boardHtml({ rows: [{ mohalla: 'Bani', status: 'outage', sourceLabel: '', sources: 'x' }] }).includes('Bani'));
  assert.equal(filterBoardRows([null, { key: 'banii', status: 'outage' }], { status: 'Outage' }).length, 1);
});

test('R1 renewal Urdu/fullwidth-digit dates fold', () => {
  const queue = renewalReminderQueue(
    [{ id: 'LC-1', toolName: 'Tool', renewalDate: '۲۰۲۶-۱۱-۲۰', status: 'active' }], '۲۰۲۶-۱۱-۰۵', []);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].renewalDate, '2026-11-20');
  assert.equal(queue[0].daysUntil, 15);
  assert.equal(isStrictDate('２０２６-１１-２０'), true);
});

test('R2 renewal year 0000 is not a date', () => {
  assert.equal(isStrictDate('0000-01-01'), false);
  assert.equal(normalizeTrackerEntry({ id: 'LC-1', toolName: 'T', renewalDate: '0000-01-01' }), null);
});

test('R3 renewal placeholder refused, numeric id kept, placeholder provider blank', () => {
  assert.equal(normalizeTrackerEntry({ id: 'unknown', toolName: 'T', renewalDate: '2026-11-20' }), null);
  assert.equal(normalizeTrackerEntry({ id: 'LC-1', toolName: '-', renewalDate: '2026-11-20' }), null);
  const entry = normalizeTrackerEntry({ id: 42, toolName: 'T', provider: 'N/A', renewalDate: '2026-11-20' });
  assert.equal(entry.id, '42');
  assert.equal(entry.provider, '');
});

test('R4 duplicate and seen id variants fold', () => {
  const list = normalizeTrackerEntryList([
    { id: 'LC-1', toolName: 'A', renewalDate: '2026-11-20' },
    { id: 'lc-1\u200b', toolName: 'B', renewalDate: '2026-11-21' }]);
  assert.equal(list.length, 1);
  assert.equal(isReminderSeen(['lc-1'], 'LC-1'), true);
  assert.equal(markReminderSeen(['LC-1'], 'lc-1').length, 1);
});

test('R5 renewal status folds and deleted/cancelled entries drop', () => {
  assert.equal(reminderStatus(
    { id: 'LC-1', toolName: 'T', renewalDate: '2026-10-01', status: 'Renewed' }, '2026-11-05'), 'renewed');
  assert.equal(normalizeTrackerEntry(
    { id: 'LC-2', toolName: 'T', renewalDate: '2026-10-01', status: 'deleted' }), null);
  assert.equal(normalizeTrackerEntry(
    { id: 'LC-3', toolName: 'T', renewalDate: '2026-10-01', status: 'Cancelled' }), null);
});

test('R6 damaged daysUntil never prints nonsense', () => {
  const base = { licenceId: 'LC-1', toolName: 'T', renewalDate: '2026-11-20', seen: false };
  const t1 = renewalReminderText({ ...base, status: 'upcoming', daysUntil: NaN });
  const t2 = renewalReminderText({ ...base, status: 'overdue', daysUntil: 5 });
  const csv = renewalReminderCsv([{ ...base, status: 'upcoming', daysUntil: Infinity }]);
  assert.doesNotMatch(t1 + t2 + csv, /NaN|Infinity|by -|in -/);
  assert.ok(t2.includes('OVERDUE'));
});

test('R7 renewal CSV guards formula cells', () => {
  const csv = renewalReminderCsv([{ licenceId: 'LC-1', toolName: '=cmd', provider: '+vendor',
    renewalDate: '2026-11-20', status: 'upcoming', daysUntil: 1, seen: false }]);
  assert.ok(csv.includes('"\'=cmd"'));
  assert.ok(csv.includes('"\' +vendor"'.replace(' ', '')));
});

test('R8 seen is strict boolean only', () => {
  const reminder = { licenceId: 'LC-1', toolName: 'T', renewalDate: '2026-11-20',
    status: 'upcoming', daysUntil: 1, seen: 'false' };
  assert.ok(renewalReminderText(reminder).endsWith('unseen'));
  assert.equal(unseenReminders([reminder]).length, 1);
  assert.ok(renewalReminderSummaryText([reminder]).includes('1 unseen'));
});

test('U1 invisible, bidi, control and tab/NBSP note cleanup', () => {
  assert.equal(normalizeUrduNote('اگلے\u202e مہینے\u200b\t\u00a0 شکریہ\u0007'), 'اگلے مہینے شکریہ');
  assert.doesNotMatch(urduNoteMarkup({ urduNote: 'شکریہ\u202e' }), /[\u202e\u200b\u0007]/);
});

test('U2 note cap counts code points, never splits a surrogate pair', () => {
  const clean = normalizeUrduNote('ا'.repeat(199) + '😀' + 'ب'.repeat(10));
  assert.equal(Array.from(clean).length, 200);
  assert.ok(clean.endsWith('😀'));
});

test('U3 placeholder note shows nothing', () => {
  assert.equal(normalizeUrduNote('unknown'), '');
  assert.equal(normalizeUrduNote('-'), '');
  assert.equal(normalizeUrduNote('N/A'), '');
  assert.equal(urduNoteMarkup({ urduNote: 'نامعلوم' }), '');
});
