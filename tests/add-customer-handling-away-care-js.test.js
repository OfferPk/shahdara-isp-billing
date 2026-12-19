import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHandlingNote, recordHandlingNote, handlingNoteForCustomer,
  handlingNoteSectionHtml, handlingNoteAlertHtml,
} from '../handling-note.js';
import {
  normalizeTemporarilyAwayFlag, recordTemporarilyAwayFlag, hasTemporarilyAwayFlag,
  isTemporarilyAwayFlagActive, temporarilyAwayFlagText, temporarilyAwayFlagSectionHtml,
} from '../temporarily-away-flag.js';
import {
  recordCarePlan, normalizeCarePlanList, findCarePlan, removeCarePlan,
  addCarePlanNote, reviewCarePlan, overdueCarePlans, carePlanCsv,
} from '../care-plan.js';

// Pattern-fake fixtures only — never a real customer.
const hn = { id: 'CHN-1', customerId: 'CUST-1', text: 'Collect only from the father', updatedBy: 'Saad', updatedDate: '2026-11-05' };
const af = { id: 'TAW-1', customerId: 'CUST-1', awayFrom: '2026-11-20', returnDate: '2026-12-01', note: 'Harvest in the village' };
const cp = { id: 'CP-1', customer: 'Haji Kareem', actions: ['Call before every visit'], reviewDate: '2026-11-20', note: 'Elderly, lives alone.' };

test('1 handling: placeholder id/customer/text refused, placeholder by/date empty, numeric id/customer accepted', () => {
  assert.equal(normalizeHandlingNote({ ...hn, id: 'N/A' }), null);
  assert.equal(normalizeHandlingNote({ ...hn, customerId: 'not set' }), null);
  assert.equal(normalizeHandlingNote({ ...hn, text: 'N/A' }), null);
  assert.equal(normalizeHandlingNote({ ...hn, updatedBy: 'unknown', updatedDate: 'N/A' }).updatedBy, '');
  assert.equal(normalizeHandlingNote({ ...hn, updatedBy: 'unknown', updatedDate: 'N/A' }).updatedDate, '');
  assert.equal(normalizeHandlingNote({ ...hn, id: 7, customerId: 42 }).customerId, '42');
  assert.equal(handlingNoteForCustomer([{ ...hn, id: 7, customerId: 42 }], 42).id, '7');
});

test('2 handling: bidi/ZW forge stripped and whitespace collapsed', () => {
  assert.equal(normalizeHandlingNote({ ...hn, text: 'Collect\u202E  only\u200b from\nfather' }).text, 'Collect only from father');
});

test('3 handling: Urdu-digit date folded to ASCII, year-0000 refused', () => {
  assert.equal(normalizeHandlingNote({ ...hn, updatedDate: '۲۰۲۶-۱۱-۰۵' }).updatedDate, '2026-11-05');
  assert.equal(normalizeHandlingNote({ ...hn, updatedDate: '0000-01-01' }), null);
});

test('4 handling: record with a duplicate id for another customer is refused', () => {
  const out = recordHandlingNote([hn], { ...hn, customerId: 'CUST-2', text: 'Other' });
  assert.equal(out.length, 1);
  assert.equal(out[0].customerId, 'CUST-1');
});

test('5 handling: labels null does not crash, placeholder heading/alert fall back', () => {
  assert.ok(handlingNoteSectionHtml({ id: 'CUST-1' }, [hn], null).includes('Handling note'));
  assert.ok(!handlingNoteSectionHtml({ id: 'CUST-1' }, [hn], { heading: 'N/A' }).includes('>N/A<'));
  assert.equal(handlingNoteAlertHtml('N/A'), '');
  assert.equal(handlingNoteAlertHtml('\u202E\u200b'), '');
  assert.ok(handlingNoteAlertHtml('Real note', 'unknown').includes('Handling note'));
});

test('6 handling: text cap never splits a surrogate pair', () => {
  const note = normalizeHandlingNote({ ...hn, text: `${'x'.repeat(299)}😀😀` });
  assert.ok(!/[\uD800-\uDBFF]$/.test(note.text));
  assert.ok([...note.text].length <= 300);
});

test('7 away: placeholder id/customer refused, placeholder note/return empty, numeric accepted', () => {
  assert.equal(normalizeTemporarilyAwayFlag({ ...af, id: 'unknown' }), null);
  assert.equal(normalizeTemporarilyAwayFlag({ ...af, customerId: 'N/A' }), null);
  assert.equal(normalizeTemporarilyAwayFlag({ ...af, note: 'N/A', returnDate: 'not set' }).note, '');
  assert.equal(normalizeTemporarilyAwayFlag({ ...af, note: 'N/A', returnDate: 'not set' }).returnDate, '');
  assert.equal(normalizeTemporarilyAwayFlag({ ...af, id: 3, customerId: 42 }).customerId, '42');
  assert.equal(hasTemporarilyAwayFlag([{ ...af, id: 3, customerId: 42 }], 42), true);
});

test('8 away: bidi/ZW forge stripped from the note', () => {
  assert.equal(normalizeTemporarilyAwayFlag({ ...af, note: 'Harvest\u202E  in\u200b village' }).note, 'Harvest in village');
});

test('9 away: Urdu-digit dates folded, active check folds today, year-0000 refused', () => {
  assert.equal(normalizeTemporarilyAwayFlag({ ...af, awayFrom: '۲۰۲۶-۱۱-۲۰', returnDate: '۲۰۲۶-۱۲-۰۱' }).awayFrom, '2026-11-20');
  assert.equal(isTemporarilyAwayFlagActive(af, '۲۰۲۶-۱۱-۲۵'), true);
  assert.equal(normalizeTemporarilyAwayFlag({ ...af, awayFrom: '0000-01-01', returnDate: '' }), null);
});

test('10 away: record with a duplicate id for another customer is refused', () => {
  const out = recordTemporarilyAwayFlag([af], { ...af, customerId: 'CUST-2' });
  assert.equal(out.length, 1);
  assert.equal(out[0].customerId, 'CUST-1');
});

test('11 away: labels null does not crash and every {date} is replaced', () => {
  assert.ok(temporarilyAwayFlagText(af, null).includes('Away until'));
  assert.ok(temporarilyAwayFlagSectionHtml({ id: 'CUST-1' }, [af], null).includes('Temporarily away'));
  assert.ok(temporarilyAwayFlagText(af, { awayUntil: '{date} / {date}' }).startsWith('2026-12-01 / 2026-12-01'));
});

test('12 away: note cap never splits a surrogate pair', () => {
  const flag = normalizeTemporarilyAwayFlag({ ...af, note: `${'x'.repeat(199)}😀😀` });
  assert.ok(!/[\uD800-\uDBFF]$/.test(flag.note));
});

test('13 care: placeholder id/customer/note refused, placeholder actions dropped, numeric id accepted', () => {
  assert.equal(recordCarePlan([], { ...cp, id: 'N/A' }).length, 0);
  assert.equal(recordCarePlan([], { ...cp, customer: 'unknown' }).length, 0);
  assert.equal(recordCarePlan([], { ...cp, note: 'N/A' }).length, 0);
  assert.deepEqual(recordCarePlan([], { ...cp, actions: ['N/A', 'Call first'] })[0].actions, ['Call first']);
  assert.equal(recordCarePlan([], { ...cp, lastReviewedDate: 'N/A' })[0].lastReviewedDate, '');
  assert.equal(recordCarePlan([], { ...cp, id: 9 })[0].id, '9');
  assert.equal(findCarePlan([{ ...cp, id: 9 }], 9).customer, 'Haji Kareem');
});

test('14 care: bidi/ZW forge stripped from customer, actions and note', () => {
  const plan = recordCarePlan([], { ...cp, customer: 'Haji\u202E  Kareem', actions: ['Call\u200b first'], note: 'Elderly\u202E alone' })[0];
  assert.equal(plan.customer, 'Haji Kareem');
  assert.equal(plan.actions[0], 'Call first');
});

test('15 care: Urdu-digit review/overdue dates folded, year-0000 refused', () => {
  assert.equal(recordCarePlan([], { ...cp, reviewDate: '۲۰۲۶-۱۱-۲۰' })[0].reviewDate, '2026-11-20');
  assert.equal(overdueCarePlans([cp], '۲۰۲۶-۱۱-۲۱').length, 1);
  assert.equal(recordCarePlan([], { ...cp, reviewDate: '0000-01-01' }).length, 0);
});

test('16 care: duplicate actions and follow-ups deduped, exact duplicate note is a no-op', () => {
  const list = recordCarePlan([], {
    ...cp,
    actions: ['Call first', 'call  first', 'Call first'],
    followups: [{ date: '2026-11-12', note: 'Called.' }, { date: '2026-11-12', note: 'Called.' }],
  });
  assert.deepEqual(list[0].actions, ['Call first']);
  assert.equal(list[0].followups.length, 1);
  assert.equal(addCarePlanNote(list, 'CP-1', '2026-11-12', 'Called.')[0].followups.length, 1);
});

test('17 care: id case-variant deduped, find/remove/note case-insensitive, customer spacing variant is one plan', () => {
  assert.equal(normalizeCarePlanList([cp, { ...cp, id: 'cp-1', customer: 'Other Person' }]).length, 1);
  assert.equal(normalizeCarePlanList([cp, { ...cp, id: 'CP-2', customer: 'Haji  Kareem' }]).length, 1);
  assert.notEqual(findCarePlan([cp], 'cp-1'), null);
  assert.equal(removeCarePlan([cp], 'cp-1').length, 0);
  assert.equal(addCarePlanNote([cp], 'cp-1', '2026-11-12', 'Called.')[0].followups.length, 1);
});

test('18 care: CSV formula guard', () => {
  const csv = carePlanCsv([{ ...cp, customer: '=2+5', note: '+cmd' }]);
  assert.ok(csv.includes('"\'=2+5"'));
  assert.ok(csv.includes('"\'+cmd"'));
});

test('19 care: reviewed on/after the review date is not overdue and a review cannot move backwards', () => {
  const reviewed = { ...cp, lastReviewedDate: '2026-11-25' };
  assert.equal(overdueCarePlans([reviewed], '2026-11-26').length, 0);
  assert.equal(reviewCarePlan([reviewed], 'CP-1', '2026-11-21', 'Backdated.')[0].lastReviewedDate, '2026-11-25');
});
