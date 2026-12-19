// Add Customer milestone JS batch — pattern-fake fixtures only.
// 20 verified fixes across anniversary-milestone.js,
// service-tenure.js, and loyalty-recognition.js: Urdu-digit dates,
// duplicate customer/milestone identity, archived customers,
// escape/CSV guards. No real customer data anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validAnniversaryMilestoneDate, normalizeAnniversaryMilestoneList,
  recordAnniversaryMilestone, findAnniversaryMilestone,
  addAnniversaryMilestoneNote, anniversaryMilestoneText,
  anniversaryMilestoneCsv,
} from '../anniversary-milestone.js';
import {
  validServiceTenureDay, serviceTenureFor, serviceTenureWords,
  serviceTenureDetail,
} from '../service-tenure.js';
import {
  validLoyaltyDate, addLoyaltyYears, normalizeMilestoneYears,
  standingLabel, tenureFor, buildRecognitionList,
  canonicalRecognitionMohalla, thankYouDraft, normalizeThankYouSend,
  normalizeThankYouSendList, normalizeRestartList, restartDateFor,
  recognitionSummaryText, recognitionHtml, recognitionCsv,
} from '../loyalty-recognition.js';

const LABELS = {
  heading: 'Service tenure', yearOne: '1 year', years: '{n} years',
  monthOne: '1 month', months: '{n} months',
  notRecorded: 'Connection date not recorded', notStarted: 'Not started',
  endUnknown: 'End date not recorded', checkDates: 'Check connection dates',
  connectedSince: 'Connected since {date}', ended: 'Service ended {date}',
  recordedDate: 'Recorded connection date {date}',
  durationUnknown: 'Connected since {date} · duration unavailable',
  endBeforeConnection: 'Saved end date {date} is before connection',
};

// Fix 1: Urdu-digit milestone dates read as the same day, the
// stored date is ASCII, year 0000 is refused, and an Urdu
// acknowledgement word counts.
test('fix 1: Urdu-digit milestone date and acknowledgement, year 0000 refused', () => {
  assert.equal(validAnniversaryMilestoneDate('۲۰۲۶-۱۱-۰۱'), true);
  assert.equal(validAnniversaryMilestoneDate('0000-01-01'), false);
  const list = recordAnniversaryMilestone([], {
    id: 'AM-1', customer: 'Fake Ali', yearsReached: 2,
    dateReached: '۲۰۲۶-۱۱-۰۱', acknowledged: 'ہاں',
  });
  assert.equal(list[0].dateReached, '2026-11-01');
  assert.equal(list[0].acknowledged, true);
  assert.equal(recordAnniversaryMilestone([], {
    id: 'AM-2', customer: 'Fake Ali', yearsReached: 2,
    dateReached: '2026-11-01', acknowledged: 'نہیں',
  })[0].acknowledged, false);
});

// Fix 2: a numeric id/customer is kept as its digits instead of
// dropping the whole milestone; boolean/array shapes are refused.
test('fix 2: numeric milestone id kept, boolean id refused', () => {
  const list = recordAnniversaryMilestone([], {
    id: 7, customer: 42, yearsReached: 2,
    dateReached: '2026-11-01', acknowledged: true,
  });
  assert.equal(list[0].id, '7');
  assert.equal(list[0].customer, '42');
  assert.equal(findAnniversaryMilestone(list, 7).customer, '42');
  assert.deepEqual(recordAnniversaryMilestone([], {
    id: true, customer: 'Fake Ali', yearsReached: 2,
    dateReached: '2026-11-01', acknowledged: true,
  }), []);
});

// Fix 3: the same customer in the same year is one milestone even
// when spacing, zero-width marks, or id case try to split it.
test('fix 3: duplicate milestone identity folds spacing and case', () => {
  const list = normalizeAnniversaryMilestoneList([
    { id: 'AM-1', customer: 'Fake  Ali', yearsReached: 2, dateReached: '2026-11-01', acknowledged: true },
    { id: 'am-1', customer: 'Fake Bilal', yearsReached: 2, dateReached: '2026-11-01', acknowledged: true },
    { id: 'AM-3', customer: 'fake ali', yearsReached: 2, dateReached: '2026-11-02', acknowledged: true },
    { id: 'AM-4', customer: 'Fake​ Ali', yearsReached: 2, dateReached: '2026-11-03', acknowledged: true },
  ]);
  assert.equal(list.length, 1);
});

// Fix 4: the same follow-up note is recorded once, stored
// follow-ups dedupe, and they read in date order.
test('fix 4: duplicate follow-up recorded once, date order kept', () => {
  let list = recordAnniversaryMilestone([], {
    id: 'AM-1', customer: 'Fake Ali', yearsReached: 2,
    dateReached: '2026-11-01', acknowledged: true,
    followups: [
      { date: '2026-11-09', note: 'Second' },
      { date: '2026-11-08', note: 'First' },
      { date: '2026-11-08', note: 'first' },
    ],
  });
  assert.deepEqual(list[0].followups.map((f) => f.note), ['First', 'Second']);
  list = addAnniversaryMilestoneNote(list, 'AM-1', '2026-11-08', 'First');
  assert.equal(list[0].followups.length, 2);
});

// Fix 5: a milestone CSV cell a spreadsheet would run as a formula
// is defused.
test('fix 5: milestone CSV formula cells defused', () => {
  const csv = anniversaryMilestoneCsv([{
    id: '=1+1', customer: '=cmd', yearsReached: 2,
    dateReached: '2026-11-01', acknowledged: true, note: '+evil',
  }]);
  assert.match(csv, /"'=1\+1"/);
  assert.match(csv, /"'=cmd"/);
  assert.match(csv, /"'\+evil"/);
});

// Fix 6: line breaks and bidi controls in a name or note cannot
// forge a second line in the milestone text.
test('fix 6: milestone text cannot be forged with line breaks or bidi', () => {
  const text = anniversaryMilestoneText({
    id: 'AM-1', customer: 'Fake\nForged: yes‮', yearsReached: 2,
    dateReached: '2026-11-01', acknowledged: true, note: 'a\nb',
  });
  assert.equal(text.includes('\n'), false);
  assert.equal(text.includes('‮'), false);
  assert.match(text, /Fake Forged: yes — 2 years/);
});

// Fix 7: Urdu-digit connection/today/end dates read as the same
// tenure instead of "not recorded".
test('fix 7: Urdu-digit tenure dates read as the same day', () => {
  assert.equal(validServiceTenureDay('۲۰۲۳-۱۱-۰۶'), '2023-11-06');
  const tenure = serviceTenureFor(
    { connectionDate: '۲۰۲۳-۱۱-۰۶' }, '۲۰۲۶-۱۱-۰۶');
  assert.equal(tenure.status, 'current');
  assert.equal(tenure.totalMonths, 37);
});

// Fix 8: a datetime contributes its date only with a real clock
// time; trailing garbage and year 0000 are not dates.
test('fix 8: tenure datetime suffix must be a real time', () => {
  assert.equal(validServiceTenureDay('2026-11-06T10:00:00'), '2026-11-06');
  assert.equal(validServiceTenureDay('2026-11-06XYZ'), null);
  assert.equal(validServiceTenureDay('2026-11-06T99:99:99'), null);
  assert.equal(validServiceTenureDay('0000-01-01'), null);
});

// Fix 9: an archived or cancelled customer never reads as current
// tenure, whatever spelling the record carries.
test('fix 9: archived/cancelled tenure spellings count as ended', () => {
  const byString = serviceTenureFor(
    { connectionDate: '2023-01-10', archived: 'true', archivedAt: '2025-06-15' },
    '2026-11-06');
  assert.equal(byString.status, 'ended');
  assert.equal(byString.totalMonths, 30);
  const byStatus = serviceTenureFor(
    { connectionDate: '2023-01-10', status: 'archived', archivedAt: '2025-06-15' },
    '2026-11-06');
  assert.equal(byStatus.status, 'ended');
  const noDate = serviceTenureFor(
    { connectionDate: '2023-01-10', status: 'cancelled' }, '2026-11-06');
  assert.equal(noDate.status, 'end-date-unknown');
});

// Fix 10: garbage year/month counts never print as tenure words,
// and whole months carry into years.
test('fix 10: tenure words guard garbage counts and carry months', () => {
  assert.equal(serviceTenureWords(
    { status: 'current', years: 2.5, months: -3 }, LABELS), '1 month');
  assert.equal(serviceTenureWords(
    { status: 'current', years: true, months: '2' }, LABELS), '1 month');
  assert.equal(serviceTenureWords(
    { status: 'current', years: 1, months: 14 }, LABELS), '2 years 2 months');
});

// Fix 11: every placeholder in a tenure label is filled, and a
// non-text label reads as blank instead of "[object Object]".
test('fix 11: tenure label placeholders all filled, non-text blank', () => {
  assert.equal(serviceTenureDetail(
    { status: 'current', startDate: '2023-01-10' },
    { connectedSince: 'Since {date} ({date})' }),
  'Since 2023-01-10 (2023-01-10)');
  assert.equal(serviceTenureWords(
    { status: 'current', years: 2, months: 0 },
    { ...LABELS, years: { bad: true } }), '');
});

// Fix 12: Urdu-digit loyalty dates read as the same day everywhere
// (connection, restart, send), and year 0000 is refused.
test('fix 12: Urdu-digit loyalty dates read as the same day', () => {
  assert.equal(validLoyaltyDate('۲۰۲۳-۱۱-۰۴'), '2023-11-04');
  assert.equal(validLoyaltyDate('0000-01-01'), null);
  const rows = buildRecognitionList(
    [{ id: 'C1', name: 'Fake Ayesha', mohalla: 'Bani', connectionDate: '۲۰۲۳-۱۱-۰۴' }],
    { asOf: '2026-11-04' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].fullYears, 3);
});

// Fix 13: the milestone and bill counts read plain decimals only —
// Urdu digits count, hex/exponent/boolean/array shapes do not.
test('fix 13: milestone and counts are plain-decimal only', () => {
  assert.equal(normalizeMilestoneYears('۳'), 3);
  assert.equal(normalizeMilestoneYears('0x3'), 1);
  assert.equal(normalizeMilestoneYears('1e1'), 1);
  assert.equal(normalizeMilestoneYears(true), 1);
  assert.equal(normalizeMilestoneYears([3]), 1);
  assert.equal(standingLabel({ outstandingCount: '۲' }), '2 bills still outstanding');
  assert.equal(standingLabel({ outstandingCount: '0x2' }), 'No bills recorded');
  assert.equal(standingLabel({ outstandingCount: true }), 'No bills recorded');
});

// Fix 14: the same customer listed twice (id case/spacing) is one
// recognition row, and the standing row matches by folded id.
test('fix 14: duplicate customer is one recognition row', () => {
  const rows = buildRecognitionList([
    { id: 'C1', name: 'Fake Ayesha', mohalla: 'Bani', connectionDate: '2023-11-04' },
    { id: 'c1', name: 'Fake Ayesha Again', mohalla: 'Bani', connectionDate: '2023-11-04' },
    { id: ' C1 ', name: 'Fake Ayesha Thrice', mohalla: 'Bani', connectionDate: '2023-11-04' },
  ], {
    asOf: '2026-11-04',
    standings: [{ customerId: 'c1', billsCount: 5, paidInFullCount: 5, outstandingCount: 0 }],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].standing, 'All bills paid in full');
});

// Fix 15: an archived, cancelled, or expired customer never enters
// the recognition list as current.
test('fix 15: archived/cancelled customer never recognised as current', () => {
  const base = { id: 'C1', name: 'Fake Ayesha', connectionDate: '2023-11-04' };
  assert.equal(buildRecognitionList([{ ...base, archived: true }], { asOf: '2026-11-04' }).length, 0);
  assert.equal(buildRecognitionList([{ ...base, archived: 'yes' }], { asOf: '2026-11-04' }).length, 0);
  assert.equal(buildRecognitionList(
    [{ ...base, status: 'cancelled', cancellationDate: '2025-01-01' }],
    { asOf: '2026-11-04' }).length, 0);
  assert.equal(tenureFor({ ...base, archived: true }, '2026-11-04').status, 'ended');
});

// Fix 16: a boolean/array/object id or name is refused instead of
// becoming a customer called "true" or "[object Object]"; a
// numeric id is kept.
test('fix 16: non-text customer identity refused, numeric id kept', () => {
  assert.equal(tenureFor({ id: true, name: 'Fake', connectionDate: '2023-11-04' }, '2026-11-04'), null);
  assert.equal(tenureFor({ id: 7, name: 'Fake', connectionDate: '2023-11-04' }, '2026-11-04').customerId, '7');
  assert.equal(tenureFor(
    { id: 'C1', name: { bad: true }, connectionDate: '2023-11-04' },
    '2026-11-04').customerName, '');
});

// Fix 17: a 29 February start has its anniversary today on
// 28 February in a non-leap year, matching the full-years clamp.
test('fix 17: leap-day anniversary today on 28 February', () => {
  const rows = buildRecognitionList(
    [{ id: 'C1', name: 'Fake Leap', connectionDate: '2024-02-29' }],
    { asOf: '2025-02-28' });
  assert.equal(rows[0].fullYears, 1);
  assert.equal(rows[0].isAnniversaryToday, true);
});

// Fix 18: recognition HTML never prints raw markup from a crafted
// years/months value.
test('fix 18: recognition HTML guards crafted year/month values', () => {
  const html = recognitionHtml([{
    customerId: 'C1', customerName: 'Fake Ayesha', mohalla: 'Bani',
    start: '2023-11-04', fullYears: '<script>x</script>',
    fullMonths: '<b>2</b>', standing: 'ok', nextAnniversary: '2027-11-04',
  }]);
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('<b>2</b>'), false);
  assert.match(html, /0 years \(0 months\)/);
});

// Fix 19: recognition CSV formula cells are defused and a carriage
// return cannot split a row.
test('fix 19: recognition CSV formula and CR guards', () => {
  const csv = recognitionCsv([{
    customerId: 'C1', customerName: '=cmd', mohalla: '+x\ry',
    start: '2023-11-04', fullYears: 3, fullMonths: 36,
    standing: '@evil', nextAnniversary: '2027-11-04',
  }]);
  assert.match(csv, /'=cmd/);
  assert.match(csv, /'@evil/);
  assert.equal(csv.includes('\r'), false);
});

// Fix 20: send/restart identity folds case, a repeated send is
// logged once, the draft folds variant case and cannot be forged,
// garbage rows never crash the summary, a zero-width mohalla still
// folds to its alias, and garbage date arithmetic is honest null.
test('fix 20: send/restart/draft/summary identity and garbage guards', () => {
  assert.deepEqual(
    normalizeThankYouSend({ id: 'S1', customer: 'C1', date: '2026-11-04', channel: 'WhatsApp', variant: 'URDU' }),
    { id: 'S1', customer: 'C1', customerName: '', date: '2026-11-04', channel: 'whatsapp', variant: 'urdu' });
  assert.equal(normalizeThankYouSendList([
    { id: 'S1', customer: 'C1', date: '2026-11-04', channel: 'whatsapp' },
    { id: 'S2', customer: 'c1', date: '2026-11-04', channel: 'whatsapp' },
  ]).length, 1);
  const restarts = normalizeRestartList([
    { customer: 'C1', restartDate: '2024-11-04' },
    { customer: 'c1', restartDate: '2025-01-15' },
  ]);
  assert.equal(restarts.length, 1);
  assert.equal(restartDateFor(restarts, 'C1'), '2025-01-15');
  const draft = thankYouDraft({ customerName: 'Fake\nForged', fullYears: '۳' }, 'URDU');
  assert.match(draft, /آپ 3 سال سے/);
  assert.equal(draft.includes('\n'), false);
  assert.equal(thankYouDraft({ customerName: 'Fake', fullYears: '0x3' }), '');
  assert.match(recognitionSummaryText([{ isAnniversaryToday: true }, null, 'x'], '0x2'),
    /1 loyal customer at 1 full year/);
  assert.equal(canonicalRecognitionMohalla('Mo​halla Bani'), 'BANII');
  assert.equal(addLoyaltyYears('garbage', 1), null);
});
