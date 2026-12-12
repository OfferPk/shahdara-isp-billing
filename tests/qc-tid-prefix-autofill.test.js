// TID prefix auto-fill + live 11-digit indicator — the Quick Collect
// form pre-fills the first 7 digits of the most recent saved TID
// for the same wallet method (Easypaisa / JazzCash), so the operator
// types only the last 4. The lookup is GLOBAL per method (the TID
// sequence belongs to the wallet, not the customer); the prefix is
// tracked per leg, never locked, and never counts as a TID at save
// time. The live indicator is red while incomplete, green at exactly
// 11, neutral otherwise — Easypaisa / JazzCash only.
// C tests assert the FIXED state (they FAIL on the base, PASS with
// the fix) — except C10, a no-prefix stability case that passes on
// base too (nothing ever pre-fills there). S tests are stability
// (PASS on base AND with the fix).
// U tests are unit tests for the lookup module (no controller).
// Harness: the Plan 537/625 mock DOM + controller harness (mock
// elements behind getElementById, method switch via the select's
// change event, submit + Plan 382 confirm), with two additions this
// feature needs — a Set-backed classList (the indicator classes are
// asserted, the stock harness's classList is a no-op stub) and a
// setSelectionRange recorder (the caret lands after the prefix).
// Synthetic data only — no real customer names, no realistic phone
// numbers, pattern-fake TIDs only (the 12345678901 family). This file
// is NOT a pinning file: it contains no parity literals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const {
  createInitialState, updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth, calculatePaymentAllocations
} = await import(pathToFileURL(join(root, 'core.js')).href);
const { getPakistanLocalDate, setupQuickCollectModal } = await import(pathToFileURL(join(root, 'nav-quick-collect.js')).href);
const { tidPrefixForMethod, lastTidForMethod } = await import(pathToFileURL(join(root, 'tid-prefix.js')).href);

const MONTH = getPakistanLocalDate(new Date()).slice(0, 7);
const EASY_TID = '12345678901';
const EASY_PREFIX = '1234567';
const EASY_TID_2 = '12345678902';
const JAZZ_TID = '23456789012';
const JAZZ_PREFIX = '2345678';
const TWELVE_DIGIT_TID = '123456789012';
const RAAST_TID = 'RAAST-88776655';
const SENDER = 'Test Sender';
const DIGITS = '3310';

function tidState(now) {
  let state = createInitialState(['Tid Tester One', 'Tid Tester Two']);
  for (const id of ['seed-001', 'seed-002']) {
    state = updateCustomerProfile(state, id, {
      packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 3000
    }, now);
  }
  state = generateMonthlyBillsThroughCurrentMonth(state, now);
  return state;
}

const paymentsOf = (state, customerId, month) =>
  state.customers.find((c) => c.id === customerId)?.bills.find((b) => b.month === month)?.payments ?? [];

const balanceDueCents = (state, customerId, month) =>
  calculatePaymentAllocations(state).forMonth(customerId, month)?.balanceDueCents;

/** Plan 537's mock DOM + controller harness. The one-screen step's
 *  querySelector delegates `#id` lookups to the same registry, so
 *  the one-screen save button and its fields are drivable too. The
 *  form has NO requestSubmit here, exactly like the sender harness:
 *  defining it would make the confirm click post the payment, and
 *  submitAndConfirm's second dispatch would re-enter the handler
 *  (a post-save TypeError, toasted by the Plan 618 catch). The one
 *  test that needs it (C14, the one-screen path) defines it locally. */
function mockDom() {
  const registry = new Map();
  const createMockElement = (id, tag = 'div') => {
    const listeners = {};
    const attrs = {};
    const classes = new Set();
    const el = {
      id, tagName: tag.toUpperCase(), textContent: '', value: '',
      style: {}, hidden: false, disabled: false, checked: false, options: [], children: [],
      selectionStart: null, selectionEnd: null,
      classList: {
        toggle: (c, force) => {
          if (force === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); }
          else if (force) classes.add(c); else classes.delete(c);
        },
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c)
      },
      getAttribute: (n) => attrs[n] ?? null,
      setAttribute: (n, v) => { attrs[n] = v; },
      removeAttribute: (n) => { delete attrs[n]; },
      addEventListener: (type, h) => { (listeners[type] = listeners[type] || []).push(h); },
      dispatch: async (type, evt = {}) => { for (const h of (listeners[type] || [])) await h({ type, target: el, preventDefault: () => {}, ...evt }); },
      dispatchEvent: (evt) => el.dispatch(evt.type, evt),
      click: async () => el.dispatch('click'),
      closest: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild: (child) => { el.children.push(child); return child; },
      removeChild: () => {},
      focus: () => {},
      select: () => {},
      showModal: () => { el.opened = true; el.open = true; },
      close: () => { el.open = false; },
      opened: false,
      open: false
    };
    el.setSelectionRange = (start, end) => { el.selectionStart = start; el.selectionEnd = end; };
    let html = '';
    Object.defineProperty(el, 'innerHTML', {
      get: () => html,
      set: (v) => { html = String(v ?? ''); if (html === '') el.children.length = 0; }
    });
    return el;
  };
  const getEl = (id, tag) => {
    if (!registry.has(id)) registry.set(id, createMockElement(id, tag));
    return registry.get(id);
  };
  getEl('quickCollectModal', 'dialog');
  getEl('quickCollectDuplicateWarning').hidden = true;
  const form = getEl('quickCollectPaymentForm', 'form');
  form.dispatchEvent = (evt) => form.dispatch(evt.type, evt);
  const oneScreenStep = getEl('quickCollectStepOneScreen', 'div');
  oneScreenStep.querySelector = (sel) => {
    if (typeof sel === 'string' && sel.startsWith('#')) return getEl(sel.slice(1));
    return null;
  };
  const documentStub = {
    getElementById: (id) => getEl(id),
    querySelectorAll: () => [],
    createElement: (tag) => createMockElement('', tag),
    addEventListener: () => {},
    body: { appendChild() {}, removeChild() {} },
    activeElement: null
  };
  return { getEl, documentStub };
}

async function withController(state, fn) {
  const { getEl, documentStub } = mockDom();
  const origDocument = globalThis.document;
  globalThis.document = documentStub;
  try {
    let current = state;
    const toasts = [];
    const controller = setupQuickCollectModal({
      getState: () => current,
      onSaveState: (next) => { current = next; },
      onToast: (msg, opts) => toasts.push({ msg, opts }),
      onSelectCustomer: () => {},
      onEditCustomer: () => {}
    });
    await fn({ controller, getEl, toasts, getState: () => current });
  } finally {
    await new Promise((resolve) => setTimeout(resolve, 130));
    globalThis.document = origDocument;
  }
}

// Plan 382: the save confirmation summary is shown before the payment
// posts — a submit alone records nothing; the operator confirms the
// same figures, then the form posts.
async function submitAndConfirm(getEl, getState) {
  await getEl('quickCollectPaymentForm').dispatch('submit');
  await getEl('quickCollectConfirmSaveBtn').click();
  await getEl('quickCollectPaymentForm').dispatch('submit');
}

const errorToast = (toasts) => toasts.find((t) => t.opts?.type === 'error');

async function switchMethod(getEl, method) {
  getEl('quickCollectMethodSelect').value = method;
  await getEl('quickCollectMethodSelect').dispatch('change');
}

async function switchLeg2Method(getEl, method) {
  getEl('quickCollectSplitMethodSelect').value = method;
  await getEl('quickCollectSplitMethodSelect').dispatch('change');
}

// A payment after the dues are settled is an advance — the real
// operator ticks the Advance box for it, so the test does the same.
// The open pre-selects the next month as the advance target in the
// real browser (selected <option>); the mock holds no options, so
// the test sets the value explicitly — without it the confirm
// summary is null and the first submit posts at once.
async function tickAdvance(getEl) {
  getEl('quickCollectAdvanceCheckbox').checked = true;
  getEl('quickCollectAdvanceTargetMonth').value = '2027-01';
  await getEl('quickCollectAdvanceCheckbox').dispatch('change');
}

// Records one digital payment through the real form. The TID is set
// by direct assignment (the operator typing it), never by the prefix
// under test — the first record in a test has no prefix to overwrite,
// and later ones overwrite whatever prefix the open pre-filled.
async function recordPayment(controller, getEl, getState, { customer, method, tid, amount, date, advance = false }) {
  controller.open(customer);
  getEl('quickCollectAmountInput').value = amount;
  if (date) getEl('quickCollectDateInput').value = date;
  await switchMethod(getEl, method);
  getEl('quickCollectTransactionIdInput').value = tid;
  getEl('quickCollectSenderNameInput').value = SENDER;
  getEl('quickCollectSenderDigitsInput').value = DIGITS;
  if (advance) await tickAdvance(getEl);
  await submitAndConfirm(getEl, getState);
  const recorded = paymentsOf(getState(), customer, MONTH);
  assert.ok(recorded.length > 0, 'the payment recorded');
  return recorded[recorded.length - 1];
}

// Types a TID the way the operator does — setting the value and
// firing the input event, so the tracked prefix and the live
// indicator follow the keystrokes.
async function typeTid(getEl, tid, leg = 1) {
  const input = leg === 2 ? getEl('quickCollectSplitTransactionIdInput') : getEl('quickCollectTransactionIdInput');
  input.value = tid;
  await input.dispatch('input');
}

function tidClasses(getEl, leg = 1) {
  const input = leg === 2 ? getEl('quickCollectSplitTransactionIdInput') : getEl('quickCollectTransactionIdInput');
  return {
    incomplete: input.classList.contains('qc-tid-incomplete'),
    complete: input.classList.contains('qc-tid-complete')
  };
}

// Yesterday in YYYY-MM-DD, for dating the first payment a day
// earlier than the second: same-day payments tie-break by random
// UUID in the Plan 431 derivation, so two same-day payments make
// "last" non-deterministic in the test.
const yesterdayDate = () => getPakistanLocalDate(new Date(Date.now() - 24 * 60 * 60 * 1000));

// ---- Lookup module (U tests, no controller) ----

function payment(overrides) {
  return {
    method: 'Easypaisa', transactionId: EASY_TID, receiptSequence: 1,
    recordedAt: '2026-12-05T10:00:00', ...overrides
  };
}

function moduleState(lists) {
  return {
    customers: lists.map(({ customerId, payments }) => ({
      id: customerId, bills: [{ month: MONTH, payments }]
    }))
  };
}

test('U1: no customers, no payments — no prefix', () => {
  assert.equal(tidPrefixForMethod({ customers: [] }, 'Easypaisa'), '');
  assert.equal(tidPrefixForMethod(moduleState([{ customerId: 'seed-001', payments: [] }]), 'Easypaisa'), '');
  assert.equal(tidPrefixForMethod(null, 'Easypaisa'), '');
});

test('U2: the latest 11-digit TID for the method seeds its first 7', () => {
  const state = moduleState([{ customerId: 'seed-001', payments: [payment({})] }]);
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), EASY_PREFIX);
  assert.equal(lastTidForMethod(state, 'Easypaisa'), EASY_TID);
});

test('U3: a latest TID that is not exactly 11 digits seeds NO prefix (strict, no scan-back)', () => {
  const twelve = moduleState([{ customerId: 'seed-001', payments: [
    payment({ transactionId: EASY_TID, receiptSequence: 1 }),
    payment({ transactionId: TWELVE_DIGIT_TID, receiptSequence: 2 })
  ] }]);
  assert.equal(lastTidForMethod(twelve, 'Easypaisa'), TWELVE_DIGIT_TID, 'the lookup found the 12-digit TID');
  assert.equal(tidPrefixForMethod(twelve, 'Easypaisa'), '', 'the 11-digit rule refused it — no scan-back to the older one');

  const raast = moduleState([{ customerId: 'seed-001', payments: [
    payment({ transactionId: EASY_TID, receiptSequence: 1 }),
    payment({ method: 'Easypaisa', transactionId: RAAST_TID, receiptSequence: 2 })
  ] }]);
  assert.equal(tidPrefixForMethod(raast, 'Easypaisa'), '', 'a non-numeric latest TID seeds no prefix');
});

test('U4: a voided latest TID is skipped — the previous live one wins', () => {
  const state = moduleState([{ customerId: 'seed-001', payments: [
    payment({ transactionId: EASY_TID, receiptSequence: 1 }),
    payment({ transactionId: JAZZ_TID, receiptSequence: 2, voided: true })
  ] }]);
  assert.equal(lastTidForMethod(state, 'Easypaisa'), EASY_TID, 'the voided payment is excluded');
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), EASY_PREFIX);
});

test('U5: receiptSequence orders recency — never the date (backdatable)', () => {
  const state = moduleState([{ customerId: 'seed-001', payments: [
    payment({ transactionId: '11111111111', receiptSequence: 5, recordedAt: '2026-12-01T10:00:00', date: '2026-11-01' }),
    payment({ transactionId: '22222222222', receiptSequence: 3, recordedAt: '2026-12-05T10:00:00', date: '2026-12-05' })
  ] }]);
  assert.equal(lastTidForMethod(state, 'Easypaisa'), '11111111111', 'the higher sequence wins despite the earlier date');
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), '1111111');
});

test('U6: payments without a sequence fall back to recordedAt desc', () => {
  const state = moduleState([{ customerId: 'seed-001', payments: [
    payment({ transactionId: '11111111111', receiptSequence: undefined, recordedAt: '2026-12-01T10:00:00' }),
    payment({ transactionId: '22222222222', receiptSequence: undefined, recordedAt: '2026-12-05T10:00:00' })
  ] }]);
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), '2222222');
});

test('U7: the prefix is per-method — a JazzCash TID never seeds Easypaisa', () => {
  const state = moduleState([{ customerId: 'seed-001', payments: [
    payment({ transactionId: EASY_TID, receiptSequence: 1 }),
    payment({ method: 'JazzCash', transactionId: JAZZ_TID, receiptSequence: 2 })
  ] }]);
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), EASY_PREFIX);
  assert.equal(tidPrefixForMethod(state, 'JazzCash'), JAZZ_PREFIX);

  const jazzOnly = moduleState([{ customerId: 'seed-001', payments: [
    payment({ method: 'JazzCash', transactionId: JAZZ_TID, receiptSequence: 1 })
  ] }]);
  assert.equal(tidPrefixForMethod(jazzOnly, 'Easypaisa'), '', 'no Easypaisa TID anywhere — no Easypaisa prefix');
});

test('U8: separators normalize away — a spaced 11-digit TID still seeds', () => {
  const state = moduleState([{ customerId: 'seed-001', payments: [
    payment({ transactionId: '1234 5678 901', receiptSequence: 1 })
  ] }]);
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), EASY_PREFIX);
});

test('U9: a TID-less latest payment (override-recorded) is skipped', () => {
  const state = moduleState([{ customerId: 'seed-001', payments: [
    payment({ transactionId: EASY_TID, receiptSequence: 1 }),
    payment({ transactionId: '', receiptSequence: 2 })
  ] }]);
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), EASY_PREFIX);
});

// ---- Controller (C tests) ----

test('C1: opening the form pre-fills the first 7 of the last TID — red, caret after the prefix', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });
    assert.equal(balanceDueCents(getState(), 'seed-001', MONTH), 0, 'ledger: the Rs 3,000 dues are settled');

    controller.open('seed-001');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'the next open pre-fills the first 7');
    assert.deepEqual(tidClasses(getEl), { incomplete: true, complete: false }, 'the 7-digit prefix shows red until the last 4 are typed');
    assert.equal(getEl('quickCollectTransactionIdInput').selectionStart, 7, 'the caret lands after the prefix');
    assert.equal(getEl('quickCollectTransactionIdInput').selectionEnd, 7, 'the caret lands after the prefix');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C2: typing the last 4 flips the field green and the full TID saves', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-002', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    await switchMethod(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'precondition: the prefix is pre-filled');
    await typeTid(getEl, EASY_TID_2);
    assert.deepEqual(tidClasses(getEl), { incomplete: false, complete: true }, 'the completed 11-digit TID shows green');
    getEl('quickCollectAmountInput').value = '3000';
    await submitAndConfirm(getEl, getState);
    const recorded = paymentsOf(getState(), 'seed-001', MONTH);
    assert.equal(recorded.length, 1, 'the payment recorded');
    assert.equal(recorded[0].transactionId, EASY_TID_2, 'the full TID — prefix plus the typed last 4 — is what saved');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C3: a method change replaces an UNTOUCHED prefix with the new method\'s', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'JazzCash', tid: JAZZ_TID, amount: '1000', advance: true
    });

    controller.open('seed-001');
    assert.equal(getEl('quickCollectMethodSelect').value, 'JazzCash', 'precondition: the remembered method is JazzCash');
    assert.equal(getEl('quickCollectTransactionIdInput').value, JAZZ_PREFIX, 'precondition: the JazzCash prefix is pre-filled');
    await switchMethod(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'the untouched prefix is replaced by the new method\'s');
    assert.deepEqual(tidClasses(getEl), { incomplete: true, complete: false }, 'the replaced prefix is red again');
    await switchMethod(getEl, 'JazzCash');
    assert.equal(getEl('quickCollectTransactionIdInput').value, JAZZ_PREFIX, 'switching back restores the other method\'s prefix');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C4: a TYPED value survives a method change — the indicator still follows the new method', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    await typeTid(getEl, EASY_TID_2);
    assert.deepEqual(tidClasses(getEl), { incomplete: false, complete: true }, 'precondition: the typed full TID is green');
    await switchMethod(getEl, 'Raast');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_TID_2, 'the typed value is left alone by the method change');
    assert.deepEqual(tidClasses(getEl), { incomplete: false, complete: false }, 'Raast is neutral — a typed 11-digit TID is not green there');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C5: switching to Raast clears an UNTOUCHED prefix — it must never ride onto another method', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'precondition: the prefix is pre-filled');
    await switchMethod(getEl, 'Raast');
    assert.equal(getEl('quickCollectTransactionIdInput').value, '', 'the untouched prefix is cleared on leaving Easypaisa/JazzCash');
    assert.deepEqual(tidClasses(getEl), { incomplete: false, complete: false }, 'Raast is neutral');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C6: Cash clears the prefix (Plan 625) and switching back re-prefills it', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'precondition: the prefix is pre-filled');
    await switchMethod(getEl, 'Cash');
    assert.equal(getEl('quickCollectTransactionIdInput').value, '', 'leaving digital clears the prefix with the field');
    assert.deepEqual(tidClasses(getEl), { incomplete: false, complete: false }, 'Cash is neutral');
    await switchMethod(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'switching back re-prefills from the saved TID');
    assert.deepEqual(tidClasses(getEl), { incomplete: true, complete: false }, 'the re-filled prefix is red again');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C7: the prefix alone does NOT save (D4) — typing the last 4 unblocks it', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-002', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    await switchMethod(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'precondition: only the prefix is in the field');
    getEl('quickCollectAmountInput').value = '3000';
    await getEl('quickCollectPaymentForm').dispatch('submit');
    assert.deepEqual(paymentsOf(getState(), 'seed-001', MONTH), [], 'the prefix alone records nothing');
    assert.equal(getEl('quickCollectTransactionIdInput').getAttribute('aria-invalid'), 'true', 'the guard marks the field invalid, as for a missing TID');
    assert.equal(errorToast(toasts), undefined, 'the leg-1 guard is the inline error, not a toast');

    await typeTid(getEl, EASY_TID_2);
    await submitAndConfirm(getEl, getState);
    const recorded = paymentsOf(getState(), 'seed-001', MONTH);
    assert.equal(recorded.length, 1, 'completing the TID unblocks the save');
    assert.equal(recorded[0].transactionId, EASY_TID_2, 'the completed TID is what saved');
  });
});

test('C8: the leg-2 prefix alone does NOT save (D4) — completing leg 2 saves the split', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '1000', date: yesterdayDate()
    });
    assert.equal(balanceDueCents(getState(), 'seed-001', MONTH), 200000, 'precondition: Rs 2,000 still due');

    controller.open('seed-001');
    // Leg 1 is Cash: the method is remembered per customer, so after
    // the Easypaisa first payment the form could otherwise default
    // leg 1 to Easypaisa — digital with no TID — and the leg-1 TID
    // guard would refuse before the split checks run.
    getEl('quickCollectMethodSelect').value = 'Cash';
    await getEl('quickCollectMethodSelect').dispatch('change');
    getEl('quickCollectAmountInput').value = '600';
    const splitToggle = getEl('quickCollectSplitToggle');
    splitToggle.checked = true;
    await splitToggle.dispatch('change');
    getEl('quickCollectSplitAmountInput').value = '400';
    await switchLeg2Method(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectSplitTransactionIdInput').value, EASY_PREFIX, 'precondition: the leg-2 prefix is pre-filled');
    assert.deepEqual(tidClasses(getEl, 2), { incomplete: true, complete: false }, 'precondition: the leg-2 prefix is red');
    await getEl('quickCollectPaymentForm').dispatch('submit');
    assert.equal(paymentsOf(getState(), 'seed-001', MONTH).length, 1, 'the split with only a leg-2 prefix records nothing');
    assert.notEqual(errorToast(toasts), undefined, 'the leg-2 guard toasts the missing-TID error');

    await typeTid(getEl, EASY_TID_2, 2);
    assert.deepEqual(tidClasses(getEl, 2), { incomplete: false, complete: true }, 'the completed leg-2 TID is green');
    await submitAndConfirm(getEl, getState);
    const recorded = paymentsOf(getState(), 'seed-001', MONTH);
    assert.equal(recorded.length, 3, 'both split legs recorded');
    assert.ok(recorded.some((p) => p.transactionId === EASY_TID_2), 'the leg-2 payment carries the completed TID');
  });
});

test('C9: the lookup is GLOBAL per method — a TID saved for another customer prefixes this one', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-002', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    assert.equal(getEl('quickCollectMethodSelect').value, '', 'the remembered METHOD is per-customer — this customer has none');
    assert.equal(getEl('quickCollectTransactionIdInput').value, '', 'no method chosen — no prefix');
    await switchMethod(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'but the PREFIX is global — it came from the other customer\'s TID');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C10: with no saved TID the field stays empty and neutral; a 12-digit latest TID seeds nothing', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await switchMethod(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectTransactionIdInput').value, '', 'no saved TID — no prefix');
    assert.deepEqual(tidClasses(getEl), { incomplete: false, complete: false }, 'an empty field is neutral, not red');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });

  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: TWELVE_DIGIT_TID, amount: '3000', date: yesterdayDate()
    });
    controller.open('seed-001');
    assert.equal(getEl('quickCollectTransactionIdInput').value, '', 'the 12-digit latest TID seeds no prefix');
    assert.deepEqual(tidClasses(getEl), { incomplete: false, complete: false }, 'the empty field stays neutral');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C11: a voided latest TID is skipped in the form too', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: JAZZ_TID, amount: '1000', advance: true
    });
    // Void the latest payment directly: the void flow lives in the
    // Transactions screen, not QC — the state is the same object the
    // controller reads, so this is the voided record the lookup must
    // skip. (The JazzCash TID is used as the voided latest Easypaisa
    // value only as a distinct 11-digit number; the method on the
    // record is Easypaisa.)
    const latest = paymentsOf(getState(), 'seed-001', MONTH)
      .find((p) => p.transactionId === JAZZ_TID);
    assert.ok(latest, 'precondition: the second payment exists');
    latest.voided = true;

    controller.open('seed-001');
    await switchMethod(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'the voided latest TID is skipped — the previous live one seeds');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C12: the scanner wins over the prefix — the scanned full TID shows green', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'precondition: the prefix is pre-filled');
    assert.equal(typeof controller.prefillFromScan, 'function', 'the controller exposes prefillFromScan');
    controller.prefillFromScan({
      kind: 'payment', app: 'Easypaisa', amount: 3000, date: '2026-12-01', month: MONTH,
      senderName: SENDER, senderNumber: '', senderDigits: '', tid: EASY_TID_2,
      customerId: 'seed-001', customerName: 'Tid Tester One', screenshot: 'data:image/png;base64,aaaa'
    });
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_TID_2, 'the scanned full TID replaces the prefix');
    assert.deepEqual(tidClasses(getEl), { incomplete: false, complete: true }, 'the scanned 11-digit TID shows green');
    assert.deepEqual(paymentsOf(getState(), 'seed-001', MONTH).length, 1, 'the prefill records NO payment — the QC Save is the only write');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C13: a Back-to-pick draft that captured the prefix still blocks the save (tracked, not cleared)', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'precondition: the prefix is pre-filled');
    await getEl('quickCollectBackToPickBtn').click();
    controller.selectAndOpen('seed-001');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'the restored draft still holds the prefix');
    assert.deepEqual(tidClasses(getEl), { incomplete: true, complete: false }, 'the restored prefix is still red');
    getEl('quickCollectAmountInput').value = '3000';
    await getEl('quickCollectPaymentForm').dispatch('submit');
    assert.deepEqual(paymentsOf(getState(), 'seed-001', MONTH).length, 1, 'the restored prefix alone still records nothing');
    assert.equal(getEl('quickCollectTransactionIdInput').getAttribute('aria-invalid'), 'true', 'the guard still marks the field invalid');
  });
});

test('C14: the one-screen submit treats an untouched prefix as "no TID" — it switches to the form step', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-002', method: 'Easypaisa', tid: EASY_TID, amount: '3000', date: yesterdayDate()
    });

    // The prefix sits in the form's (hidden) TID field from this
    // opening; the one-screen never goes through the open, so the
    // field keeps it across the step switch.
    controller.open('seed-001');
    await switchMethod(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectTransactionIdInput').value, EASY_PREFIX, 'precondition: the prefix is in the form field');
    controller.openOneScreen();
    await new Promise((r) => setTimeout(r, 60));
    const customerSelect = getEl('qosOneScreenCustomer');
    customerSelect.value = 'seed-001';
    await customerSelect.dispatch('change');
    getEl('qosOneScreenMethod').value = 'Easypaisa';
    await getEl('qosOneScreenMethod').dispatch('change');
    getEl('qosOneScreenAmount').value = '3000';
    // The one-screen save calls the form's requestSubmit — the real
    // form has it; this harness does not (see the mockDom note), so
    // it is defined here, for this test only.
    getEl('quickCollectPaymentForm').requestSubmit = () => getEl('quickCollectPaymentForm').dispatch('submit');
    await getEl('qosOneScreenSaveBtn').click();
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(getEl('quickCollectStepForm').hidden, false, 'the one-screen submit switches to the form step for the missing TID');
    assert.equal(getEl('quickCollectStepOneScreen').hidden, true, 'the one screen is left behind');
    assert.deepEqual(paymentsOf(getState(), 'seed-001', MONTH), [], 'nothing recorded — the guard blocked the hidden-step submit');
    assert.equal(getEl('quickCollectTransactionIdInput').getAttribute('aria-invalid'), 'true', 'the guard\'s inline error is visible on the form step');
  });
});

test('S1: a Raast payment saves and reopens with no prefix — neutral always', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Raast', tid: RAAST_TID, amount: '3000', date: yesterdayDate()
    });
    controller.open('seed-001');
    assert.equal(getEl('quickCollectMethodSelect').value, 'Raast', 'precondition: the remembered method is Raast');
    assert.equal(getEl('quickCollectTransactionIdInput').value, '', 'a Raast TID never seeds a prefix');
    assert.deepEqual(tidClasses(getEl), { incomplete: false, complete: false }, 'Raast is neutral');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('S2: a Cash payment after an Easypaisa one records no TID — no prefix leaks into cash', async () => {
  await withController(tidState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    await recordPayment(controller, getEl, getState, {
      customer: 'seed-001', method: 'Easypaisa', tid: EASY_TID, amount: '1000', date: yesterdayDate()
    });
    assert.equal(balanceDueCents(getState(), 'seed-001', MONTH), 200000, 'precondition: Rs 2,000 still due');

    controller.open('seed-001');
    await switchMethod(getEl, 'Cash');
    assert.equal(getEl('quickCollectTransactionIdInput').value, '', 'precondition: the prefix is cleared on Cash');
    getEl('quickCollectAmountInput').value = '2000';
    await submitAndConfirm(getEl, getState);
    const recorded = paymentsOf(getState(), 'seed-001', MONTH);
    assert.equal(recorded.length, 2, 'both payments recorded');
    assert.ok(!recorded[1].transactionId, 'the cash payment carries no TID — the prefix never leaked into it');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

// Pin: the indicator classes MUST carry !important, and the
// failed-save red MUST win over them — the pre-existing dark rule
// `[data-theme="dark"] input { border-color: #28443b !important; }`
// flattens every dark input border, so a future cleanup that drops
// the !important would silently kill the indicator in dark mode
// (verified live in headless Chromium 158). The failed-save red is
// owned by the pre-existing ID rule in ui-feedback.css, not by a
// guard here: a (0,3,0) guard in styles.css would be dead code —
// the ID rule (1,1,0) already beats both indicator classes — so
// this pin reads that rule instead of a local one.
test('S3: the indicator classes carry !important and the failed-save red wins', () => {
  const css = readFileSync(join(root, 'styles.css'), 'utf8');
  const incomplete = css.match(/\.qc-txnid-input\.qc-tid-incomplete\s*\{[^}]*\}/);
  assert.ok(incomplete, 'the incomplete class exists');
  assert.match(incomplete[0], /var\(--ds-danger-strong\)\s*!important/, 'the incomplete border is the danger token, !important');
  const complete = css.match(/\.qc-txnid-input\.qc-tid-complete\s*\{[^}]*\}/);
  assert.ok(complete, 'the complete class exists');
  assert.match(complete[0], /var\(--ds-success\)\s*!important/, 'the complete border is the success token, !important');
  assert.doesNotMatch(css, /\.qc-txnid-input\.qc-tid-(in)?complete\[aria-invalid/, 'no dead aria-invalid guard in styles.css — the ID rule owns it');
  const feedback = readFileSync(join(root, 'ui-feedback.css'), 'utf8');
  const idRule = feedback.match(/#quickCollectTransactionIdInput\[aria-invalid="true"\]\s*\{[^}]*\}/);
  assert.ok(idRule, 'the pre-existing failed-save rule for this input exists in ui-feedback.css');
  assert.match(idRule[0], /var\(--ds-danger\)\s*!important/, 'the failed-save border is the ds-danger token (G31a, was a literal red), !important — it beats both indicator classes');
});
