// Collect-next-after-success — the collector records a payment, the
// success confirmation appears, the customer automatically moves to
// the collected list, and the NEXT pending customer is immediately
// accessible in the list — without changing the existing collection
// workflow.
//
// VERDICT (parent-verified, PARTLY COVERED): the move to the
// collected list ALREADY happened before this PR — renderRecentQuickPick
// rebuilds Recent on every renderList, and the just-collected customer
// drops out of the pending pool because the 'all-dues' filter skips
// totalDues <= 0. This PR only SURFACES the next customer: after the
// re-render, collectAnotherCustomer (QC) and the Field Mode 'next'
// action reset the scroll and bring the first pending card into view.
// Do not sell the existing move as new work.
//
// "Next" is the first entry of the RE-RENDERED pool under the current
// filter + mohalla filter + sort (dues DESC, number ASC) — NOT
// customer number + 1. A PARTIAL payment leaves the customer in the
// pool AND in Recent, so the "next" is then a different customer (the
// user's 2026-12-04 partial rule). With no pending customer left the
// empty state is the answer and there is no card to scroll to.
//
// Harness: the Plan 633 mock DOM + controller harness (mock elements
// behind getElementById, submit + Plan 382 confirm), extended so the
// mock can observe the new scroll/focus behaviour:
//   (a) the modal mock's querySelector returns cached mock buttons for
//       [data-qc-next-customer] / [data-qc-same-customer] /
//       [data-qc-empty-amount] (the base mock returns null, so the
//       wiring is skipped — the test installs these BEFORE
//       setupQuickCollectModal runs);
//   (b) the list container's querySelector('.qc-customer-card')
//       returns a cached mock card with a scrollIntoView recorder when
//       its stored innerHTML contains 'qc-customer-card', else null
//       (the empty state has no card);
//   (c) focus() calls are recorded per element (_focusCalls).
// The mock proves the code path (the reset assignments run, the card
// is scrolled into view, the search is focused, the pool order is
// right); the real-browser behaviour (the list actually returning to
// the top at 360px) is proven by the §4 probe re-run, not by this
// file. Synthetic data only — no real customer names, no realistic
// phone numbers (pattern-fake digits only). This file is NOT a
// pinning file: 0 parity literals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const {
  createInitialState, updateCustomerProfile, addCustomer,
  generateMonthlyBillsThroughCurrentMonth
} = await import(pathToFileURL(join(root, 'core.js')).href);
const { setupQuickCollectModal } = await import(pathToFileURL(join(root, 'nav-quick-collect.js')).href);

const OCT = '2026-10';
const nowOct = new Date('2026-10-05T12:00:00Z');
// Batch34: fixed December clock — new Date() saal badalte hi Jan bill
// jod deta tha aur full-dues prefill payment record nahi karta tha.
const nowDec = new Date('2026-12-15T12:00:00Z');

// Three customers, one October bill each, distinct dues + mohallas.
// A #1 Chamyaa 3,000 · B #2 Charyaa 2,000 · C #3 Chamyaa 1,000.
// The pool sort is dues DESC, number ASC — so the pool order is A, B, C.
//
// The bills are generated through the CURRENT month (December), the
// way the real app does at boot — so each customer carries Oct + Nov
// + Dec bills and the form prefills the FULL dues (A 9,000, B 6,000,
// C 3,000). A collect that pays only the October bill leaves Nov +
// Dec unpaid, so the customer stays in the pool: the save path itself
// generates the intervening bills through the current month, and the
// "pay in full" in these tests means paying the prefilled full dues.
function threeCustomerState() {
  let state = createInitialState(['Probe Alpha']);
  state = updateCustomerProfile(state, 'seed-001', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 3000, mohalla: 'Chamyaa'
  }, nowOct);
  state = addCustomer(state, 'Probe Beta', nowOct, { mohalla: 'Charyaa' });
  const betaId = state.customers.find((c) => c.name === 'Probe Beta').id;
  state = updateCustomerProfile(state, betaId, {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 2000
  }, nowOct);
  state = addCustomer(state, 'Probe Charlie', nowOct, { mohalla: 'Chamyaa' });
  const charlieId = state.customers.find((c) => c.name === 'Probe Charlie').id;
  state = updateCustomerProfile(state, charlieId, {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000
  }, nowOct);
  state = generateMonthlyBillsThroughCurrentMonth(state, nowOct);
  state = generateMonthlyBillsThroughCurrentMonth(state, nowDec);
  return state;
}

// The Plan 633 single-customer state (one October bill, 3,000 dues) —
// the last-pending case: after this customer pays in full, the pool
// is empty. Bills are generated through the current month, as in
// threeCustomerState, so the full dues are 9,000.
function oneCustomerState() {
  let state = createInitialState(['Probe Alpha']);
  state = updateCustomerProfile(state, 'seed-001', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 3000
  }, nowOct);
  state = generateMonthlyBillsThroughCurrentMonth(state, nowOct);
  state = generateMonthlyBillsThroughCurrentMonth(state, nowDec);
  return state;
}

const customerIdByName = (state, name) => state.customers.find((c) => c.name === name).id;
const paymentsOf = (state, customerId, month) =>
  state.customers.find((c) => c.id === customerId)?.bills.find((b) => b.month === month)?.payments ?? [];

/** Plan 633 mock DOM, as-is, plus the three collect-next extensions
 *  (a/b/c — see the file header). */
function mockDom() {
  const registry = new Map();
  const createMockElement = (id, tag = 'div') => {
    const listeners = {};
    const attrs = {};
    const el = {
      id, tagName: tag.toUpperCase(), textContent: '', value: '',
      style: {}, hidden: false, disabled: false, checked: false, options: [], children: [],
      dataset: {},
      _afterSiblings: [],
      _focusCalls: 0,
      classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
      getAttribute: (n) => attrs[n] ?? null,
      setAttribute: (n, v) => { attrs[n] = v; },
      removeAttribute: (n) => { delete attrs[n]; },
      addEventListener: (type, h) => { (listeners[type] = listeners[type] || []).push(h); },
      dispatch: async (type, evt = {}) => { for (const h of [...(listeners[type] || [])]) await h({ type, target: el, preventDefault: () => {}, ...evt }); },
      click: async () => el.dispatch('click'),
      closest: () => null,
      after: (node) => { el._afterSiblings.push(node); return el; },
      querySelector: (sel) => {
        if (String(sel || '').includes('quickCollectOverpaymentChoice')) {
          return el._pickedRadio && el._pickedRadio.checked ? el._pickedRadio : null;
        }
        if (String(sel || '').includes('data-qc-waive-late-fee')) {
          if (!el._waiverCheckbox) el._waiverCheckbox = createMockElement(`${id}-waiver-checkbox`, 'input');
          return el._waiverCheckbox;
        }
        if (String(sel || '').includes('qc-split-leg2-remaining-line')) {
          if (!el._splitLeg2RemainingLine) el._splitLeg2RemainingLine = createMockElement(`${id}-leg2-remaining`, 'p');
          return el._splitLeg2RemainingLine;
        }
        if (String(sel || '').includes('qc-split-total-line')) {
          if (!el._splitTotalLine) el._splitTotalLine = createMockElement(`${id}-split-total`, 'p');
          return el._splitTotalLine;
        }
        // (a) The success step's next-action row — Same Customer /
        // Next Customer / Empty amount — is wired through the modal's
        // querySelector at setup time, so the mock must answer with
        // cached mock buttons the test can click.
        if (String(sel || '').includes('data-qc-next-customer')) {
          if (!el._nextCustomerBtn) el._nextCustomerBtn = createMockElement(`${id}-next-customer`, 'button');
          return el._nextCustomerBtn;
        }
        if (String(sel || '').includes('data-qc-same-customer')) {
          if (!el._sameCustomerBtn) el._sameCustomerBtn = createMockElement(`${id}-same-customer`, 'button');
          return el._sameCustomerBtn;
        }
        if (String(sel || '').includes('data-qc-empty-amount')) {
          if (!el._emptyAmountBtn) el._emptyAmountBtn = createMockElement(`${id}-empty-amount`, 'button');
          return el._emptyAmountBtn;
        }
        return null;
      },
      querySelectorAll: () => [],
      appendChild: (child) => { el.children.push(child); return child; },
      removeChild: () => {},
      focus: () => { el._focusCalls++; },
      select: () => {},
      showModal: () => { el.opened = true; el.open = true; },
      close: () => { el.open = false; },
      opened: false,
      open: false
    };
    let html = '';
    Object.defineProperty(el, 'innerHTML', {
      get: () => html,
      set: (v) => { html = String(v ?? ''); el.children.length = 0; el._waiverCheckbox = undefined; }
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
  // (b) The pick list's first card: the picker cards live in the
  // container's innerHTML string (never in children), so the plain
  // mock querySelector cannot see them. Answer with a cached mock
  // card — carrying a scrollIntoView recorder — exactly when the
  // rendered list holds a card, and null for the empty state.
  const listEl = getEl('quickCollectCustomerList');
  listEl._scrollIntoViewCalls = [];
  listEl.querySelector = (sel) => {
    if (sel === '.qc-customer-card' && listEl.innerHTML.includes('qc-customer-card')) {
      if (!listEl._mockCard) {
        listEl._mockCard = createMockElement('mock-first-card');
        listEl._mockCard.scrollIntoView = (opts) => { listEl._scrollIntoViewCalls.push(opts); };
      }
      return listEl._mockCard;
    }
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
  // Batch34: save path bhi fixed December clock par — asal Jan clock
  // naya bill jod kar allocation badal deta tha.
  const RealDate = globalThis.Date;
  class FixedDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : ['2026-12-15T12:00:00Z'])); }
    static now() { return RealDate.parse('2026-12-15T12:00:00Z'); }
  }
  globalThis.Date = FixedDate;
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
    globalThis.Date = RealDate;
  }
}

// Plan 382: the save confirmation summary is shown before the payment
// posts — a submit alone records nothing; the operator confirms the
// same figures, then the form posts.
async function submitAndConfirm(getEl, getState, customerId) {
  await getEl('quickCollectPaymentForm').dispatch('submit');
  assert.deepEqual(paymentsOf(getState(), customerId, OCT), [],
    'Plan 382: the first submit shows the summary — nothing posts yet');
  await getEl('quickCollectConfirmSaveBtn').click();
  await getEl('quickCollectPaymentForm').dispatch('submit');
}

// Drive a real cash payment for one customer through to the success
// step. With no amount given the form's prefilled FULL dues are paid
// (the prefill is the total across the customer's unpaid months); an
// explicit amount pays exactly that much — a partial payment when it
// is less than the dues.
async function saveToSuccess({ controller, getEl, getState }, customerId, amount = null) {
  controller.selectAndOpen(customerId);
  const prefill = getEl('quickCollectAmountInput').value;
  const payAmount = amount === null ? prefill : String(amount);
  assert.ok(Number(payAmount) > 0, `precondition: a positive amount to pay — prefill was ${JSON.stringify(prefill)}`);
  getEl('quickCollectAmountInput').value = payAmount;
  getEl('quickCollectMethodSelect').value = 'Cash';
  await getEl('quickCollectMethodSelect').dispatch('change');
  await submitAndConfirm(getEl, getState, customerId);
  assert.equal(paymentsOf(getState(), customerId, OCT).length, 1,
    'precondition: the payment recorded');
  assert.equal(getEl('quickCollectStepSuccess').hidden, false, 'precondition: success step showing');
  assert.equal(getEl('quickCollectStepPick').hidden, true, 'precondition: picker hidden behind success');
  assert.equal(getEl('quickCollectModal').open, true, 'precondition: modal open on success');
}

// Let any pending focus timers (the 50ms open timer, the ~60ms submit
// timer) fire, then snapshot the search input's focus count — so the
// delta across the Next click is exactly collectAnotherCustomer's
// single focus call.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function clickNextCustomer(getEl) {
  const btn = getEl('quickCollectModal').querySelector('[data-qc-next-customer]');
  assert.ok(btn, 'precondition: the Next Customer button is wired');
  // The operator left the pick list scrolled deep before tapping the
  // customer — the reset must bring it back. (The mock stores the
  // scroll positions as plain properties; the real scroll behaviour
  // is proven by the probe re-run.)
  getEl('quickCollectModal').scrollTop = 1200;
  getEl('quickCollectCustomerList').scrollTop = 1200;
  await sleep(150);
  const focusBefore = getEl('quickCollectSearchInput')._focusCalls;
  await btn.click();
  return { focusBefore };
}

const listHtml = (getEl) => getEl('quickCollectCustomerList').innerHTML;
const recentHtml = (getEl) => getEl('rqpRecentQuickPick').innerHTML;
const scrollCalls = (getEl) => getEl('quickCollectCustomerList')._scrollIntoViewCalls;

test('C1 (D2): paying B in full, Next returns to the picker with A first — the first of the re-rendered pool, not number + 1', async () => {
  await withController(threeCustomerState(), async (h) => {
    const { controller, getEl, getState } = h;
    const betaId = customerIdByName(getState(), 'Probe Beta');
    controller.open();
    assert.ok(listHtml(getEl).includes('Probe Alpha'), 'precondition: A is in the pool');
    assert.ok(listHtml(getEl).includes('Probe Beta'), 'precondition: B is in the pool');
    assert.ok(listHtml(getEl).includes('Probe Charlie'), 'precondition: C is in the pool');
    assert.ok(listHtml(getEl).indexOf('Probe Alpha') < listHtml(getEl).indexOf('Probe Beta'),
      'precondition: the pool sorts dues DESC — A (3,000) before B (2,000)');
    await saveToSuccess(h, betaId);
    const { focusBefore } = await clickNextCustomer(getEl);
    assert.equal(getEl('quickCollectStepPick').hidden, false, 'back on the pick step');
    assert.equal(getEl('quickCollectStepSuccess').hidden, true, 'success step hidden');
    assert.equal(getEl('quickCollectModal').scrollTop, 0, 'the modal scroll is reset to the top');
    assert.equal(getEl('quickCollectCustomerList').scrollTop, 0, 'the list scroll is reset to the top');
    assert.deepEqual(scrollCalls(getEl), [{ block: 'nearest' }],
      'the first pending card is scrolled into view once');
    assert.equal(getEl('quickCollectSearchInput')._focusCalls, focusBefore + 1,
      'the search input is focused once by the loop');
    assert.equal(getEl('quickCollectSearchInput').value, '', 'the search is cleared by the loop');
    assert.ok(!listHtml(getEl).includes('Probe Beta'), 'B dropped out of the pending pool');
    assert.ok(listHtml(getEl).includes('Probe Alpha'), 'A is still pending');
    assert.ok(listHtml(getEl).includes('Probe Charlie'), 'C is still pending');
    assert.ok(listHtml(getEl).indexOf('Probe Alpha') < listHtml(getEl).indexOf('Probe Charlie'),
      'the next customer is A — the first of the re-rendered pool (dues DESC), not C (number + 1)');
    assert.ok(recentHtml(getEl).includes('Probe Beta'),
      'the move already existed: B is in the Recent collected list at once');
  });
});

test('C2 (D2 partial): a partial payment keeps the customer in the pool AND in Recent — the next is then a different customer', async () => {
  await withController(threeCustomerState(), async (h) => {
    const { controller, getEl, getState } = h;
    const alphaId = customerIdByName(getState(), 'Probe Alpha');
    controller.open();
    // 1,000 of the 9,000 dues — partial, never "settled in full".
    await saveToSuccess(h, alphaId, 1000);
    const { focusBefore } = await clickNextCustomer(getEl);
    assert.equal(getEl('quickCollectStepPick').hidden, false, 'back on the pick step');
    assert.deepEqual(scrollCalls(getEl), [{ block: 'nearest' }],
      'the first pending card is scrolled into view');
    assert.equal(getEl('quickCollectSearchInput')._focusCalls, focusBefore + 1,
      'the search input is focused once by the loop');
    assert.ok(listHtml(getEl).includes('Probe Alpha'),
      'partial stays partial: A (2,000 still due) stays in the pending pool');
    assert.ok(recentHtml(getEl).includes('Probe Alpha'),
      'and A appears in Recent at the same time');
    assert.ok(listHtml(getEl).includes('Probe Beta'), 'B is untouched by this payment');
  });
});

test('C3 (D2 last pending): paying the only pending customer, Next shows the empty state and scrolls to no card', async () => {
  await withController(oneCustomerState(), async (h) => {
    const { controller, getEl, getState } = h;
    const alphaId = customerIdByName(getState(), 'Probe Alpha');
    controller.open();
    await saveToSuccess(h, alphaId);
    const { focusBefore } = await clickNextCustomer(getEl);
    assert.equal(getEl('quickCollectStepPick').hidden, false, 'back on the pick step');
    assert.equal(getEl('quickCollectModal').scrollTop, 0, 'the modal scroll is reset to the top');
    assert.equal(getEl('quickCollectCustomerList').scrollTop, 0, 'the list scroll is reset to the top');
    assert.deepEqual(scrollCalls(getEl), [],
      'no card to scroll to — the scrollIntoView guard holds on the empty list');
    assert.equal(getEl('quickCollectSearchInput')._focusCalls, focusBefore + 1,
      'the search input is still focused once by the loop');
    assert.ok(listHtml(getEl).includes('Sab ka bill wusool ho gaya'),
      'the empty state IS the answer when nothing is pending');
    assert.ok(recentHtml(getEl).includes('Probe Alpha'), 'A moved to Recent');
  });
});

test('C4 (D5): the mohalla filter persists across the loop — Next shows the first row of THAT mohalla\'s pool', async () => {
  await withController(threeCustomerState(), async (h) => {
    const { controller, getEl, getState } = h;
    const charlieId = customerIdByName(getState(), 'Probe Charlie');
    controller.open();
    getEl('mhfMohallaFilter').value = 'Chamyaa';
    await getEl('mhfMohallaFilter').dispatch('change');
    assert.ok(listHtml(getEl).includes('Probe Alpha'), 'precondition: Chamyaa pool holds A');
    assert.ok(!listHtml(getEl).includes('Probe Beta'), 'precondition: Chamyaa pool hides B (Charyaa)');
    assert.ok(listHtml(getEl).includes('Probe Charlie'), 'precondition: Chamyaa pool holds C');
    await saveToSuccess(h, charlieId);
    const { focusBefore } = await clickNextCustomer(getEl);
    assert.equal(getEl('mhfMohallaFilter').value, 'Chamyaa',
      'the mohalla filter is NOT cleared by the loop');
    assert.equal(getEl('quickCollectSearchInput')._focusCalls, focusBefore + 1,
      'the search input is focused once by the loop');
    assert.ok(listHtml(getEl).includes('Probe Alpha'), 'next is A — the first row of the Chamyaa pool');
    assert.ok(!listHtml(getEl).includes('Probe Beta'), 'B (Charyaa) is still filtered out after Next');
    assert.ok(!listHtml(getEl).includes('Probe Charlie'), 'C dropped out of the pool (paid in full)');
    assert.ok(recentHtml(getEl).includes('Probe Charlie'), 'C moved to Recent');
  });
});

test('C5 (QC source): collectAnotherCustomer resets the modal + list scroll and brings the first pending card into view', () => {
  const qc = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  const fnAt = qc.indexOf('function collectAnotherCustomer()');
  assert.ok(fnAt > 0, 'collectAnotherCustomer found');
  const fn = qc.slice(fnAt, fnAt + 2500);
  assert.match(fn, /if \(modal\) modal\.scrollTop = 0;/);
  assert.match(fn, /if \(customerListContainer\) customerListContainer\.scrollTop = 0;/);
  assert.match(fn, /customerListContainer\?\.querySelector\('\.qc-customer-card'\)\?\.scrollIntoView\?\.\(\{ block: 'nearest' \}\)/);
  assert.match(fn, /searchInput\?\.focus\(\);/);
  assert.ok(fn.indexOf('renderList();') < fn.indexOf('modal.scrollTop'),
    'the scroll reset runs AFTER the re-render, so it sees the fresh pool');
  // The hook lives ONLY here — the success/receipt path is untouched.
  assert.doesNotMatch(fn, /showStep\('success'\)/);
});

test('C6 (FM source): the receipt-panel "next" action scrolls the window to the top and brings the first pending card into view; "back" does not', () => {
  const fm = readFileSync(join(root, 'field-mode.js'), 'utf8');
  const branchAt = fm.indexOf("else if (action === 'next' || action === 'back')");
  assert.ok(branchAt > 0, 'the shared next/back branch exists');
  const branch = fm.slice(branchAt, branchAt + 2200);
  assert.match(branch, /resetSelection\(\);/);
  assert.match(branch, /render\(\);/);
  // The scroll is next-only: it sits inside an `action === 'next'` guard.
  assert.match(branch, /if \(action === 'next'\) \{[\s\S]*?window\.scrollTo\(0, 0\)/);
  assert.match(branch, /listEl\?\.querySelector\('\.field-mode-customer-btn'\)\?\.scrollIntoView\?\.\(\{ block: 'nearest' \}\)/);
  assert.equal((branch.match(/window\.scrollTo\(0, 0\)/g) || []).length, 1,
    'exactly one scrollTo in the branch — "back" keeps the old behaviour');
});
