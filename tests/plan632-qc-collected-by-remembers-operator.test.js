/**
 * plan632-qc-collected-by-remembers-operator.test.js — Plan 632 of the
 * Plans 591–690 programme: Quick Collect "Collected by" remembers the
 * operator, not the last customer.
 *
 * The operator's case: after Plan 621's reset, the operator must
 * re-type their own name on every payment. The field's purpose is
 * "who collected this", and the answer is almost always the same
 * person. Plan 632 stores the last collector who saved a QC payment
 * in one device key (beside the last-used method key) and prefills
 * it on every fresh open; the Urdu note still resets to empty, and
 * the operator can still change the name per payment.
 *
 * Pins:
 *  - R1: after one payment by Saad, the next customer's form shows
 *    "Saad" in Collected-by and the Urdu note is empty.
 *  - R2: a fresh state with no prior payment opens with an empty
 *    Collected-by (the reset invents nothing).
 *  - B1: changing the name to Umair and saving sticks — the next
 *    customer's form shows "Umair".
 *  - B2: clearing the field and saving clears the memory — the next
 *    open is empty (a cleared save is a deliberate clear).
 *  - B3: typing without saving stores nothing.
 *  - B4: a package-change reopen keeps the TYPED collector, not the
 *    remembered one (same guard as the Plan 621 reset).
 *  - B5: a concession Apply (and the Remove after it) keeps the
 *    typed collector over the prefill (the restore runs after the
 *    reopen and wins).
 *  - U1: the saved payment carries the collector on the record, and
 *    the note reads it back ("Collected by Saad").
 *  - U2: rememberLastCollector stores the CLEANED name (trimmed,
 *    newlines stripped, capped) — never raw input.
 *  - U3: rememberLastCollector with an empty value clears the memory.
 *  - S1: the write lives in the QC submits only — never inside
 *    executeQuickCollection, so the profile form, Field Mode and the
 *    second-connection save cannot write or clear the key.
 *  - S2: a split submit remembers the operator too (both legs share
 *    the one form-level collector; no per-leg collector).
 *
 * Harness: the plan621 mock DOM + controller harness, with a
 * Map-backed mock localStorage (fresh per controller) so the
 * remembered-operator key actually persists across opens inside a
 * test, like real localStorage. Synthetic data only — no real
 * customer names, no realistic phone numbers.
 *
 * NOT a pinning file: it contains no parity literal in any form.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createInitialState, updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth
} from '../core.js';
import {
  getPakistanLocalDate, setupQuickCollectModal,
  readLastCollector, rememberLastCollector,
  QUICK_COLLECT_LAST_COLLECTOR_KEY
} from '../nav-quick-collect.js';
import { collectionNoteOf } from '../collection-place-note.js';
import { COMPLAINTS_KEY } from '../complaint-register.js';

const MONTH = getPakistanLocalDate(new Date()).slice(0, 7);
const COLLECTOR = 'Saad';
const NOTE = 'اگلے مہینے ادا کریں گے';

function plan632State() {
  const now = new Date();
  let state = createInitialState(['Plan632 Tester A', 'Plan632 Tester B']);
  for (const id of ['seed-001', 'seed-002']) {
    state = updateCustomerProfile(state, id, {
      packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000
    }, now);
  }
  state = generateMonthlyBillsThroughCurrentMonth(state, now);
  return state;
}

const paymentsOf = (state, customerId) =>
  state.customers.find((c) => c.id === customerId)?.bills.find((b) => b.month === MONTH)?.payments ?? [];

const billOf = (state, id = 'seed-001') =>
  state.customers.find((c) => c.id === id).bills.find((b) => b.month === MONTH);

/**
 * Plan 632 controller harness: the plan621 mock DOM + controller
 * harness (plan537 shape, plus the polish #13 package box and the
 * plan538 concession box), with the one difference that matters here
 * — the mock localStorage is Map-backed, so a key written at save
 * time is still there at the next open. The mock elements persist
 * across opens — exactly like the real page, where the form is one
 * set of inputs reused for every customer.
 */
function plan632Controller(initialState) {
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
      scrolledIntoView: false
    };
    let html = '';
    Object.defineProperty(el, 'innerHTML', {
      configurable: true,
      get: () => html,
      set: (v) => { html = String(v); if (html === '') el.children.length = 0; }
    });
    return el;
  };
  const getEl = (id, tag, className) => {
    if (!registry.has(id)) registry.set(id, createMockElement(id, tag, className));
    return registry.get(id);
  };
  getEl('quickCollectModal', 'dialog');
  getEl('quickCollectDuplicateWarning').hidden = true;
  const overpaymentBox = getEl('quickCollectOverpaymentChoice');
  const advanceRadio = createMockElement('', 'input', '');
  advanceRadio.name = 'quickCollectOverpaymentChoice';
  advanceRadio.value = 'advance';
  const creditRadio = createMockElement('', 'input', '');
  creditRadio.name = 'quickCollectOverpaymentChoice';
  creditRadio.value = 'credit';
  overpaymentBox.appendChild(advanceRadio);
  overpaymentBox.appendChild(creditRadio);
  const boxQuerySelector = overpaymentBox.querySelector;
  overpaymentBox.querySelector = (sel) => {
    if (sel === 'input[name="quickCollectOverpaymentChoice"]:checked') {
      return overpaymentBox.children.find((c) => c.checked) ?? null;
    }
    return boxQuerySelector(sel);
  };
  const form = getEl('quickCollectPaymentForm', 'form');
  form.dispatchEvent = (evt) => form.dispatch(evt.type, evt);
  // Polish #13 package box: the select + apply button the change
  // handler reads through the box's own querySelector.
  const pkgSelect = createMockElement('quickCollectPackageSelect', 'select');
  const pkgApply = createMockElement('', 'button');
  pkgApply.disabled = true;
  const packageBox = getEl('quickCollectPackageBox');
  packageBox.querySelector = (sel) =>
    sel === '#quickCollectPackageSelect' ? pkgSelect : sel === '[data-qc-change-package]' ? pkgApply : null;

  // Plan 538 concession box: innerHTML writes rebuild the button
  // mocks, exactly like the real DOM destroying the old nodes on
  // re-render.
  const concessionBox = getEl('quickCollectConcessionBox');
  let boxHtml = '';
  let applyBtn = createMockElement('', 'button');
  let removeBtn = createMockElement('', 'button');
  Object.defineProperty(concessionBox, 'innerHTML', {
    get: () => boxHtml,
    set: (v) => {
      boxHtml = String(v ?? '');
      applyBtn = createMockElement('', 'button');
      removeBtn = createMockElement('', 'button');
    }
  });
  concessionBox.querySelector = (sel) => {
    if (sel === '[data-qc-apply-concession]') return boxHtml.includes('data-qc-apply-concession') ? applyBtn : null;
    if (sel === '[data-qc-remove-concession]') return boxHtml.includes('data-qc-remove-concession') ? removeBtn : null;
    return null;
  };
  concessionBox.querySelectorAll = () => [];

  // Plan 538: one 72h outage complaint in the bill's month, so the
  // concession box renders an eligible suggestion (72h >= 12h
  // threshold; suggested = round((1,000 / 720) * 72) = 100).
  const complaint = {
    id: 'CMP-632', customerId: 'seed-001', customerName: 'Plan632 Tester A',
    zone: 'Shahdara Town', issueCategory: 'Fiber Cut',
    reportedAt: `${MONTH}-05T10:00`, resolvedAt: `${MONTH}-05T14:00`,
    downtimeHours: 72, downtimeManual: false, status: 'Resolved',
    resolutionNote: '', createdAt: ''
  };
  // Plan 632: the mock localStorage persists writes (Map-backed),
  // like the real API — the remembered-operator key must survive
  // from A's save to B's open inside one test. The complaint seed
  // still reads from COMPLAINTS_KEY. Each controller gets a fresh
  // store, so tests never leak an operator into each other.
  const localStore = new Map();
  const origLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => (key === COMPLAINTS_KEY ? JSON.stringify([complaint]) : (localStore.has(key) ? localStore.get(key) : null)),
    setItem: (key, value) => { localStore.set(key, String(value)); },
    removeItem: (key) => { localStore.delete(key); }
  };

  const origDocument = globalThis.document;
  globalThis.document = {
    getElementById: (id) => getEl(id),
    querySelectorAll: () => [],
    createElement: (tag) => createMockElement('', tag),
    addEventListener: () => {},
    body: { appendChild() {}, removeChild() {} },
    activeElement: null
  };
  let state = initialState;
  const toasts = [];
  const controller = setupQuickCollectModal({
    getState: () => state,
    onSaveState: (next) => { state = next; },
    onToast: (msg, opts) => toasts.push({ msg, opts }),
    onSelectCustomer: () => {},
    onEditCustomer: () => {}
  });
  return {
    getEl, pkgSelect, pkgApply, toasts, controller,
    applyBtn: () => concessionBox.querySelector('[data-qc-apply-concession]'),
    removeBtn: () => concessionBox.querySelector('[data-qc-remove-concession]'),
    get state() { return state; },
    get store() { return localStore; },
    async restore() {
      await new Promise((resolve) => setTimeout(resolve, 130));
      globalThis.document = origDocument;
      globalThis.localStorage = origLocalStorage;
    }
  };
}

/** Plan 382: submit shows the summary first; confirm, then submit again to post. */
async function submitAndConfirm(h) {
  // Batch26 QC: no silent Cash — the operator picks Cash explicitly.
  if (!h.getEl('quickCollectMethodSelect').value) { h.getEl('quickCollectMethodSelect').value = 'Cash'; await h.getEl('quickCollectMethodSelect').dispatch('change'); }
  const before = paymentsOf(h.state, 'seed-001').length + paymentsOf(h.state, 'seed-002').length;
  await h.getEl('quickCollectPaymentForm').dispatch('submit');
  assert.equal(paymentsOf(h.state, 'seed-001').length + paymentsOf(h.state, 'seed-002').length, before,
    'precondition: the first submit shows the summary — nothing posts yet');
  await h.getEl('quickCollectConfirmSaveBtn').click();
  await h.getEl('quickCollectPaymentForm').dispatch('submit');
}

test('R1: after one payment by Saad, the next customer\'s form shows Saad and the Urdu note is empty', async () => {
  const h = plan632Controller(plan632State());
  try {
    h.controller.open('seed-001');
    h.getEl('quickCollectCollectedByInput').value = COLLECTOR;
    h.getEl('quickCollectUrduNoteInput').value = NOTE;
    await submitAndConfirm(h);
    assert.equal(paymentsOf(h.state, 'seed-001').length, 1, 'precondition: A paid once');

    h.controller.open('seed-002');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, COLLECTOR,
      'B\'s form does not prefill the remembered operator');
    assert.equal(h.getEl('quickCollectUrduNoteInput').value, '',
      'the Urdu note carried over — only the operator is remembered');
  } finally { await h.restore(); }
});

test('R2: a fresh state with no prior payment opens with an empty Collected-by', async () => {
  const h = plan632Controller(plan632State());
  try {
    h.controller.open('seed-001');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, '', 'no collector invented');
    assert.equal(h.getEl('quickCollectUrduNoteInput').value, '', 'no note invented');
    h.controller.open('seed-002');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, '', 'still no collector invented');
    assert.equal(h.getEl('quickCollectUrduNoteInput').value, '', 'still no note invented');
  } finally { await h.restore(); }
});

test('B1: changing the name to Umair and saving sticks for the next payment', async () => {
  const h = plan632Controller(plan632State());
  try {
    h.controller.open('seed-001');
    h.getEl('quickCollectCollectedByInput').value = COLLECTOR;
    await submitAndConfirm(h);
    h.controller.open('seed-002');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, COLLECTOR,
      'precondition: B prefills Saad');

    h.getEl('quickCollectCollectedByInput').value = 'Umair';
    await submitAndConfirm(h);
    assert.equal(paymentsOf(h.state, 'seed-002')[0].collectedBy, 'Umair',
      'B recorded its own collector');
    h.controller.open('seed-001');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, 'Umair',
      'the next open still shows Saad — the changed name did not stick');
  } finally { await h.restore(); }
});

test('B2: clearing the field and saving clears the memory for the next open', async () => {
  const h = plan632Controller(plan632State());
  try {
    h.controller.open('seed-001');
    h.getEl('quickCollectCollectedByInput').value = COLLECTOR;
    await submitAndConfirm(h);
    h.controller.open('seed-002');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, COLLECTOR,
      'precondition: B prefills Saad');

    h.getEl('quickCollectCollectedByInput').value = '';
    await submitAndConfirm(h);
    h.controller.open('seed-001');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, '',
      'a cleared save left the old operator remembered');
  } finally { await h.restore(); }
});

test('B3: typing without saving stores nothing', async () => {
  const h = plan632Controller(plan632State());
  try {
    h.controller.open('seed-001');
    h.getEl('quickCollectCollectedByInput').value = COLLECTOR;
    h.controller.open('seed-002');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, '',
      'a typed-but-unsaved name leaked into the next open');
    assert.equal(h.store.get(QUICK_COLLECT_LAST_COLLECTOR_KEY), undefined,
      'the key was written without a save');
  } finally { await h.restore(); }
});

test('B4: a package-change reopen keeps the typed collector, not the remembered one', async () => {
  const h = plan632Controller(plan632State());
  try {
    h.controller.open('seed-001');
    h.getEl('quickCollectCollectedByInput').value = COLLECTOR;
    await submitAndConfirm(h);
    h.controller.open('seed-002');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, COLLECTOR,
      'precondition: B prefills Saad');

    // The operator changes the collector mid-payment, then changes
    // the package — the reopen must keep the typed name, not the
    // remembered one.
    h.getEl('quickCollectCollectedByInput').value = 'Umair';
    h.getEl('quickCollectUrduNoteInput').value = NOTE;
    h.pkgSelect.value = '5mbps-500gb';
    await h.pkgSelect.dispatch('change');
    await h.pkgApply.click();
    assert.equal(Number(billOf(h.state, 'seed-002').dueAmount), 2500,
      'precondition: bill repriced to the new package');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, 'Umair',
      'package change overwrote the typed collector with the remembered one');
    assert.equal(h.getEl('quickCollectUrduNoteInput').value, NOTE,
      'package change wiped the note mid-payment');
  } finally { await h.restore(); }
});

test('B5: a concession Apply (and the Remove after it) keeps the typed collector over the prefill', async () => {
  const h = plan632Controller(plan632State());
  try {
    // The remembered operator comes from a save on the OTHER
    // customer — seed-001's bill must stay outstanding, or no
    // concession is eligible and no Apply button renders.
    h.controller.open('seed-002');
    h.getEl('quickCollectCollectedByInput').value = COLLECTOR;
    await submitAndConfirm(h);
    h.controller.open('seed-001');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, COLLECTOR,
      'precondition: the reopen prefills Saad');
    assert.ok(h.applyBtn(), 'precondition: Apply button rendered for the eligible suggestion');
    // The operator changes the prefilled name before applying.
    h.getEl('quickCollectCollectedByInput').value = 'Umair';
    h.getEl('quickCollectUrduNoteInput').value = NOTE;
    await h.applyBtn().click();

    assert.equal(h.getEl('quickCollectCollectedByInput').value, 'Umair',
      'Apply overwrote the typed collector with the prefill');
    assert.equal(h.getEl('quickCollectUrduNoteInput').value, NOTE,
      'Apply wiped the note typed before it');
    assert.ok(h.removeBtn(), 'box now offers Remove for the applied concession');

    await h.removeBtn().click();
    assert.equal(h.getEl('quickCollectCollectedByInput').value, 'Umair',
      'Remove wiped the collector');
    assert.equal(h.getEl('quickCollectUrduNoteInput').value, NOTE,
      'Remove wiped the note');
  } finally { await h.restore(); }
});

test('U1: the saved payment carries the collector on the record, and the note reads it back', async () => {
  const h = plan632Controller(plan632State());
  try {
    h.controller.open('seed-001');
    h.getEl('quickCollectCollectedByInput').value = COLLECTOR;
    await submitAndConfirm(h);
    const paidA = paymentsOf(h.state, 'seed-001');
    assert.equal(paidA.length, 1, 'precondition: A paid once');
    assert.equal(paidA[0].collectedBy, COLLECTOR, 'the record lost the collector');
    assert.equal(collectionNoteOf(paidA[0])?.collectedBy, COLLECTOR,
      'the transaction note does not show the collector');
  } finally { await h.restore(); }
});

test('U2: rememberLastCollector stores the cleaned name — trimmed, newlines stripped, capped', () => {
  const store = new Map();
  const origLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); }
  };
  try {
    rememberLastCollector('  Saad\nKhan\r\n  ');
    assert.equal(readLastCollector(), 'Saad Khan',
      'newlines were stored raw instead of folded to spaces');
    assert.equal(store.get(QUICK_COLLECT_LAST_COLLECTOR_KEY), 'Saad Khan',
      'the stored value is not the cleaned name');
    rememberLastCollector('A'.repeat(120));
    assert.equal(readLastCollector().length, 100, 'a pasted long name was not capped');
    // Case is kept verbatim — folding is for ledger matching only.
    rememberLastCollector('sAAd');
    assert.equal(readLastCollector(), 'sAAd', 'the stored spelling was folded');
  } finally {
    globalThis.localStorage = origLocalStorage;
  }
});

test('U3: rememberLastCollector with an empty value clears the memory', () => {
  const store = new Map();
  const origLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); }
  };
  try {
    rememberLastCollector(COLLECTOR);
    assert.equal(readLastCollector(), COLLECTOR, 'precondition: Saad remembered');
    rememberLastCollector('   ');
    assert.equal(readLastCollector(), '', 'a cleared save left the old operator');
    assert.equal(store.get(QUICK_COLLECT_LAST_COLLECTOR_KEY), '', 'the key was removed instead of cleared');
  } finally {
    globalThis.localStorage = origLocalStorage;
  }
});

test('S1: the write lives in the QC submits only — never inside executeQuickCollection', () => {
  const src = readFileSync(new URL('../nav-quick-collect.js', import.meta.url), 'utf8');
  // Exactly two call sites (plus the definition): the single submit
  // and the split submit. A third call site would be a leak into
  // another surface.
  const calls = [...src.matchAll(/rememberLastCollector\(/g)];
  assert.equal(calls.length, 3, `expected the definition + 2 call sites, found ${calls.length}`);
  // executeQuickCollection is also called from the profile form and
  // Field Mode, which carry no collector field — a write inside it
  // would wipe the memory on every field-mode collect. The body
  // between it and the next top-level function must not mention the
  // writer at all.
  const start = src.indexOf('export function executeQuickCollection');
  const end = src.indexOf('export function setupQuickCollectModal', start);
  assert.ok(start >= 0 && end > start, 'executeQuickCollection / setupQuickCollectModal not found');
  const body = src.slice(start, end);
  assert.ok(!body.includes('rememberLastCollector('),
    'the collector write leaked into executeQuickCollection');
});

test('S2: a split submit remembers the operator too', async () => {
  const h = plan632Controller(plan632State());
  try {
    h.controller.open('seed-001');
    // Leg 1 half the dues + leg 2 half the dues = the full bill. The
    // legs must differ in method — a same-method split is refused —
    // so leg 2 rides Easypaisa with a pattern-fake TID.
    h.getEl('quickCollectAmountInput').value = '500';
    h.getEl('quickCollectSplitToggle').checked = true;
    h.getEl('quickCollectSplitAmountInput').value = '500';
    h.getEl('quickCollectSplitMethodSelect').value = 'Easypaisa';
    h.getEl('quickCollectSplitTransactionIdInput').value = '12345678901';
    h.getEl('quickCollectCollectedByInput').value = COLLECTOR;
    await submitAndConfirm(h);
    assert.equal(paymentsOf(h.state, 'seed-001').length, 2, 'precondition: the split recorded two legs');
    assert.equal(paymentsOf(h.state, 'seed-001')[0].collectedBy, COLLECTOR,
      'the split legs did not carry the collector');

    h.controller.open('seed-002');
    assert.equal(h.getEl('quickCollectCollectedByInput').value, COLLECTOR,
      'a split save did not remember the operator');
  } finally { await h.restore(); }
});
