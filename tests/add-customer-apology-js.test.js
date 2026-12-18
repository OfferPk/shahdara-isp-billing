import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeApologyDraft,
  normalizeApologyDraftList,
  findApologyDraft,
  upsertApologyDraft,
  removeApologyDraft,
  markApologyDraftSent,
  apologyDraftsForTopic,
  apologyDraftTopics,
  apologyDraftSummaryText,
  draftPromisesNothing,
  apologyDraftText,
  apologyDraftHtml,
  apologyDraftCsv,
  isStrictDate,
} from '../apology-draft.js';
import {
  normalizeAnnouncementDraft,
  normalizeAnnouncementDraftList,
  findAnnouncementDraft,
  buildAnnouncementCopy,
  copyAnnouncementDraft,
  removeAnnouncementDraft,
  markAnnouncementSent,
  announcementDraftsForMohalla,
  announcementDraftSentList,
  announcementDraftSummaryText,
  announcementDraftText,
  announcementDraftHtml,
  announcementDraftCsv,
} from '../announcement-draft.js';

// Pattern-fake data only.
const apo = (over = {}) => ({
  id: 'APO-1',
  topic: 'Slow speed',
  whatHappened: 'Slow.',
  whatNext: 'We check.',
  customerAction: 'Restart.',
  sent: false,
  sentDate: '',
  ...over,
});
const ann = (over = {}) => ({
  id: 'AD-1',
  packageName: '50 Mbps',
  monthlyRate: 2500,
  description: 'Fast.',
  mohalla: 'Mohalla A',
  sent: false,
  sentDate: '',
  ...over,
});

test('fix1 apology Urdu-digit sent date folds to ASCII, year 0000 refused', () => {
  assert.equal(normalizeApologyDraft(apo({ sent: true, sentDate: '۲۰۲۶-۱۱-۰۱' })).sentDate, '2026-11-01');
  assert.equal(markApologyDraftSent([apo()], 'APO-1', '۲۰۲۶-۱۱-۰۱')[0].sentDate, '2026-11-01');
  assert.equal(isStrictDate('0000-01-01'), false);
  assert.equal(normalizeApologyDraft(apo({ sent: true, sentDate: '0000-01-01' })).sentDate, '');
});

test('fix2 apology numeric id kept, boolean id refused, find/remove/mark by case or number', () => {
  assert.equal(normalizeApologyDraft(apo({ id: 7 })).id, '7');
  assert.equal(normalizeApologyDraft(apo({ id: true })), null);
  assert.equal(normalizeApologyDraft(apo({ id: ['APO-1'] })), null);
  assert.equal(findApologyDraft([apo()], 'apo-1').id, 'APO-1');
  assert.equal(findApologyDraft([apo({ id: '7' })], 7).id, '7');
  assert.deepEqual(removeApologyDraft([apo()], 'apo-1'), []);
  assert.equal(markApologyDraftSent([apo()], 'apo-1', '2026-11-01')[0].sent, true);
});

test('fix3 apology duplicate draft rows never double-count', () => {
  const list = normalizeApologyDraftList([apo(), apo(), apo({ id: 'apo-1' }), apo({ id: ' APO-1 ' })]);
  assert.equal(list.length, 1);
  assert.equal(apologyDraftSummaryText([apo(), apo()]), '1 apology drafts, 0 marked sent, 1 not sent');
  assert.equal(upsertApologyDraft([apo()], apo({ id: 'apo-1', topic: 'Other' })).length, 1);
});

test('fix4 apology promise plurals and waives refused, past-tense fence kept', () => {
  for (const word of ['credits', 'refunds', 'discounts', 'waivers', 'compensations', 'waives']) {
    assert.equal(normalizeApologyDraft(apo({ whatNext: `We will give ${word}.` })), null, word);
  }
  assert.notEqual(normalizeApologyDraft(apo({ whatNext: 'We refunded nothing, we only explain.' })), null);
});

test('fix5 apology promise split by zero-width, hyphen, or dots still refused', () => {
  assert.equal(normalizeApologyDraft(apo({ whatNext: 'We will ref\u200bund you.' })), null);
  assert.equal(draftPromisesNothing('re-fund', 'b', 'c'), false);
  assert.equal(draftPromisesNothing('r.e.f.u.n.d', 'b', 'c'), false);
  assert.equal(draftPromisesNothing('credit-card', 'b', 'c'), false);
});

test('fix6 apology Urdu promise words refused, an Urdu apology itself allowed', () => {
  assert.equal(normalizeApologyDraft(apo({ whatNext: 'آپ کو رقم واپس ملے گی اور رعایت بھی۔' })), null);
  assert.equal(normalizeApologyDraft(apo({ whatNext: 'فیس معاف ہوگی۔' })), null);
  assert.notEqual(normalizeApologyDraft(apo({ whatHappened: 'ہم معافی چاہتے ہیں۔' })), null);
});

test('fix7 apology newline/bidi forge collapsed and topics canonical', () => {
  const textOut = apologyDraftText(apo({ whatHappened: 'a\nForged: yes\u202e' }));
  assert.ok(!textOut.includes('\n'));
  assert.ok(!textOut.includes('\u202e'));
  assert.deepEqual(
    apologyDraftTopics([apo(), apo({ id: 'APO-2', topic: 'Slow  speed' }), apo({ id: 'APO-3', topic: 'Slow\u200b speed' })]),
    ['Slow speed'],
  );
  assert.equal(apologyDraftsForTopic([apo({ topic: 'Slow  speed' })], 'slow speed').length, 1);
});

test('fix8 apology CSV formula defused and HTML single quote escaped', () => {
  const csv = apologyDraftCsv([apo({ id: '=1+1', topic: '+cmd\rnext', whatHappened: '@evil' })]);
  assert.ok(csv.includes(`"'=1+1"`));
  assert.ok(csv.includes(`"'+cmd next"`));
  assert.ok(csv.includes(`"'@evil"`));
  assert.ok(apologyDraftHtml(apo({ topic: "a'b" })).includes('a&#39;b'));
});

test('fix9 apology sent word variants accepted, bare 1 refused, sent without date labelled', () => {
  for (const sent of ['true', 'yes', 'ہاں']) {
    assert.equal(normalizeApologyDraft(apo({ sent, sentDate: '2026-11-01' })).sent, true, sent);
  }
  assert.equal(normalizeApologyDraft(apo({ sent: 1, sentDate: '2026-11-01' })).sent, false);
  assert.ok(apologyDraftText(apo({ sent: true, sentDate: 'bad' })).includes('Sent (date not recorded).'));
  assert.ok(apologyDraftHtml(apo({ sent: true, sentDate: 'bad' })).includes('Sent (date not recorded)'));
});

test('fix10 apology archived, cancelled, or opted-out draft never resurrects', () => {
  assert.equal(normalizeApologyDraft(apo({ archived: true })), null);
  assert.equal(normalizeApologyDraft(apo({ optedOut: true })), null);
  assert.equal(normalizeApologyDraft(apo({ status: 'archived' })), null);
  assert.equal(normalizeApologyDraft(apo({ status: 'Cancelled' })), null);
  assert.notEqual(normalizeApologyDraft(apo({ archived: 'false' })), null);
});

test('fix11 announcement rate plain decimal: Urdu/grouped in, hex/exp/absurd out', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ monthlyRate: '۲۵۰۰' })).monthlyRate, 2500);
  assert.equal(normalizeAnnouncementDraft(ann({ monthlyRate: '2,500' })).monthlyRate, 2500);
  assert.equal(normalizeAnnouncementDraft(ann({ monthlyRate: '2500.50' })).monthlyRate, 2500.5);
  for (const rate of ['0x9c4', '2.5e3', true, [2500], 1e21, '+2500', '2500.', '25,00']) {
    assert.equal(normalizeAnnouncementDraft(ann({ monthlyRate: rate })), null, String(rate));
  }
});

test('fix12 announcement Urdu-digit sent date folds, spaces ok, year 0000 refused', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ sent: true, sentDate: '۲۰۲۶-۱۱-۰۱' })).sentDate, '2026-11-01');
  assert.equal(normalizeAnnouncementDraft(ann({ sent: true, sentDate: ' 2026-11-01 ' })).sentDate, '2026-11-01');
  assert.equal(normalizeAnnouncementDraft(ann({ sent: true, sentDate: '0000-01-01' })).sentDate, '');
  assert.equal(markAnnouncementSent([ann()], 'AD-1', '۲۰۲۶-۱۱-۰۱')[0].sentDate, '2026-11-01');
});

test('fix13 announcement unsent copy carries no sent date, bad date keeps the draft', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ sent: false, sentDate: '2026-11-01' })).sentDate, '');
  const kept = normalizeAnnouncementDraft(ann({ sent: true, sentDate: '2026-02-30' }));
  assert.ok(kept);
  assert.equal(kept.sent, true);
  assert.equal(kept.sentDate, '');
});

test('fix14 announcement numeric id kept, boolean refused, find/remove/copy by case or number', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ id: 7 })).id, '7');
  assert.equal(normalizeAnnouncementDraft(ann({ id: true })), null);
  assert.equal(findAnnouncementDraft([ann()], 'ad-1').id, 'AD-1');
  assert.equal(findAnnouncementDraft([ann({ id: '7' })], 7).id, '7');
  assert.deepEqual(removeAnnouncementDraft([ann()], 'ad-1'), []);
  assert.equal(buildAnnouncementCopy(ann(), 'Mohalla B', 9).id, '9');
});

test('fix15 announcement duplicate id/pair spacing and zero-width variants deduped', () => {
  assert.equal(normalizeAnnouncementDraftList([ann(), ann({ id: 'ad-1', mohalla: 'Mohalla B' })]).length, 1);
  assert.equal(
    normalizeAnnouncementDraftList([ann(), ann({ id: 'AD-2', packageName: '50  Mbps', mohalla: 'Mohalla\u200b A' })]).length,
    1,
  );
  assert.equal(copyAnnouncementDraft([ann()], 'AD-1', 'Mohalla  A', 'AD-2').length, 1);
  assert.equal(announcementDraftsForMohalla([ann({ mohalla: 'Mohalla  A' })], 'mohalla\u200b a').length, 1);
  assert.equal(
    announcementDraftSummaryText([ann(), ann({ id: 'AD-2', packageName: '100 Mbps', mohalla: 'Mohalla  A' })]),
    '2 announcement drafts · 1 mohallas · 0 sent',
  );
});

test('fix16 announcement CSV formula defused and carriage return quoted', () => {
  const csv = announcementDraftCsv([ann({ id: '=1+1', description: '+cmd\rnext', mohalla: '@evil' })]);
  assert.ok(csv.includes(`'=1+1`));
  assert.ok(csv.includes(`'+cmd next`));
  assert.ok(csv.includes(`'@evil`));
  assert.ok(!csv.includes('\r'));
});

test('fix17 announcement text forge collapsed and HTML single quote escaped', () => {
  const textOut = announcementDraftText(ann({ mohalla: 'A\nSent on 2026-01-01\u202e', description: 'x\ny' }));
  assert.ok(!textOut.includes('\n'));
  assert.ok(!textOut.includes('\u202e'));
  assert.ok(announcementDraftHtml(ann({ mohalla: "a'b" })).includes('a&#39;b'));
});

test('fix18 announcement sent word variants accepted, bare 1 refused', () => {
  for (const sent of ['true', 'yes', 'ہاں']) {
    assert.equal(normalizeAnnouncementDraft(ann({ sent, sentDate: '2026-11-01' })).sent, true, sent);
  }
  assert.equal(normalizeAnnouncementDraft(ann({ sent: 1, sentDate: '2026-11-01' })).sent, false);
});

test('fix19 announcement archived, cancelled, or opted-out draft never resurrects', () => {
  assert.equal(normalizeAnnouncementDraft(ann({ archived: true })), null);
  assert.equal(normalizeAnnouncementDraft(ann({ optedOut: true })), null);
  assert.equal(normalizeAnnouncementDraft(ann({ status: 'cancelled' })), null);
  assert.notEqual(normalizeAnnouncementDraft(ann({ archived: 'false' })), null);
});

test('fix20 announcement sent view orders mohalla names case-insensitively', () => {
  const rows = announcementDraftSentList([
    ann({ mohalla: 'Mohalla B', sent: true, sentDate: '2026-11-01' }),
    ann({ id: 'AD-2', mohalla: 'mohalla a', sent: true, sentDate: '2026-11-01' }),
  ]);
  assert.deepEqual(rows.map((row) => row.mohalla), ['mohalla a', 'Mohalla B']);
});
