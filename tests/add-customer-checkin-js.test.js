// Add Customer check-in / onboarding-checklist / collector-onboarding JS batch.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeNewCustomerCheckin, normalizeNewCustomerCheckinList,
  findNewCustomerCheckin, markNewCustomerCheckedIn, windowEndDate,
  isInFirstMonth, checkinsForCustomer, newCustomerCheckinSummaryText,
  newCustomerCheckinCsv,
} from '../new-customer-checkin.js';
import {
  buildOnboardingChecklist, normalizeOnboardingTick, tickOnboardingStep,
  untickOnboardingStep, findOnboardingTicks, upsertOnboardingChecklist,
  buildOnboardingEntry, pendingOnboardingList, onboardingSummaryText,
  onboardingChecklistHtml, onboardingChecklistCsv, onboardingStepLabel,
} from '../onboarding-checklist.js';
import {
  normalizeChecklist, normalizeChecklistList, tickChecklistStep,
  checklistsForCollector, checklistText, checklistCsv, findChecklist,
} from '../collector-onboarding.js';

const INV = '\u200B\u202E';
const rec = (over = {}) => ({
  id: 'N1', customerId: 'Synthetic Ahmed', connectionDate: '2026-12-01',
  mohalla: 'Fake Mohalla', lastContactDate: '', ...over,
});

test('checkin: numeric id/customer/mohalla read as text; invisible/newline cleaned, invisible-only refused', () => {
  assert.deepEqual(normalizeNewCustomerCheckin(rec({ id: 101, customerId: 202, mohalla: 303 })),
    { id: '101', customerId: '202', connectionDate: '2026-12-01', mohalla: '303', lastContactDate: '' });
  assert.equal(normalizeNewCustomerCheckin(rec({ customerId: `Synthetic${INV}\nForged` })).customerId, 'Synthetic Forged');
  assert.equal(normalizeNewCustomerCheckin(rec({ mohalla: INV })), null);
});

test('checkin: Urdu-digit dates normalised everywhere', () => {
  assert.equal(normalizeNewCustomerCheckin(rec({ connectionDate: '۲۰۲۶-۱۲-۰۱' })).connectionDate, '2026-12-01');
  assert.equal(windowEndDate('۲۰۲۶-۱۲-۰۱'), '2027-01-01');
  assert.equal(isInFirstMonth(rec(), '۲۰۲۶-۱۲-۱۰'), true);
  assert.match(newCustomerCheckinSummaryText([rec()], '۲۰۲۶-۱۲-۱۰'), /as of 2026-12-10/);
  assert.equal(markNewCustomerCheckedIn([rec()], 'N1', '۲۰۲۶-۱۲-۰۵')[0].lastContactDate, '2026-12-05');
});

test('checkin: stored duplicates (id/customer variants) counted once', () => {
  const list = [rec(), rec(), rec({ id: 'N2' }), rec({ id: 'n1', customerId: 'Other Fake' })];
  assert.equal(normalizeNewCustomerCheckinList(list).length, 1);
  assert.match(newCustomerCheckinSummaryText(list, '2026-12-10'), /^1 new customer/);
});

test('checkin: deleted/archived/cancelled/opt-out records excluded', () => {
  const list = [
    rec({ deleted: true }), rec({ id: 'N2', customerId: 'B Fake', archived: true }),
    rec({ id: 'N3', customerId: 'C Fake', status: 'cancelled' }),
    rec({ id: 'N4', customerId: 'D Fake', optOut: true }),
  ];
  assert.equal(normalizeNewCustomerCheckinList(list).length, 0);
});

test('checkin: last contact before connection refused; mark never moves backwards', () => {
  assert.equal(normalizeNewCustomerCheckin(rec({ lastContactDate: '2026-11-01' })), null);
  assert.equal(markNewCustomerCheckedIn([rec()], 'N1', '2026-11-01')[0].lastContactDate, '');
  const checked = markNewCustomerCheckedIn([rec({ lastContactDate: '2026-12-10' })], 'N1', '2026-12-05');
  assert.equal(checked[0].lastContactDate, '2026-12-10');
});

test('checkin: CSV formula cells neutralised; lookup matches whitespace/case variants', () => {
  const csv = newCustomerCheckinCsv([rec({ customerId: '=2+5', mohalla: ' @SUM(A1)' })]);
  assert.ok(csv.includes(`"'=2+5"`));
  assert.ok(csv.includes(`"'@SUM(A1)"`));
  assert.equal(checkinsForCustomer([rec({ customerId: 'Synthetic  Ahmed' })], ' synthetic ahmed ').length, 1);
  assert.equal(findNewCustomerCheckin([rec({ id: 'N 1' })], 'n 1').customerId, 'Synthetic Ahmed');
  assert.equal(findNewCustomerCheckin([rec()], 0), null);
});

test('onboarding: numeric id/by, Urdu date, step case/space/hyphen and TRUE/1 completed', () => {
  const c = buildOnboardingChecklist(101, [{ stepId: ' Survey ', completed: 'TRUE', date: '۲۰۲۶-۱۲-۰۱', by: 202 }]);
  assert.equal(c.customerId, '101');
  assert.equal(c.steps[1].completed, true);
  assert.equal(c.steps[1].date, '2026-12-01');
  assert.equal(c.steps[1].by, '202');
  assert.equal(normalizeOnboardingTick({ stepId: 'first-bill', completed: '1' }).stepId, 'first_bill');
  assert.equal(normalizeOnboardingTick({ stepId: 'survey', completed: 'yes' }).completed, false);
  assert.equal(normalizeOnboardingTick({ stepId: 'survey', completed: true, by: `Fake${INV}\nForged` }).by, 'Fake Forged');
});

test('onboarding: duplicate/deleted customers counted once in summary, CSV and pending', () => {
  const rows = [{ customerId: 'A', ticks: [], deleted: true }, { customerId: 'a', ticks: [] }, { customerId: 'A', ticks: [] }];
  assert.equal(onboardingSummaryText(rows), '0 of 1 fully onboarded · 1 pending');
  assert.equal(onboardingChecklistCsv(rows).split('\n').length, 8);
  const entry = buildOnboardingEntry({ id: 'c1', name: 'Fake One' }, []);
  assert.equal(pendingOnboardingList([entry, entry, { ...entry, deleted: true }]).length, 1);
});

test('onboarding: raw/partial/lying checklist re-derived, never crashes', () => {
  const html = onboardingChecklistHtml({ customerId: 'A', steps: undefined, complete: true, done: 7, total: 7, progressPercent: 100 });
  assert.match(html, /0 of 7 steps done/);
  assert.equal(tickOnboardingStep(null, 'survey', {}), null);
  assert.equal(untickOnboardingStep(undefined, 'survey'), undefined);
  const lying = [
    { customerId: 'A', customerName: 'A', checklist: { complete: false, steps: buildOnboardingChecklist('A', []).steps.map((s) => ({ ...s, completed: true })) } },
    { customerId: 'B', customerName: 'B', checklist: { complete: true, steps: buildOnboardingChecklist('B', []).steps } },
  ];
  assert.deepEqual(pendingOnboardingList(lying).map((e) => e.customerId), ['B']);
});

test('onboarding: store find/upsert/remove match case variants; empty id never stored', () => {
  const stored = [{ customerId: 'A', ticks: [{ stepId: 'survey', completed: true }] }];
  assert.equal(findOnboardingTicks(stored, ' a ')[1].completed, true);
  assert.equal(upsertOnboardingChecklist(stored, ' a ', []).length, 1);
  assert.deepEqual(upsertOnboardingChecklist([], '', []), []);
  assert.equal(upsertOnboardingChecklist([], 101, [])[0].customerId, '101');
});

test('onboarding: non-string/invisible labels fall back; CSV formula neutralised', () => {
  assert.equal(onboardingSummaryText([], { noChecklists: 123 }), 'No onboarding checklists yet');
  assert.equal(onboardingStepLabel('survey', { stepSurvey: INV }), 'Survey / feasibility');
  const csv = onboardingChecklistCsv([{ customerId: '=x', customerName: '@y', ticks: [] }]);
  assert.ok(csv.split('\n')[1].startsWith(`'=x,'@y,Enquiry,no,,`));
});

test('onboarding entry: numeric name, invisible mohalla falls back', () => {
  const e = buildOnboardingEntry({ id: 101, name: 202, area: INV, mohalla: 'Fake Mohalla' }, []);
  assert.equal(e.customerId, '101');
  assert.equal(e.customerName, '202');
  assert.equal(e.mohalla, 'Fake Mohalla');
});

test('collector: numeric fields, Urdu date, done variants, cleaned note', () => {
  const c = normalizeChecklist({
    id: 101, collector: 202,
    steps: [{ step: 303, done: 'true', date: '۲۰۲۶-۱۲-۰۱', checkedBy: 404, note: `x${INV}\nForged` }],
  });
  assert.deepEqual(c, {
    id: '101', collector: '202',
    steps: [{ step: '303', done: true, date: '2026-12-01', checkedBy: '404', note: 'x Forged' }],
  });
  assert.equal(normalizeChecklist({ id: 'K1', collector: INV, steps: [{ step: 'S' }] }), null);
});

test('collector: deleted excluded; collector/step whitespace variants deduped', () => {
  const list = [
    { id: 'K1', collector: 'Fake One', deleted: true, steps: [{ step: 'Cash handover' }] },
    { id: 'K2', collector: 'fake  one', steps: [{ step: 'Cash  handover' }, { step: 'cash handover' }] },
    { id: 'K3', collector: 'Fake One', steps: [{ step: 'Other' }] },
  ];
  const out = normalizeChecklistList(list);
  assert.equal(out.length, 1);
  assert.equal(out[0].steps.length, 1);
});

test('collector: CSV formula neutralised; missing date detail has no stray comma', () => {
  const csv = checklistCsv([{ id: 'K1', collector: '=2+5', steps: [{ step: '@x', done: true, checkedBy: 'Fake' }] }]);
  assert.ok(csv.includes(`"'=2+5"`));
  assert.ok(csv.includes(`"'@x"`));
  const text = checklistText({ id: 'K1', collector: 'Fake', steps: [{ step: 'S', done: true, checkedBy: 'Fake' }] });
  assert.ok(text.includes('- S [done] (checked by Fake)'));
  assert.ok(!text.includes('(,'));
});

test('collector: tick matches whitespace step, Urdu date, preserves note/by; search variants', () => {
  const base = [{ id: 'K1', collector: 'Fake  One', steps: [{ step: 'Cash  handover', note: 'keep me', checkedBy: '' }] }];
  const ticked = tickChecklistStep(base, 'k1', 'cash handover', { date: '۲۰۲۶-۱۲-۰۱' });
  assert.equal(ticked[0].steps[0].done, true);
  assert.equal(ticked[0].steps[0].date, '2026-12-01');
  assert.equal(ticked[0].steps[0].note, 'keep me');
  assert.equal(checklistsForCollector(base, 'fake one').length, 1);
  assert.equal(findChecklist(base, ' k1 ').collector, 'Fake One');
});
