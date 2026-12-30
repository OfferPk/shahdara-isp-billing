// QC SUCCESS CARD POLISH — CHANGES (user, 2026-11-29):
// (1) a "Change" option on the Date & Method row AND the Next due
// date row (single + split cards), exactly like the Mobile Number
// row's — date/method and the next due date can be changed manually
// after a payment is recorded;
// (2) the king crown moves from the START of the customer name to
// the END (reversing the 2026-11-12 spec — the old pins in
// qc-success-card-phone-row.test.js and qc-success-card-polish.test.js
// are updated with that note, not waived). QC success modal redesign
// (2026-12-03, D-23): the crown is a styled crown-SVG badge now
// (SVG alone, no "VIP" text) — the 👑 emoji is gone from both cards;
// (3) the customer number under the name is polished — a plain-digit
// orange badge (QC success card number, 2026-12-02 — the user
// reversed the 2026-11-29 #N chip because a long name wrapped).
// Redesign (2026-12-03, 16:15 item 3): the SINGLE card's Customer
// row is ONE row — label left, badge + name + crown badge grouped
// right (the badge-above-label stack is gone there); the SPLIT card
// keeps the badge-above-label stack (D-split minimal scope).
//
// Semantics pinned here:
// - Date & Method Change rewrites the STORED payment via
//   correctPayment (never a display-only override): the same guards
//   as the history correction form apply (voided frozen, shop-settled
//   channel locked, future date refused, same-day note blocks a date
//   change), only {date, method} are passed, and the receipt sequence
//   carries over;
// - Next due date Change writes a customer-level override
//   (nextDueDateOverride, strict YYYY-MM-DD, strictly after today)
//   through updateCustomerProfile; the SHARED fallback chain consults
//   it first, so the card and the balance reply agree; Reset to auto
//   clears it; it auto-clears on the customer's next payment
//   (addPayment) and lapses at load once its date passes;
// - the split card's Date row is date-only (no method) and corrects
//   each leg through correctPayment;
// - after a Date/Method correction the 5s undo still deletes the
//   recorded payment by paymentId (D8).
// Pattern-fake data only: Test Customer, 03012345678 family.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  renderQuickCollectReceiptCardHtml,
  getPakistanLocalDate,
  setupQuickCollectModal,
  executeQuickCollection,
} from '../nav-quick-collect.js';
import { renderSplitReceiptCardHtml } from '../split-tender-collect.js';
import { executeSplitTenderCollection } from '../split-tender-collect.js';
import {
  createInitialState,
  generateMonthlyBillsThroughCurrentMonth,
  updateCustomerProfile,
  correctPayment,
  addPayment,
  saveBillMonth,
  persistState,
  readState,
  PAYMENT_METHODS,
} from '../core.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const navSrc = read('nav-quick-collect.js');
const appSrc = read('app.js');

const FAKE_PHONE = '03012345678';
const MONTH = getPakistanLocalDate(new Date()).slice(0, 7);
const TODAY = getPakistanLocalDate(new Date());
const daysFromToday = (n) => getPakistanLocalDate(new Date(Date.now() + n * 24 * 60 * 60 * 1000));

function baseReceipt(overrides = {}) {
  return {
    id: 'receipt-12',
    receiptNumber: 'RCPT-12-202611-01',
    receiptSequence: 247,
    amount: 3000,
    customerId: 'cust-37',
    customerName: 'Test Customer',
    customerNumber: 37,
    date: TODAY,
    month: MONTH,
    method: 'Cash',
    area: 'Sodaa',
    payableRemaining: 0,
    newTotalDues: 0,
    phone: '',
    ...overrides,
  };
}

function baseSplit(overrides = {}) {
  return {
    customerName: 'Test Customer',
    customerNumber: 37,
    area: 'Sodaa',
    totalReceived: 3000,
    balanceDueCents: 0,
    payableRemainingCents: 0,
    legs: [
      { leg: 1, method: 'Cash', amount: 2000, receiptNumber: 'RCPT-12-202611-01' },
      { leg: 2, method: 'Easypaisa', amount: 1000, receiptNumber: 'RCPT-12-202611-02' },
    ],
    ...overrides,
  };
}

/** The enclosing <div> around a label's first occurrence. */
function rowOf(html, label) {
  const at = html.indexOf(label);
  if (at < 0) return '';
  // Anchor on the row div itself: the Customer row nests its two lines
  // in inner divs (3 glitches, 2026-12-05), so the nearest '<div'
  // before the label is Line 1, not the row.
  const start = html.lastIndexOf('<div class="qc-receipt-amount-row', at);
  if (start < 0) return '';
  // Match the closing </div> by depth (the inner line divs nest).
  // Rows without nested divs return the same slice as before.
  let depth = 0;
  let i = start;
  while (i < html.length) {
    const open = html.indexOf('<div', i);
    const close = html.indexOf('</div>', i);
    if (close < 0) return '';
    if (open >= 0 && open < close) { depth++; i = open + 4; }
    else { depth--; if (depth === 0) return html.slice(start, close); i = close + 6; }
  }
  return '';
}

// --- (2) + (3): crown last, orange number badge above the label — both cards ---

test('crown + number: single card reads label left, badge + name + crown badge right', () => {
  // QC success modal redesign (2026-12-03, 16:15 item 3 + D-23 +
  // D-33): the Customer row is ONE row — label left, orange
  // Account-ID pill + name + crown-SVG badge grouped right. The
  // badge-above-label stack is gone on the single card, the name is
  // charcoal (not golden), and the 👑 emoji is a SVG badge.
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  const row = rowOf(html, '>Customer<');
  assert.ok(row, 'card must carry a Customer row');
  assert.ok(row.includes('<span class="qc-num-badge">37</span>'), 'row must carry the plain-digit number badge');
  // QC success modal 6 fixes (2026-12-05, item 6) + 3 glitches
  // (2026-12-05, glitch 1): the pencil sits in Line 1 with the
  // number badge, before the crown badge — the name moved to Line 2.
  assert.ok(row.includes('<div class="qc-cust-fullname">Test Customer</div>'), 'Line 2 must carry the full name on its own line');
  assert.ok(!row.includes('Test Customer <button type="button" class="qc-change-pill change-btn qc-name-edit-btn" data-qc-edit-customer-name'), 'the name must no longer sit next to the pencil');
  assert.ok(row.indexOf('data-qc-edit-customer-name') < row.indexOf('qc-vip-badge'), 'pencil must sit before the crown badge');
  assert.ok(!row.includes('👑'), 'row must carry no crown emoji (SVG badge instead)');
  assert.ok(row.indexOf('>Customer<') < row.indexOf('qc-num-badge'), 'label must precede the badge (label left, badge right)');
  assert.ok(row.indexOf('>Customer<') < row.indexOf('Test Customer'), 'label must precede the name');
  assert.ok(!row.includes('qc-customer-golden'), 'single-card name must no longer be golden (charcoal per the colour hierarchy)');
});

test('crown + number: split card reads badge above the label, name + crown badge last', () => {
  // D-split (2026-12-03): the split card keeps the badge-above-label
  // stack and the golden name; only the 👑 emoji becomes the
  // crown-SVG badge.
  const html = renderSplitReceiptCardHtml(baseSplit());
  assert.ok(html.includes('<span class="qc-num-badge">37</span>'), 'split card must carry the plain-digit number badge');
  assert.ok(html.includes('Test Customer <span class="qc-vip-badge"'), 'split card must read name + crown badge last on the value line');
  assert.ok(!html.includes('👑'), 'split card must carry no crown emoji (SVG badge instead)');
  assert.ok(html.indexOf('qc-num-badge') < html.indexOf('>Customer<'), 'split badge must precede the label');
  assert.ok(html.includes('qc-customer-golden'), 'split name must keep the golden class (D-split minimal scope)');
});

test('crown + number: a receipt without a number shows the name + crown badge, never "undefined"', () => {
  const receipt = baseReceipt();
  delete receipt.customerNumber;
  const html = renderQuickCollectReceiptCardHtml(receipt);
  assert.ok(!html.includes('undefined'), 'a missing number must never print as "undefined"');
  assert.ok(html.includes('Test Customer'), 'name must still show');
  assert.ok(html.includes('qc-vip-badge'), 'crown badge must still show');
  assert.ok(!html.includes('👑'), 'card must carry no crown emoji (SVG badge instead)');
  assert.ok(!html.includes('qc-num-badge'), 'no number must render no badge');
  assert.ok(!html.includes('qc-cust-left'), 'no number must leave no left stack (the badge-above-label stack is gone — the row is label left, name right)');
});

// --- (1): Change buttons present on both rows, both cards ---

test('change buttons: single card carries Change on Date & Method and on Next due date', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt(), { nextDueDateText: '05/12/2026' });
  const dateRow = rowOf(html, 'Date &amp; Method');
  assert.ok(dateRow.includes('data-qc-edit-datemethod'), 'Date & Method row must carry a Change button');
  assert.ok(dateRow.includes('>Change<'), 'Date & Method Change must be labelled "Change"');
  assert.ok(dateRow.indexOf('Cash') < dateRow.indexOf('data-qc-edit-datemethod'), 'Change must come after the value');
  const dueRow = rowOf(html, 'Next due date');
  assert.ok(dueRow.includes('data-qc-edit-nextdue'), 'Next due date row must carry a Change button');
  assert.ok(dueRow.includes('>Change<'), 'Next due Change must be labelled "Change"');
  assert.ok(dueRow.indexOf('05/12/2026') < dueRow.indexOf('data-qc-edit-nextdue'), 'Change must come after the value');
});

test('change buttons: no customerId means no Change buttons — there is nobody to edit', () => {
  const receipt = baseReceipt();
  delete receipt.customerId;
  const html = renderQuickCollectReceiptCardHtml(receipt, { nextDueDateText: '05/12/2026' });
  assert.ok(!html.includes('data-qc-edit-datemethod'), 'no Date & Method Change without a customerId');
  assert.ok(!html.includes('data-qc-edit-nextdue'), 'no Next due Change without a customerId');
  assert.ok(!html.includes('data-qc-edit-phone'), 'no phone Change without a customerId (existing rule, unchanged)');
});

test('change buttons: split card carries Change on its Date row and on Next due date', () => {
  const html = renderSplitReceiptCardHtml(baseSplit({ date: '2026-11-08' }), '', { nextDueDateText: '05/12/2026', canEdit: true });
  assert.ok(html.includes('data-qc-edit-split-date'), 'split Date row must carry a Change button');
  assert.ok(html.includes('data-qc-edit-nextdue'), 'split Next due date row must carry a Change button');
  const noEdit = renderSplitReceiptCardHtml(baseSplit({ date: '2026-11-08' }), '', { nextDueDateText: '05/12/2026' });
  assert.ok(!noEdit.includes('data-qc-edit-split-date'), 'no split Date Change when editing is off');
  assert.ok(!noEdit.includes('data-qc-edit-nextdue'), 'no split Next due Change when editing is off');
});

// --- Editors: markup ---

test('editor: Date & Method editor opens inline with a date input capped at today and a method select', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt(), {
    editingDateMethod: true, dateMethodDateValue: TODAY, dateMethodMethodValue: 'Cash',
  });
  const row = rowOf(html, 'Date &amp; Method');
  assert.ok(row.includes('data-qc-datemethod-date'), 'editor must carry a date input');
  assert.ok(row.includes(`max="${TODAY}"`), 'date input must cap at today');
  assert.ok(row.includes(`value="${TODAY}"`), 'date input must pre-fill the recorded date');
  assert.ok(row.includes('data-qc-datemethod-method'), 'editor must carry a method select');
  for (const method of PAYMENT_METHODS) {
    assert.ok(row.includes(`<option value="${method}"`), `method select must offer ${method}`);
  }
  assert.ok(row.includes('<option value="Cash" selected>'), 'the recorded method must be selected');
  assert.ok(row.includes('data-qc-datemethod-save'), 'Save button present');
  assert.ok(row.includes('data-qc-datemethod-cancel'), 'Cancel button present');
});

test('editor: a retired stored method is offered as a selected legacy option, never silently rewritten to Cash', () => {
  // Sharafat 80, same rule as the history correction form: a stored
  // method outside PAYMENT_METHODS rides as an extra selected option.
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({ method: 'OldWallet' }), {
    editingDateMethod: true, dateMethodDateValue: TODAY, dateMethodMethodValue: 'OldWallet',
  });
  const row = rowOf(html, 'Date &amp; Method');
  assert.ok(row.includes('<option value="OldWallet" selected>'), 'retired method must ride as a selected legacy option');
});

test('editor: Next due editor opens inline with a date input floored at tomorrow plus Save / Cancel / Reset to auto', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt(), {
    editingNextDue: true, nextDueDateValue: '2026-12-05',
  });
  const row = rowOf(html, 'Next due date');
  assert.ok(row.includes('data-qc-nextdue-input'), 'editor must carry a date input');
  assert.ok(row.includes(`min="${daysFromToday(1)}"`), 'date input must floor at tomorrow');
  assert.ok(row.includes('value="2026-12-05"'), 'date input must pre-fill the shown date');
  assert.ok(row.includes('data-qc-nextdue-save'), 'Save button present');
  assert.ok(row.includes('data-qc-nextdue-cancel'), 'Cancel button present');
  assert.ok(row.includes('data-qc-nextdue-reset'), 'Reset to auto button present');
  assert.ok(row.includes('Reset to auto'), 'reset must be labelled "Reset to auto"');
});

test('editor: split Date editor is date-only — no method select on the split card', () => {
  const html = renderSplitReceiptCardHtml(baseSplit({ date: '2026-11-08' }), '', {
    canEdit: true, editingSplitDate: true, splitDateValue: '2026-11-08', today: TODAY,
  });
  assert.ok(html.includes('data-qc-split-date-input'), 'split editor must carry a date input');
  assert.ok(html.includes(`max="${TODAY}"`), 'split date input must cap at today');
  assert.ok(html.includes('data-qc-split-date-save'), 'Save button present');
  assert.ok(html.includes('data-qc-split-date-cancel'), 'Cancel button present');
  assert.ok(!html.includes('data-qc-datemethod-method'), 'split editor must carry no method select');
});

test('editor: an inline error renders inside the row', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt(), {
    editingDateMethod: true, dateMethodDateValue: TODAY, dateMethodMethodValue: 'Cash',
    dateMethodError: 'Cannot correct a voided payment.',
  });
  const row = rowOf(html, 'Date &amp; Method');
  assert.ok(row.includes('Cannot correct a voided payment.'), 'error text must render in the row');
  assert.ok(row.includes('data-qc-datemethod-error'), 'error must carry the alert hook');
});

// --- Next-due override: storage + auto-clear (core) ---

function stateWithCustomer(patch = {}) {
  const now = new Date();
  let state = createInitialState(['Card Polish Tester']);
  state = updateCustomerProfile(state, 'seed-001', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 3000, ...patch,
  }, now);
  state = generateMonthlyBillsThroughCurrentMonth(state, now);
  return state;
}

test('override: updateCustomerProfile stores a strict future date and clears it with an empty value', () => {
  const future = daysFromToday(6);
  const saved = updateCustomerProfile(stateWithCustomer(), 'seed-001', { nextDueDateOverride: future });
  assert.equal(saved.customers[0].nextDueDateOverride, future, 'override must store');
  const cleared = updateCustomerProfile(saved, 'seed-001', { nextDueDateOverride: '' });
  assert.equal(cleared.customers[0].nextDueDateOverride, '', 'empty value must clear the override');
});

test('override: a junk value sanitizes to empty instead of blocking the save', () => {
  const saved = updateCustomerProfile(stateWithCustomer(), 'seed-001', { nextDueDateOverride: 'not-a-date' });
  assert.equal(saved.customers[0].nextDueDateOverride, '', 'junk must sanitize to empty');
  const badDay = updateCustomerProfile(stateWithCustomer(), 'seed-001', { nextDueDateOverride: '2026-02-30' });
  assert.equal(badDay.customers[0].nextDueDateOverride, '', 'a non-calendar date must sanitize to empty');
});

test('override: recording a payment clears it — the override is one cycle only', () => {
  const future = daysFromToday(6);
  const before = updateCustomerProfile(stateWithCustomer(), 'seed-001', { nextDueDateOverride: future });
  assert.equal(before.customers[0].nextDueDateOverride, future, 'precondition: override set');
  // A partial payment (the plain addPayment return path).
  const after = addPayment(before, 'seed-001', MONTH, { amount: 1000, date: TODAY, method: 'Cash' });
  assert.equal(after.customers[0].nextDueDateOverride, undefined, 'a payment must drop the override key');
  assert.equal((after.customers[0].bills.find((b) => b.month === MONTH)?.payments ?? []).length, 1, 'the payment itself must still record');
});

test('override: a full payment that clears the waada also clears the override (the SISP-3 return path)', () => {
  const future = daysFromToday(6);
  let before = updateCustomerProfile(stateWithCustomer(), 'seed-001', { nextDueDateOverride: future });
  // A live waada promise, so addPayment takes the SISP-3 early return.
  before = { ...before, customers: before.customers.map((c) => (c.id === 'seed-001' ? { ...c, promiseDate: daysFromToday(2), promiseAmount: 3000, promiseNote: '' } : c)) };
  const after = addPayment(before, 'seed-001', MONTH, { amount: 3000, date: TODAY, method: 'Cash' });
  assert.equal(after.customers[0].nextDueDateOverride, undefined, 'the SISP-3 path must drop the override too');
  assert.equal(after.customers[0].promiseDate, undefined, 'precondition: the waada itself cleared');
});

test('override: a lapsed override loads as no override; a future one survives reload', () => {
  const storage = {};
  const future = daysFromToday(6);
  let state = updateCustomerProfile(stateWithCustomer(), 'seed-001', { nextDueDateOverride: future });
  persistState(state, { getItem: (k) => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } });
  const kept = readState({ getItem: (k) => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } });
  assert.equal(kept.customers[0].nextDueDateOverride, future, 'a future override must survive reload');
  // Now lapse it: store a past date directly and reload.
  const raw = JSON.parse(storage[Object.keys(storage)[0]]);
  raw.customers[0].nextDueDateOverride = daysFromToday(-2);
  storage[Object.keys(storage)[0]] = JSON.stringify(raw);
  const lapsed = readState({ getItem: (k) => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } });
  assert.equal(lapsed.customers[0].nextDueDateOverride, undefined, 'a lapsed override must load as no override');
});

// --- Wiring: the shared fallback consults the override first (app.js) ---

test('wiring: the shared next-due fallback consults the manual override first, strictly after today', () => {
  // fallbackNextDueDateForCustomer is module-private in app.js, so
  // this pins its source next to the modal-wiring test below, which
  // drives the same rule through the card. The override read must sit
  // BEFORE the auto dueDateForBillMonth computation.
  const start = appSrc.indexOf('function fallbackNextDueDateForCustomer(customerId) {');
  assert.ok(start >= 0, 'fallback function must exist');
  const body = appSrc.slice(start, appSrc.indexOf('\n}\n', start));
  assert.ok(body.includes('nextDueDateOverride'), 'fallback must read the override');
  assert.ok(body.includes('override > localDate()'), 'override must be strictly after today');
  assert.ok(body.indexOf('nextDueDateOverride') < body.indexOf('dueDateForBillMonth'), 'override must be consulted before the auto fallback');
  assert.ok(body.includes('validBalanceReplyDate'), 'override must be a strict calendar date');
});

test('wiring: the card container delegates the new hooks through the canonical write paths', () => {
  const setupStart = navSrc.indexOf('export function setupQuickCollectModal');
  const setupSrc = navSrc.slice(setupStart);
  assert.ok(setupSrc.includes("closest?.('[data-qc-edit-datemethod]')"), 'delegation must match the Date & Method Change hook');
  assert.ok(setupSrc.includes("closest?.('[data-qc-datemethod-save]')"), 'delegation must match the Date & Method Save hook');
  assert.ok(setupSrc.includes("closest?.('[data-qc-edit-nextdue]')"), 'delegation must match the Next due Change hook');
  assert.ok(setupSrc.includes("closest?.('[data-qc-nextdue-save]')"), 'delegation must match the Next due Save hook');
  assert.ok(setupSrc.includes("closest?.('[data-qc-nextdue-reset]')"), 'delegation must match the Reset to auto hook');
  assert.ok(setupSrc.includes("closest?.('[data-qc-edit-split-date]')"), 'delegation must match the split Date Change hook');
  assert.ok(setupSrc.includes("closest?.('[data-qc-split-date-save]')"), 'delegation must match the split Date Save hook');
  // Batch26 QC1: the call also carries the digital fields and the
  // strictDigitalReference option on a channel change to digital.
  assert.ok(setupSrc.includes('correctPayment(getState(), activeReceipt.customerId, activeReceipt.month, activeReceipt.paymentId, { date, method, amount: livePayment?.amount, ...digitalFields, ...largeCashFields }, undefined, { strictDigitalReference: isDigitalPaymentMethod(method) })'), 'Date & Method Save must rewrite the stored payment via correctPayment — date + method change, the stored amount rides along verbatim (correctPayment does not carry amount over)');
  assert.ok(setupSrc.includes('updateCustomerProfile(getState(), activeReceipt.customerId, { nextDueDateOverride: value })'), 'Next due Save must write the override through updateCustomerProfile');
  assert.ok(setupSrc.includes("updateCustomerProfile(getState(), activeReceipt.customerId, { nextDueDateOverride: '' })"), 'Reset to auto must clear the override through updateCustomerProfile');
  assert.ok(setupSrc.includes(': { ...activeReceipt, date, method, ...(needsApproval ? { largeCashApproval: { by: approverValue } } : {}) };'), 'a correction must spread-update the snapshot so the card and draft stay fresh');
});

// --- Split legs: the correction mapping (module level) ---

function splitState() {
  const REF = new Date('2026-10-15T10:00:00Z');
  const state = createInitialState([]);
  state.customers.push({
    id: 'cust-1', customerNumber: 101, name: 'Test Customer', phone: '03001234567',
    area: 'Test Area', archived: false, packageSpeed: '5 Mbps', monthlySellingAmount: 2000, bills: [],
  });
  return { state: saveBillMonth(state, 'cust-1', { month: '2026-10', dueAmount: 2000, status: 'pending' }, REF), REF };
}

test('split legs: the combined receipt carries each leg paymentId + month, and correctPayment per leg changes both dates', () => {
  const { state, REF } = splitState();
  const { nextState, combinedReceipt } = executeSplitTenderCollection(state, {
    customerId: 'cust-1', month: '2026-10', date: '2026-10-15', paidBy: 'Self', tickets: [],
    legs: [{ amount: 1200, method: 'Cash' }, { amount: 800, method: 'Easypaisa' }],
  }, { execute: executeQuickCollection, referenceDate: REF });
  assert.equal(combinedReceipt.legs.length, 2, 'two legs recorded');
  for (const leg of combinedReceipt.legs) {
    assert.ok(leg.paymentId, 'each leg must carry its paymentId');
    assert.equal(leg.month, '2026-10', 'each leg must carry its bill month');
    assert.equal(leg.date, '2026-10-15', 'each leg starts on the recorded date');
  }
  // The same per-leg calls the split Date Save makes: the stored
  // amount AND method ride along verbatim (correctPayment carries
  // neither over — a {date}-only call fails validation).
  let threaded = nextState;
  for (const leg of combinedReceipt.legs) {
    threaded = correctPayment(threaded, 'cust-1', leg.month, leg.paymentId, { date: '2026-10-10', method: leg.method, amount: leg.amount }, REF);
  }
  const payments = threaded.customers[0].bills.find((b) => b.month === '2026-10').payments;
  assert.equal(payments.length, 2, 'both legs still recorded');
  assert.ok(payments.every((p) => p.date === '2026-10-10'), 'both legs carry the corrected date');
  const sequences = payments.map((p) => p.receiptSequence).sort();
  const before = nextState.customers[0].bills.find((b) => b.month === '2026-10').payments.map((p) => p.receiptSequence).sort();
  assert.deepEqual(sequences, before, 'a correction must never re-issue a receipt sequence');
});

// --- Behavioural: the inline editors through the real modal controller ---
// Mock-DOM harness adapted from tests/qc-success-card-phone-row.test.js:
// auto-creating elements, listeners recorded per element, innerHTML
// assignment stores the markup string.

function mockDom() {
  const registry = new Map();
  const createMockElement = (id, tag = 'div', className = '') => {
    const listeners = {};
    const attrs = {};
    const el = {
      id, tagName: tag.toUpperCase(), className, textContent: '', value: '',
      style: {}, hidden: false, disabled: false, checked: false, options: [], children: [],
      classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
      getAttribute: (n) => attrs[n] ?? null,
      setAttribute: (n, v) => { attrs[n] = v; },
      removeAttribute: (n) => { delete attrs[n]; },
      addEventListener: (type, h) => { (listeners[type] = listeners[type] || []).push(h); },
      dispatch: async (type, evt = {}) => { for (const h of (listeners[type] || [])) await h({ type, target: el, preventDefault: () => {}, ...evt }); },
      click: async () => el.dispatch('click'),
      querySelector: (sel) => {
        if (typeof sel !== 'string' || !sel.startsWith('.')) return null;
        const wanted = sel.slice(1);
        const walk = (node) => {
          for (const child of (node.children || [])) {
            if (String(child.className || '').split(' ').includes(wanted)) return child;
            const found = walk(child);
            if (found) return found;
          }
          return null;
        };
        return walk(el);
      },
      querySelectorAll: () => [],
      appendChild: (child) => { el.children.push(child); return child; },
      removeChild: () => {},
      focus: () => {},
      select: () => {},
      scrollIntoView: () => { el.scrolledIntoView = true; },
      showModal: () => { el.opened = true; el.open = true; },
      close: () => { el.open = false; },
      opened: false,
      open: false,
      scrolledIntoView: false,
    };
    let html = '';
    Object.defineProperty(el, 'innerHTML', {
      get: () => html,
      set: (v) => { html = String(v); if (html === '') el.children.length = 0; },
    });
    return el;
  };
  const getEl = (id, tag, className) => {
    if (!registry.has(id)) registry.set(id, createMockElement(id, tag, className));
    return registry.get(id);
  };
  getEl('quickCollectModal', 'dialog');
  const form = getEl('quickCollectPaymentForm', 'form');
  form.dispatchEvent = (evt) => form.dispatch(evt.type, evt);
  const documentStub = {
    getElementById: (id) => getEl(id),
    querySelectorAll: () => [],
    createElement: (tag) => createMockElement('', tag),
    addEventListener: () => {},
    body: { appendChild() {}, removeChild() {} },
    activeElement: null,
  };
  return { getEl, documentStub };
}

async function withController(state, fn, hooks = {}) {
  const { getEl, documentStub } = mockDom();
  const origDocument = globalThis.document;
  globalThis.document = documentStub;
  try {
    let current = state;
    const toasts = [];
    const editCalls = [];
    const controller = setupQuickCollectModal({
      getState: () => current,
      onSaveState: (next) => { current = next; },
      onToast: (msg, opts) => toasts.push({ msg, opts }),
      onSelectCustomer: () => {},
      onEditCustomer: (id, opts) => { editCalls.push({ id, opts }); if (typeof hooks.onEditCustomer === 'function') hooks.onEditCustomer(id, opts); },
      ...(typeof hooks.nextDueDateFallback === 'function' ? { nextDueDateFallback: (id) => hooks.nextDueDateFallback(() => current, id) } : {}),
    });
    await fn({ controller, getEl, toasts, editCalls, getState: () => current });
  } finally {
    // The submit path schedules a ~60ms focus timer against `document`;
    // let it fire while the stub is still installed.
    await new Promise((resolve) => setTimeout(resolve, 130));
    globalThis.document = origDocument;
  }
}

// Plan 382: the save confirmation summary is shown before the payment
// posts — a submit alone records nothing; the operator confirms the
// same figures, then the form posts.
async function submitAndConfirm(getEl, getState, month) {
  await getEl('quickCollectPaymentForm').dispatch('submit');
  assert.deepEqual(
    getState().customers[0].bills.find((b) => b.month === month)?.payments ?? [],
    [],
    'Plan 382: the first submit shows the summary — nothing posts yet',
  );
  await getEl('quickCollectConfirmSaveBtn').click();
  await getEl('quickCollectPaymentForm').dispatch('submit');
}

async function recordPayment(getEl, getState, { amount = '3000', method = 'Cash' } = {}) {
  getEl('quickCollectAmountInput').value = amount;
  getEl('quickCollectMethodSelect').value = method;
  await getEl('quickCollectMethodSelect').dispatch('change');
  await submitAndConfirm(getEl, getState, MONTH);
  const payments = getState().customers[0].bills.find((b) => b.month === MONTH)?.payments ?? [];
  assert.equal(payments.length, 1, 'precondition: the payment recorded');
  return payments[0];
}

const clickHook = (getEl, hook) => getEl('quickCollectReceiptCard').dispatch('click', {
  target: { closest: (sel) => (sel === hook ? {} : null) },
});
const inputHook = (getEl, hook, value) => getEl('quickCollectReceiptCard').dispatch('input', {
  target: { closest: (sel) => (sel === hook ? {} : null), value },
});
const changeHook = (getEl, hook, value) => getEl('quickCollectReceiptCard').dispatch('change', {
  target: { closest: (sel) => (sel === hook ? {} : null), value },
});

test('date+method: Change opens the editor; Save rewrites the stored payment and the card shows the new date + method', async () => {
  await withController(stateWithCustomer(), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    const recorded = await recordPayment(getEl, getState);
    const sequence = recorded.receiptSequence;
    const newDate = daysFromToday(-5);
    await clickHook(getEl, '[data-qc-edit-datemethod]');
    let html = getEl('quickCollectReceiptCard').innerHTML;
    assert.ok(html.includes('data-qc-datemethod-date'), 'the inline editor opens on the card');
    assert.ok(html.includes('data-qc-datemethod-method'), 'the method select opens on the card');
    await inputHook(getEl, '[data-qc-datemethod-date]', newDate);
    await changeHook(getEl, '[data-qc-datemethod-method]', 'Easypaisa');
    // Batch26 QC1: Cash-to-digital must name its TID before saving.
    await inputHook(getEl, '[data-qc-datemethod-txn]', 'EP-TEST-001');
    await clickHook(getEl, '[data-qc-datemethod-save]');
    const payment = getState().customers[0].bills.find((b) => b.month === MONTH)?.payments?.[0];
    assert.equal(payment.date, newDate, 'the stored payment carries the corrected date');
    assert.equal(payment.method, 'Easypaisa', 'the stored payment carries the corrected method');
    assert.equal(payment.receiptSequence, sequence, 'a correction must never re-issue the receipt sequence');
    html = getEl('quickCollectReceiptCard').innerHTML;
    assert.ok(!html.includes('data-qc-datemethod-date'), 'the editor closes after Save');
    assert.ok(html.includes('Easypaisa'), 'the card shows the corrected method');
    assert.ok(toasts.some((t) => String(t.msg).includes('Payment date and method updated')), 'success toast fires');
  });
});

test('date+method: a future date surfaces the guard inline and writes nothing', async () => {
  await withController(stateWithCustomer(), async ({ controller, getEl, getState }) => {
    controller.open('seed-001');
    const recorded = await recordPayment(getEl, getState);
    await clickHook(getEl, '[data-qc-edit-datemethod]');
    await inputHook(getEl, '[data-qc-datemethod-date]', daysFromToday(1));
    await clickHook(getEl, '[data-qc-datemethod-save]');
    const payment = getState().customers[0].bills.find((b) => b.month === MONTH)?.payments?.[0];
    assert.equal(payment.date, recorded.date, 'a future date must not be written');
    assert.equal(payment.method, 'Cash', 'the method must not be written either');
    const html = getEl('quickCollectReceiptCard').innerHTML;
    assert.ok(html.includes('data-qc-datemethod-date'), 'the editor stays open on the error');
    assert.ok(html.toLowerCase().includes('future'), 'the future-date guard must surface inline');
  });
});

test('date+method: a voided payment surfaces the frozen-history guard and writes nothing', async () => {
  await withController(stateWithCustomer(), async ({ controller, getEl, getState }) => {
    controller.open('seed-001');
    await recordPayment(getEl, getState);
    const payment = getState().customers[0].bills.find((b) => b.month === MONTH)?.payments?.[0];
    payment.voided = true;
    await clickHook(getEl, '[data-qc-edit-datemethod]');
    await inputHook(getEl, '[data-qc-datemethod-date]', daysFromToday(-5));
    await clickHook(getEl, '[data-qc-datemethod-save]');
    assert.equal(payment.date, TODAY, 'a voided payment must keep its date');
    const html = getEl('quickCollectReceiptCard').innerHTML;
    assert.ok(html.includes('Cannot correct a voided payment'), 'the voided guard must surface inline');
  });
});

test('date+method: a shop-settled receipt refuses a method change but still allows a date change', async () => {
  await withController(stateWithCustomer(), async ({ controller, getEl, getState }) => {
    controller.open('seed-001');
    await recordPayment(getEl, getState);
    const payment = getState().customers[0].bills.find((b) => b.month === MONTH)?.payments?.[0];
    payment.shopSettledAmount = 3000;
    // Method change on a settled receipt: blocked (SISP-156).
    await clickHook(getEl, '[data-qc-edit-datemethod]');
    await changeHook(getEl, '[data-qc-datemethod-method]', 'Easypaisa');
    // Batch26 QC1: Cash-to-digital must name its TID before saving.
    await inputHook(getEl, '[data-qc-datemethod-txn]', 'EP-TEST-001');
    await clickHook(getEl, '[data-qc-datemethod-save]');
    assert.equal(payment.method, 'Cash', 'a settled receipt must keep its channel');
    let html = getEl('quickCollectReceiptCard').innerHTML;
    assert.ok(html.includes('handed over from the shop'), 'the shop-settled guard must surface inline');
    // Date-only change on the same settled receipt: allowed.
    await inputHook(getEl, '[data-qc-datemethod-date]', daysFromToday(-5));
    await changeHook(getEl, '[data-qc-datemethod-method]', 'Cash');
    await clickHook(getEl, '[data-qc-datemethod-save]');
    // correctPayment returns a NEW state, so re-read the live payment
    // — the `payment` reference above is the pre-correction object.
    const live = getState().customers[0].bills.find((b) => b.month === MONTH)?.payments?.[0];
    assert.equal(live.date, daysFromToday(-5), 'a date change stays allowed on a settled receipt');
    assert.equal(live.method, 'Cash', 'the channel is still Cash');
    html = getEl('quickCollectReceiptCard').innerHTML;
    assert.ok(!html.includes('data-qc-datemethod-date'), 'the editor closes after the allowed date change');
  });
});

test('date+method: Cancel drops the editor without writing', async () => {
  await withController(stateWithCustomer(), async ({ controller, getEl, getState }) => {
    controller.open('seed-001');
    await recordPayment(getEl, getState);
    await clickHook(getEl, '[data-qc-edit-datemethod]');
    await inputHook(getEl, '[data-qc-datemethod-date]', daysFromToday(-5));
    await clickHook(getEl, '[data-qc-datemethod-cancel]');
    const payment = getState().customers[0].bills.find((b) => b.month === MONTH)?.payments?.[0];
    assert.equal(payment.date, TODAY, 'Cancel must write nothing');
    assert.ok(!getEl('quickCollectReceiptCard').innerHTML.includes('data-qc-datemethod-date'), 'the editor closes on Cancel');
  });
});

test('next due: Change opens the editor; Save stores the override and the card shows it (fallback wiring)', async () => {
  // The harness stubs nextDueDateFallback with the real rule
  // (override first, strictly after today); the app.js source pin
  // above covers the real fallback itself.
  const fallback = (getState, id) => {
    const customer = getState().customers.find((c) => c.id === id);
    const override = customer?.nextDueDateOverride;
    return override && override > TODAY ? override : null;
  };
  await withController(stateWithCustomer(), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await recordPayment(getEl, getState);
    assert.ok(getEl('quickCollectReceiptCard').innerHTML.includes('Next due date not recorded'), 'precondition: no due date without an override');
    const override = daysFromToday(6);
    await clickHook(getEl, '[data-qc-edit-nextdue]');
    await inputHook(getEl, '[data-qc-nextdue-input]', override);
    await clickHook(getEl, '[data-qc-nextdue-save]');
    assert.equal(getState().customers[0].nextDueDateOverride, override, 'the override must store on the customer');
    const html = getEl('quickCollectReceiptCard').innerHTML;
    const [y, m, d] = override.split('-');
    assert.ok(html.includes(`${d}/${m}/${y}`), 'the card must show the override date');
    assert.ok(!html.includes('data-qc-nextdue-input'), 'the editor closes after Save');
    assert.ok(toasts.some((t) => String(t.msg).includes('Next due date updated')), 'success toast fires');
  }, { nextDueDateFallback: fallback });
});

test('next due: today or a past date is refused inline and writes nothing', async () => {
  await withController(stateWithCustomer(), async ({ controller, getEl, getState }) => {
    controller.open('seed-001');
    await recordPayment(getEl, getState);
    await clickHook(getEl, '[data-qc-edit-nextdue]');
    await inputHook(getEl, '[data-qc-nextdue-input]', TODAY);
    await clickHook(getEl, '[data-qc-nextdue-save]');
    assert.equal(getState().customers[0].nextDueDateOverride, undefined, 'today must not store as an override');
    const html = getEl('quickCollectReceiptCard').innerHTML;
    assert.ok(html.includes('Choose a date after today'), 'the strictly-after-today rule must surface inline');
    assert.ok(html.includes('data-qc-nextdue-input'), 'the editor stays open on the error');
  });
});

test('next due: Reset to auto clears a stored override', async () => {
  // Save the override through the editor first, then reset it — a
  // pre-set override would not survive the payment recording itself
  // (addPayment clears it), so the flow is Save-then-Reset.
  const override = daysFromToday(6);
  await withController(stateWithCustomer(), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await recordPayment(getEl, getState);
    await clickHook(getEl, '[data-qc-edit-nextdue]');
    await inputHook(getEl, '[data-qc-nextdue-input]', override);
    await clickHook(getEl, '[data-qc-nextdue-save]');
    assert.equal(getState().customers[0].nextDueDateOverride, override, 'precondition: override saved');
    await clickHook(getEl, '[data-qc-edit-nextdue]');
    await clickHook(getEl, '[data-qc-nextdue-reset]');
    assert.equal(getState().customers[0].nextDueDateOverride, '', 'Reset to auto must clear the override');
    assert.ok(!getEl('quickCollectReceiptCard').innerHTML.includes('data-qc-nextdue-input'), 'the editor closes after Reset');
    assert.ok(toasts.some((t) => String(t.msg).includes('reset to automatic')), 'reset toast fires');
  });
});

test('undo (D8): after a Date/Method correction the 5s undo still deletes the recorded payment — no resurrection, no duplicate', async () => {
  await withController(stateWithCustomer(), async ({ controller, getEl, getState }) => {
    controller.open('seed-001');
    const recorded = await recordPayment(getEl, getState);
    const paymentId = recorded.id;
    const sequence = recorded.receiptSequence;
    // Correct the payment on the card first.
    await clickHook(getEl, '[data-qc-edit-datemethod]');
    await inputHook(getEl, '[data-qc-datemethod-date]', daysFromToday(-5));
    await changeHook(getEl, '[data-qc-datemethod-method]', 'Easypaisa');
    // Batch26 QC1: Cash-to-digital must name its TID before saving.
    await inputHook(getEl, '[data-qc-datemethod-txn]', 'EP-TEST-001');
    await clickHook(getEl, '[data-qc-datemethod-save]');
    const corrected = getState().customers[0].bills.find((b) => b.month === MONTH)?.payments?.find((p) => p.id === paymentId);
    assert.equal(corrected.date, daysFromToday(-5), 'precondition: the correction landed');
    assert.equal(corrected.method, 'Easypaisa', 'precondition: the method changed');
    assert.equal(corrected.receiptSequence, sequence, 'precondition: the sequence carried over');
    // Now undo — the delete keys on paymentId, not on the old
    // date/method, so the corrected payment must go, exactly once.
    await getEl('quickCollectUndoBtn').click();
    const payments = getState().customers[0].bills.find((b) => b.month === MONTH)?.payments ?? [];
    assert.equal(payments.length, 0, 'undo must delete the recorded payment');
    assert.ok(!payments.some((p) => p.id === paymentId), 'no resurrection of the pre-correction state');
    assert.ok(!payments.some((p) => p.receiptSequence === sequence), 'no duplicate receipt survives');
  });
});

test('draft: a Date/Method correction refreshes the share draft with the new date + method', async () => {
  // The snapshot spread-update keeps the draft in step: the draft is
  // rebuilt from activeReceipt on every card re-render (Plan 443), so
  // a stale snapshot would leave the OLD date/method in the draft.
  await withController(stateWithCustomer(), async ({ controller, getEl, getState }) => {
    controller.open('seed-001');
    await recordPayment(getEl, getState);
    const before = getEl('rsdReceiptShareDraft').innerHTML;
    assert.ok(before.includes('Cash'), 'precondition: the draft carries the recorded method');
    const newDate = daysFromToday(-5);
    await clickHook(getEl, '[data-qc-edit-datemethod]');
    await inputHook(getEl, '[data-qc-datemethod-date]', newDate);
    await changeHook(getEl, '[data-qc-datemethod-method]', 'Easypaisa');
    // Batch26 QC1: Cash-to-digital must name its TID before saving.
    await inputHook(getEl, '[data-qc-datemethod-txn]', 'EP-TEST-001');
    await clickHook(getEl, '[data-qc-datemethod-save]');
    const after = getEl('rsdReceiptShareDraft').innerHTML;
    assert.ok(after.includes('Easypaisa'), 'the draft must carry the corrected method');
    const [y, m, d] = newDate.split('-');
    assert.ok(after.includes(`${d}/${m}/${y}`), 'the draft must carry the corrected date');
    assert.ok(!after.includes('Cash'), 'the draft must no longer carry the old method');
  });
});
