// Batch20 Due List slot (2026-12-29): search parity with Quick
// Collect (customer area/mohalla/zone/address fields, phonetic
// name match behind the QC 4-character guard, mixed name+digits
// AND, legacy customerPhone), display-name sort with Urdu locale
// + customerNumber tie-break on every sort (exact-#ID lift and
// group order preserved), phone editor keyboard/focus/aria
// (Enter save incl. duplicate two-tap, Escape cancel, error
// describedby/invalid, focus only on open/error, Show More and
// save/cancel focus return), and the waada promise line in the
// WhatsApp draft (overdue/today/future truth from the scorer
// row, confirmation untouched, no-breakdown text byte-identical).
// Pattern-fake only — no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  recoveryRowMatches, compareRecoveryRows, sortRecoveryRows, recoveryDraftDetails
} from '../owner-ui.js';
import { createWhatsAppFollowupDraft } from '../profile-ui.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');

const customer = {
  id: 'c1', customerNumber: 7, name: 'Faisal Pattern', nameUrdu: '',
  area: 'Old Area', mohalla: 'BANI', zone: 'Zone Nine', address: 'Street Pattern 4',
  phone: '03001112222', customerPhone: '03219998888',
  whatsappPhone: '', alternatePhone: '', landlordPhone: ''
};
const row = {
  customerId: 'c1', customerNumber: 7, name: 'Faisal Pattern', area: 'BANI',
  package: '5 Mbps', group: 'High Priority', waadaDue: true, chargesCents: 0,
  phone: '03001112222', outstandingCents: 200000
};
const matches = (query, extra = {}) => recoveryRowMatches(row, customer, { query, ...extra });

// ---------- 1. Due search parity ----------
test('Batch20 DUE1: customer area/mohalla/zone/address are searchable fields', () => {
  assert.equal(matches('old area'), true, 'customer.area');
  assert.equal(matches('bani'), true, 'customer.mohalla / row area');
  assert.equal(matches('zone nine'), true, 'customer.zone');
  assert.equal(matches('street pattern'), true, 'customer.address');
  assert.equal(matches('faisal zone'), true, 'name + zone words across fields');
  assert.equal(matches('zone eight'), false, 'a different zone does not match');
  assert.equal(matches('street other'), false, 'a different street does not match');
});

test('Batch20 DUE1: phonetic name match rides the QC 4-character guard', () => {
  assert.equal(matches('fesal'), true, '"Fesal" finds "Faisal" like Quick Collect');
  assert.equal(matches('fesa'), true, '4 characters: fuzzy/prefix match allowed');
  assert.equal(matches('fes'), false, '3 characters: guard blocks the fuzzy guess');
  assert.equal(matches('fais'), true, 'a real 4-character prefix still matches');
});

test('Batch20 DUE1: mixed name+digits is an AND, fuzzy included', () => {
  assert.equal(matches('fesal 1112222'), true, 'fuzzy name + phone digits');
  assert.equal(matches('fesal 9998888'), true, 'fuzzy name + customerPhone digits');
  assert.equal(matches('fesal 5550000'), false, 'name right, digits wrong: no match');
  assert.equal(matches('raza 1112222'), false, 'digits right, name wrong: no match');
  assert.equal(matches('fes 1112222'), false, 'guard applies to the mixed name part too');
});

test('Batch20 DUE1: legacy customerPhone is a searchable phone field', () => {
  assert.equal(matches('03219998888'), true, 'full customerPhone');
  assert.equal(matches('9998888'), true, 'partial customerPhone');
  assert.equal(matches('+92 321 9998888'), true, '+92 form of customerPhone');
  assert.equal(matches('03001112222'), true, 'primary phone unchanged');
});

test('Batch20 DUE1: priority/mohalla filters and exact #ID stay intact', () => {
  assert.equal(matches('', { priority: 'waada' }), true);
  assert.equal(matches('', { priority: 'charges' }), false, 'no charges, Charges pill excludes');
  assert.equal(matches('', { priority: 'Low Priority' }), false);
  assert.equal(matches('', { priority: 'Low Priority', ignorePriority: true }), true,
    'pill-count pass ignores priority');
  assert.equal(matches('#07'), true, 'canonical exact ID');
  assert.equal(matches('#8'), false);
  assert.equal(matches('faisal', { mohalla: 'k:unassigned' }), false, 'mohalla filter still gates');
});

// ---------- 2. sortRecoveryRows ----------
test('Batch20 DUE2: name sort reads the display name with the Urdu locale', () => {
  const rows = [
    { customerId: 'a', customerNumber: 1, name: 'Ali Pattern', nameUrdu: 'زاہد' },
    { customerId: 'b', customerNumber: 2, name: 'Zahid Pattern', nameUrdu: 'بلال' }
  ];
  // Roman order would put Ali first; the Urdu display names
  // (بلال before زاہد) put #2 first in Urdu mode.
  assert.deepEqual(sortRecoveryRows(rows, { sort: 'name', lang: 'ur' }).map((r) => r.customerNumber), [2, 1]);
  assert.deepEqual(sortRecoveryRows(rows, { sort: 'name', lang: 'en' }).map((r) => r.customerNumber), [1, 2]);
  // The customer record (nameUrdu override) wins over the row name.
  const byId = new Map([
    ['a', { name: 'Ali Pattern', nameUrdu: 'زاہد' }],
    ['b', { name: 'Zahid Pattern', nameUrdu: 'بلال' }]
  ]);
  assert.deepEqual(
    sortRecoveryRows(rows.map(({ nameUrdu, ...rest }) => rest), { sort: 'name', lang: 'ur', customerById: byId })
      .map((r) => r.customerNumber),
    [2, 1]);
});

test('Batch20 DUE2: every sort ends in a customerNumber tie-break', () => {
  const tied = [
    { customerId: 'x', customerNumber: 9, name: 'Same Pattern', outstandingCents: 100000, longestOverdueDays: 30, priorityScore: 80 },
    { customerId: 'y', customerNumber: 3, name: 'Same Pattern', outstandingCents: 100000, longestOverdueDays: 30, priorityScore: 80 }
  ];
  for (const sort of ['priority', 'due-desc', 'due-asc', 'days', 'name']) {
    assert.deepEqual(
      sortRecoveryRows(tied, { sort, lang: 'en' }).map((r) => r.customerNumber),
      [3, 9], `${sort} tie-break`);
    assert.ok(compareRecoveryRows(tied[0], tied[1], { sort, lang: 'en' }) > 0, `${sort} comparator sign`);
    assert.ok(compareRecoveryRows(tied[1], tied[0], { sort, lang: 'en' }) < 0, `${sort} comparator sign reversed`);
  }
  // Primary keys still lead where they differ.
  const varied = [
    { customerNumber: 3, name: 'B Pattern', outstandingCents: 100000, longestOverdueDays: 10, priorityScore: 90 },
    { customerNumber: 9, name: 'A Pattern', outstandingCents: 300000, longestOverdueDays: 40, priorityScore: 80 }
  ];
  assert.deepEqual(sortRecoveryRows(varied, { sort: 'due-desc' }).map((r) => r.customerNumber), [9, 3]);
  assert.deepEqual(sortRecoveryRows(varied, { sort: 'due-asc' }).map((r) => r.customerNumber), [3, 9]);
  assert.deepEqual(sortRecoveryRows(varied, { sort: 'days' }).map((r) => r.customerNumber), [9, 3]);
  assert.deepEqual(sortRecoveryRows(varied, { sort: 'priority' }).map((r) => r.customerNumber), [3, 9],
    'priority keeps scorer score order');
});

test('Batch20 DUE2: exact-#ID lift survives every sort, input untouched', () => {
  const rows = [
    { customerNumber: 9, name: 'A Pattern', outstandingCents: 900000, longestOverdueDays: 90, priorityScore: 99 },
    { customerNumber: 3, name: 'Z Pattern', outstandingCents: 100000, longestOverdueDays: 1, priorityScore: 10 }
  ];
  for (const sort of ['priority', 'due-desc', 'due-asc', 'days', 'name']) {
    assert.deepEqual(
      sortRecoveryRows(rows, { sort, query: '#03', lang: 'en' }).map((r) => r.customerNumber),
      [3, 9], `${sort} exact-ID lift`);
  }
  assert.deepEqual(rows.map((r) => r.customerNumber), [9, 3], 'sort copies, never mutates');
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('sortRecoveryRows(visibleAll,{sort:recoveryFilter.sort'),
    'renderer sorts inside each group only — group order preserved');
});

// ---------- 3. Phone editor keyboard / focus / aria ----------
test('Batch20 DUE3: Enter saves through the one save path, Escape cancels', () => {
  const ui = read('owner-ui.js');
  assert.ok(ui.includes("host.addEventListener('keydown'"), 'delegated keydown wired');
  assert.ok(ui.includes("if(event.key==='Enter'&&input&&!event.isComposing)"), 'Enter only from the input, never mid-composition');
  assert.ok(ui.includes('saveRecoveryPhone(input.dataset.recoveryPhoneInput)'),
    'Enter runs the same save as the Save button');
  assert.ok(ui.includes("else if(event.key==='Escape'&&event.target?.closest?.('.recovery-phone-editor'))"),
    'Escape anywhere in the editor cancels');
  assert.ok(ui.includes('cancelRecoveryPhone();'), 'Escape runs the cancel path');
  // The duplicate two-tap arm survives Enter (only typing clears
  // it), so Enter → prompt → Enter saves a shared number.
  const keydown = ui.slice(ui.indexOf("host.addEventListener('keydown'"));
  assert.ok(!keydown.slice(0, keydown.indexOf('});')).includes('duplicateArmedFor=null'),
    'Enter does not clear the duplicate arm');
  assert.ok(ui.includes('duplicateArmedFor!==armKey'), 'two-tap confirm still before save');
  assert.ok(ui.includes("saveBtn.dataset.recoveryPhoneSave"), 'Save button shares the path');
});

test('Batch20 DUE3: error is describedby-wired, invalid only when truly invalid', () => {
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('aria-describedby="${phoneErrorId}"'), 'input describes its error');
  assert.ok(ui.includes("phoneInvalid?' aria-invalid=\"true\"':''"), 'aria-invalid conditional');
  assert.ok(ui.includes('const phoneInvalid=!!phoneError&&!recoveryPhoneEditing?.duplicateArmedFor;'),
    'duplicate confirm is not marked invalid');
  assert.ok(ui.includes('<p class="form-error" id="${phoneErrorId}" role="alert">'),
    'error element carries the describedby id');
});

test('Batch20 DUE3: focus only on open/error, returns on save/cancel/Show More', () => {
  const ui = read('owner-ui.js');
  // Open (Add and Edit) and every error path request one focus.
  assert.equal((ui.match(/focusInput:true/g) || []).length, 5,
    'add-open, edit-open, empty, invalid, duplicate = 5 focus requests');
  assert.ok(ui.includes('if(recoveryPhoneEditing?.focusInput){'), 'render focuses only when asked');
  assert.ok(ui.includes('recoveryPhoneEditing.focusInput=false;'), 'focus request consumed by that render');
  assert.ok(!ui.includes('if(recoveryPhoneEditing){\n      const input='), 'unconditional focus steal gone');
  // Save and cancel hand focus back to the Add/Edit button.
  assert.ok(ui.includes('focusRecoveryPhoneReturn(customerId,field);'), 'save/cancel focus return');
  assert.ok(ui.includes("querySelectorAll('[data-recovery-edit-phone]')"), 'return targets Edit');
  assert.ok(ui.includes("querySelectorAll('[data-recovery-add-phone]')"), 'return targets Add');
  // Show More focuses the new button, else the first new card.
  assert.ok(ui.includes('const nextShowMore=host.querySelector(\'[data-recovery-show-more]\');'));
  assert.ok(ui.includes('if(nextShowMore)nextShowMore.focus();'));
  assert.ok(ui.includes('const fresh=cards[beforeCards]||cards[cards.length-1];'));
  assert.ok(ui.includes('<article class="recovery-customer-card" tabindex="-1"'),
    'card is programmatically focusable for the reveal');
});

// ---------- 4. WhatsApp draft waada line ----------
const draftRow = {
  outstanding: 2000, billDues: 2000, manualBaqaya: 0, ticketCharges: 0, boostCharges: 0,
  billArrearsCents: 0, arrearsCents: 200000, currentMonthCents: 0,
  oldestDueDate: '2026-12-05', package: '5 Mbps',
  promiseDate: '2026-12-20', promiseAmount: 1500
};
const draftFor = (rowOverrides, template, latest = null) => createWhatsAppFollowupDraft(
  '03001234567', { name: 'Pattern One' },
  recoveryDraftDetails({ ...draftRow, ...rowOverrides }, latest, '2026-12-29'), template);

test('Batch20 DUE4: details carry promiseDate/Amount/asOf from the row', () => {
  const details = recoveryDraftDetails(draftRow, null, '2026-12-29');
  assert.equal(details.promiseDate, '2026-12-20');
  assert.equal(details.promiseAmount, 1500);
  assert.equal(details.promiseAsOf, '2026-12-29');
  const bare = recoveryDraftDetails({ ...draftRow, promiseDate: null, promiseAmount: 0 }, null);
  assert.equal(bare.promiseDate, null);
  assert.equal(bare.promiseAmount, null, 'zero amount is no amount');
  assert.equal(bare.promiseAsOf, null);
  const fromDate = recoveryDraftDetails(draftRow, null, new Date('2026-12-29T12:00:00+05:00'));
  assert.equal(fromDate.promiseAsOf, '2026-12-29', 'Date reference folds to the PKT day');
});

test('Batch20 DUE4: overdue waada line in friendly/overdue/final, exact figures', () => {
  for (const template of ['friendly', 'overdue', 'final']) {
    const draft = draftFor({}, template);
    assert.ok(draft.message.includes(
      'Waada promise: PKR 1,500 was due on Dec 20 2026 and is still outstanding.'),
    `${template} states the broken promise truthfully`);
    assert.ok(draft.message.includes('Total payable: PKR 2,000'), `${template} total unchanged`);
  }
});

test('Batch20 DUE4: future and today waada lines, amount only when recorded', () => {
  const future = draftFor({ promiseDate: '2027-01-05' }, 'friendly');
  assert.ok(future.message.includes('Waada promise: PKR 1,500 due on Jan 5 2027.'));
  assert.doesNotMatch(future.message, /still outstanding/, 'future promise is not called overdue');
  const today = draftFor({ promiseDate: '2026-12-29' }, 'overdue');
  assert.ok(today.message.includes('Waada promise: PKR 1,500 due today (Dec 29 2026).'));
  const noAmount = draftFor({ promiseDate: '2027-01-05', promiseAmount: null }, 'final');
  assert.ok(noAmount.message.includes('Waada promise: due on Jan 5 2027.'),
    'no recorded amount, no invented figure');
  assert.doesNotMatch(noAmount.message, /Waada promise: PKR/);
});

test('Batch20 DUE4: confirmation untouched, no promise/invalid/settled prints nothing', () => {
  const confirmation = draftFor({}, 'payment-confirmation', { amount: 500, date: '2026-12-10' });
  assert.doesNotMatch(confirmation.message, /Waada promise/, 'confirmation never carries the waada line');
  assert.match(confirmation.message, /payment of PKR 500 was recorded/);
  assert.doesNotMatch(draftFor({ promiseDate: null, promiseAmount: null }, 'friendly').message,
    /Waada promise/, 'no promise recorded, no line');
  assert.doesNotMatch(draftFor({ promiseDate: '2027-02-30' }, 'friendly').message,
    /Waada promise/, 'impossible date prints nothing');
  assert.doesNotMatch(draftFor({ outstanding: 0, billDues: 0 }, 'friendly').message,
    /Waada promise/, 'settled balance is not chased for a promise');
});

test('Batch20 DUE4: without breakdown the draft is byte-identical to before', () => {
  const plain = createWhatsAppFollowupDraft('03001234567', { name: 'Pattern One' }, {
    outstanding: 2000, previousBalance: 0, dueDate: '2026-12-05', packageName: '5 Mbps',
    promiseDate: '2026-12-20', promiseAmount: 1500, promiseAsOf: '2026-12-29'
  }, 'friendly');
  assert.equal(plain.message, [
    'Assalamu alaikum Pattern One,',
    '',
    'This is a friendly reminder about your Shahdara ISP bill.',
    'Outstanding balance: PKR 2,000',
    'Previous balance: PKR 0',
    'Due date: Dec 5 2026',
    'Package: 5 Mbps',
    '',
    'If you have already paid, please let us know so we can check the local record. Thank you.'
  ].join('\n'), 'promise fields alone change nothing without a breakdown');
  // And a breakdown draft with no promise keeps its exact shape.
  const noPromise = draftFor({ promiseDate: null, promiseAmount: null }, 'friendly');
  assert.equal(noPromise.message, [
    'Assalamu alaikum Pattern One,',
    '',
    'This is a friendly reminder about your Shahdara ISP bill.',
    'Outstanding balance: PKR 2,000',
    'Bill dues: PKR 2,000',
    'Total payable: PKR 2,000',
    'Due date: Dec 5 2026',
    'Package: 5 Mbps',
    '',
    'If you have already paid, please let us know so we can check the local record. Thank you.'
  ].join('\n'));
});
