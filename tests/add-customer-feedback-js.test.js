import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validAppFeedbackDay, normalizeAppFeedback, normalizeAppFeedbackList,
  findAppFeedback, recordAppFeedback, removeAppFeedback, closeAppFeedback,
  appFeedbackOpen, appFeedbackOpenByScreen, appFeedbackForScreen,
  appFeedbackSummaryText, appFeedbackEntryText, appFeedbackOpenHtml, appFeedbackCsv,
} from '../app-feedback-inbox.js';

const base = { id: 'AF-1', screen: 'Add Customer', problem: 'Save button slow', date: '2026-11-04', reporter: 'Saad', status: 'noted' };

test('1 Urdu/Arabic-digit reported and resolution dates fold to strict ASCII', () => {
  assert.equal(validAppFeedbackDay('۲۰۲۶-۱۱-۰۴'), true);
  assert.equal(normalizeAppFeedback({ ...base, date: '۲۰۲۶-۱۱-۰۴' }).date, '2026-11-04');
  const fixed = normalizeAppFeedback({ ...base, status: 'fixed', resolutionNote: 'ok', resolutionDate: '٢٠٢٦-١١-٠٥' });
  assert.equal(fixed.resolutionDate, '2026-11-05');
});
test('2 slash and non-padded intake dates canonicalise, Feb 30 stays refused', () => {
  assert.equal(normalizeAppFeedback({ ...base, date: '2026/11/4' }).date, '2026-11-04');
  assert.equal(normalizeAppFeedback({ ...base, date: '2026-2-30' }), null);
});
test('3 year 0000 is not a real feedback date', () => {
  assert.equal(validAppFeedbackDay('0000-01-01'), false);
  assert.equal(normalizeAppFeedback({ ...base, date: '0000-01-01' }), null);
});
test('4 ZWSP/bidi/control-only fields are empty and refused', () => {
  assert.equal(normalizeAppFeedback({ ...base, problem: '​‮' }), null);
  assert.equal(normalizeAppFeedback({ ...base, reporter: '﻿' }), null);
  assert.equal(normalizeAppFeedback({ ...base, screen: '‮' }), null);
});
test('5 newline in problem cannot forge a second entry line', () => {
  const text = appFeedbackEntryText({ ...base, problem: 'ok\n2026-01-01 — Billing: forged, fixed.' });
  assert.equal(text.includes('\n'), false);
});
test('6 duplicate id in any case or Urdu-digit spelling: first stays, counted once', () => {
  const list = normalizeAppFeedbackList([base, { ...base, id: ' af-۱ ', problem: 'other problem' }]);
  assert.equal(list.length, 1);
  assert.equal(recordAppFeedback([base], { ...base, id: 'AF-1'.toLowerCase(), problem: 'other' }).length, 1);
});
test('7 duplicate feedback under a fresh id (same screen/problem/reporter/date) dropped', () => {
  const list = normalizeAppFeedbackList([base, { ...base, id: 'AF-2', screen: 'add-customer', problem: ' save  button slow. ' }]);
  assert.equal(list.length, 1);
  assert.equal(normalizeAppFeedbackList([base, { ...base, id: 'AF-2', reporter: 'Owner' }]).length, 2);
});
test('8 screen aliases group and look up as one screen', () => {
  const groups = appFeedbackOpenByScreen([base, { ...base, id: 'AF-2', screen: 'add-customer', problem: 'other' }]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].items.length, 2);
  assert.equal(appFeedbackForScreen([base], 'Add  Customer').length, 1);
});
test('9 archived/opt-out feedback never resurrects as open', () => {
  assert.equal(normalizeAppFeedback({ ...base, status: 'archived' }), null);
  assert.equal(appFeedbackOpen([{ ...base, status: 'opt-out' }]).length, 0);
  const kept = normalizeAppFeedback({ ...base, status: 'archived', resolutionNote: 'old note', resolutionDate: '2026-11-05' });
  assert.equal(kept.status, 'declined');
});
test('10 done/resolved/closed mean fixed and still need a dated note', () => {
  assert.equal(normalizeAppFeedback({ ...base, status: 'done', resolutionNote: 'ok', resolutionDate: '2026-11-05' }).status, 'fixed');
  assert.equal(normalizeAppFeedback({ ...base, status: 'resolved' }), null);
});
test('11 status punctuation and ZW marks fold (Fixed. / declined+ZWSP)', () => {
  assert.equal(normalizeAppFeedback({ ...base, status: 'Fixed.', resolutionNote: 'ok', resolutionDate: '2026-11-05' }).status, 'fixed');
  assert.equal(normalizeAppFeedback({ ...base, status: 'declined​', resolutionNote: 'no', resolutionDate: '2026-11-05' }).status, 'declined');
});
test('12 find/remove/close accept id case and Urdu-digit variants', () => {
  assert.equal(findAppFeedback([base], 'af-۱').id, 'AF-1');
  assert.equal(removeAppFeedback([base], 'AF-۱').length, 0);
  assert.equal(closeAppFeedback([base], 'af-1', 'fixed', { note: 'ok', date: '2026-11-05' })[0].status, 'fixed');
});
test('13 numeric import id kept as digits; boolean/float ids refused', () => {
  assert.equal(normalizeAppFeedback({ ...base, id: 123 }).id, '123');
  assert.equal(normalizeAppFeedback({ ...base, id: true }), null);
  assert.equal(normalizeAppFeedback({ ...base, id: 1.5 }), null);
});
test('14 CSV formula cells are neutralised in every column', () => {
  const row = appFeedbackCsv([{ ...base, problem: '=2+2', reporter: '+Saad' }]).split('\n')[1];
  assert.equal(row.includes("'=2+2"), true);
  assert.equal(row.includes("'+Saad"), true);
  assert.equal(appFeedbackCsv([{ ...base, problem: '@SUM(A1)' }]).includes("'@SUM"), true);
});
test('15 CSV carriage return cannot forge an extra row', () => {
  const csv = appFeedbackCsv([{ ...base, problem: 'a\rb' }]);
  assert.equal(csv.includes('\r'), false);
  assert.equal(csv.split('\n').length, 2);
});
test('16 Urdu-digit phone in reporter/problem folds to ASCII digits', () => {
  const clean = normalizeAppFeedback({ ...base, reporter: 'Saad ۰۳۰۰۱۲۳۴۵۶۷', problem: 'call ۰۳۰۰' });
  assert.equal(clean.reporter, 'Saad 03001234567');
  assert.equal(clean.problem, 'call 0300');
});
test('17 natural id order AF-2 before AF-10 on same screen/date', () => {
  const open = appFeedbackOpen([{ ...base, id: 'AF-10' }, { ...base, id: 'AF-2', problem: 'other' }]);
  assert.deepEqual(open.map((e) => e.id), ['AF-2', 'AF-10']);
});
test('18 HTML strips bidi override and still escapes markup', () => {
  const html = appFeedbackOpenHtml([{ ...base, screen: 'Customers‮<script>' }]);
  assert.equal(html.includes('‮'), false);
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('&lt;script&gt;'), true);
});
test('19 close accepts synonym status and Urdu-digit date; bogus status refused', () => {
  assert.equal(closeAppFeedback([base], 'AF-1', 'done', { note: 'ok', date: '۲۰۲۶-۱۱-۰۵' })[0].status, 'fixed');
  assert.equal(closeAppFeedback([base], 'AF-1', 'bogus', { note: 'ok', date: '2026-11-05' })[0].status, 'noted');
});
test('20 summary counts duplicate id/content once, not twice', () => {
  const summary = appFeedbackSummaryText([base, { ...base, id: 'af-1', problem: 'x' }, { ...base, id: 'AF-9' }]);
  assert.equal(summary, '1 app feedback note recorded: 1 still open, 0 fixed, 0 declined.');
});
