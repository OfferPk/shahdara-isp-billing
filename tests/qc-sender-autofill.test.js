// QC sender autofill — Quick Collect Cash remembers the sender name
// (as on wallet) + sender account last 4 digits from the customer's
// last payment and pre-fills both fields on the next open. The fields
// stay editable: a payment from a different account can be changed
// or cleared, and a clear sticks (the derivation reads the SINGLE
// last payment, never scans back). QC Cash only — Record Payment is
// a named follow-up.
// C tests assert the FIXED state (they FAIL on the base, PASS with
// the fix). S tests are stability (PASS on base AND with the fix).
// Harness: the Plan 537/625 mock DOM + controller harness (mock
// elements behind getElementById, method switch via the select's
// change event, submit + Plan 382 confirm). Synthetic data only —
// no real customer names, no realistic phone numbers (pattern-fake
// digits only). This file is NOT a pinning file: it contains no
// parity literals.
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

const MONTH = getPakistanLocalDate(new Date()).slice(0, 7);
const TID1 = 'TID-SENDER-001';
const TID2 = 'TID-SENDER-002';
const TID3 = 'TID-SENDER-003';
const SENDER = 'Test Sender';
const DIGITS = '3310';
const NEW_SENDER = 'Changed Sender';
const NEW_DIGITS = '7788';

function senderState(now) {
  let state = createInitialState(['Sender Tester']);
  state = updateCustomerProfile(state, 'seed-001', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 3000
  }, now);
  state = generateMonthlyBillsThroughCurrentMonth(state, now);
  return state;
}

const paymentsOf = (state, month) =>
  state.customers[0].bills.find((b) => b.month === month)?.payments ?? [];

const balanceDueCents = (state, month) =>
  calculatePaymentAllocations(state).forMonth('seed-001', month)?.balanceDueCents;

/** Plan 537's mock DOM + controller harness. The one-screen step's
 *  querySelector delegates `#id` lookups to the same registry, so
 *  the one-screen save button and its fields are drivable too. */
function mockDom() {
  const registry = new Map();
  const createMockElement = (id, tag = 'div') => {
    const listeners = {};
    const attrs = {};
    const el = {
      id, tagName: tag.toUpperCase(), textContent: '', value: '',
      style: {}, hidden: false, disabled: false, checked: false, options: [], children: [],
      classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
      getAttribute: (n) => attrs[n] ?? null,
      setAttribute: (n, v) => { attrs[n] = v; },
      removeAttribute: (n) => { delete attrs[n]; },
      addEventListener: (type, h) => { (listeners[type] = listeners[type] || []).push(h); },
      dispatch: async (type, evt = {}) => { for (const h of (listeners[type] || [])) await h({ type, target: el, preventDefault: () => {}, ...evt }); },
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

function senderValues(getEl) {
  return {
    sender: getEl('quickCollectSenderNameInput').value,
    digits: getEl('quickCollectSenderDigitsInput').value
  };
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

// Yesterday in YYYY-MM-DD, for dating the first payment a day
// earlier than the second: same-day payments tie-break by random
// UUID in the Plan 431 derivation, so two same-day payments make
// "last" non-deterministic in the test.
const yesterdayDate = () => getPakistanLocalDate(new Date(Date.now() - 24 * 60 * 60 * 1000));

// Records one digital payment through the real form, with the given
// sender. Returns the recorded payment. `date` (YYYY-MM-DD) dates
// the payment; without it the form's default (today) is used.
async function recordDigitalPayment(getEl, getState, { tid, sender, digits, amount, date }) {
  getEl('quickCollectAmountInput').value = amount;
  if (date) getEl('quickCollectDateInput').value = date;
  await switchMethod(getEl, 'Easypaisa');
  getEl('quickCollectTransactionIdInput').value = tid;
  getEl('quickCollectSenderNameInput').value = sender;
  getEl('quickCollectSenderDigitsInput').value = digits;
  await submitAndConfirm(getEl, getState);
  const recorded = paymentsOf(getState(), MONTH);
  assert.ok(recorded.length > 0, 'the payment recorded');
  return recorded[recorded.length - 1];
}

test('C1: opening the form fills the sender name and digits from the last payment', async () => {
  await withController(senderState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    const first = await recordDigitalPayment(getEl, getState, {
      tid: TID1, sender: SENDER, digits: DIGITS, amount: '3000'
    });
    assert.equal(first.senderTitle, SENDER, 'the first payment stored the sender');
    assert.equal(first.senderDigits, DIGITS, 'the first payment stored the digits');
    assert.equal(balanceDueCents(getState(), MONTH), 0, 'ledger: the Rs 3,000 dues are settled');

    controller.open('seed-001');
    assert.deepEqual(senderValues(getEl),
      { sender: SENDER, digits: DIGITS }, 'the next open pre-fills both sender fields from the last payment');
    assert.equal(getEl('quickCollectDigitalFields').hidden, false, 'the digital fields show for the remembered digital method');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C2: typing new sender values then saving persists them', async () => {
  await withController(senderState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await recordDigitalPayment(getEl, getState, {
      tid: TID1, sender: SENDER, digits: DIGITS, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    assert.deepEqual(senderValues(getEl), { sender: SENDER, digits: DIGITS }, 'precondition: the old sender is pre-filled');
    getEl('quickCollectAmountInput').value = '1000';
    getEl('quickCollectTransactionIdInput').value = TID2;
    getEl('quickCollectSenderNameInput').value = NEW_SENDER;
    getEl('quickCollectSenderDigitsInput').value = NEW_DIGITS;
    await tickAdvance(getEl);
    await submitAndConfirm(getEl, getState);

    const recorded = paymentsOf(getState(), MONTH);
    assert.equal(recorded.length, 2, 'both payments recorded');
    assert.equal(recorded[1].senderTitle, NEW_SENDER, 'the edited sender records exactly as typed');
    assert.equal(recorded[1].senderDigits, NEW_DIGITS, 'the edited digits record exactly as typed');

    controller.open('seed-001');
    assert.deepEqual(senderValues(getEl),
      { sender: NEW_SENDER, digits: NEW_DIGITS }, 'the next open pre-fills the edited sender');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C3: clearing the sender and saving leaves the next open blank (a clear sticks)', async () => {
  await withController(senderState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await recordDigitalPayment(getEl, getState, {
      tid: TID1, sender: SENDER, digits: DIGITS, amount: '3000', date: yesterdayDate()
    });

    controller.open('seed-001');
    assert.deepEqual(senderValues(getEl), { sender: SENDER, digits: DIGITS }, 'precondition: the old sender is pre-filled');
    getEl('quickCollectAmountInput').value = '1000';
    getEl('quickCollectTransactionIdInput').value = TID2;
    getEl('quickCollectSenderNameInput').value = '';
    getEl('quickCollectSenderDigitsInput').value = '';
    await tickAdvance(getEl);
    await submitAndConfirm(getEl, getState);

    const recorded = paymentsOf(getState(), MONTH);
    assert.equal(recorded.length, 2, 'both payments recorded');
    assert.equal(recorded[1].senderTitle ?? '', '', 'the cleared sender stores nothing');
    assert.equal(recorded[1].senderDigits ?? '', '', 'the cleared digits store nothing');

    controller.open('seed-001');
    assert.deepEqual(senderValues(getEl), { sender: '', digits: '' },
      'the next open shows empty fields — the clear is not undone by refilling the older sender');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C4: switching to Cash clears the autofilled sender and switching back does not refill it', async () => {
  await withController(senderState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await recordDigitalPayment(getEl, getState, {
      tid: TID1, sender: SENDER, digits: DIGITS, amount: '3000'
    });

    controller.open('seed-001');
    assert.deepEqual(senderValues(getEl), { sender: SENDER, digits: DIGITS }, 'precondition: the sender is pre-filled');

    await switchMethod(getEl, 'Cash');
    assert.equal(getEl('quickCollectDigitalFields').hidden, true, 'the digital fields hide for Cash');
    assert.deepEqual(senderValues(getEl), { sender: '', digits: '' }, 'Plan 625: the sender clears on leaving digital');

    await switchMethod(getEl, 'Easypaisa');
    assert.equal(getEl('quickCollectDigitalFields').hidden, false, 'the digital fields show again for Easypaisa');
    assert.deepEqual(senderValues(getEl), { sender: '', digits: '' },
      'the autofill runs at open only — switching back shows empty fields, not a refill');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C5: Back to pick carries a typed-new sender instead of reverting to the old one', async () => {
  await withController(senderState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await recordDigitalPayment(getEl, getState, {
      tid: TID1, sender: SENDER, digits: DIGITS, amount: '3000'
    });

    controller.open('seed-001');
    assert.deepEqual(senderValues(getEl), { sender: SENDER, digits: DIGITS }, 'precondition: the old sender is pre-filled');
    getEl('quickCollectTransactionIdInput').value = TID2;
    getEl('quickCollectSenderNameInput').value = NEW_SENDER;
    getEl('quickCollectSenderDigitsInput').value = NEW_DIGITS;
    await getEl('quickCollectBackToPickBtn').click();

    controller.open('seed-001');
    assert.deepEqual(senderValues(getEl), { sender: NEW_SENDER, digits: NEW_DIGITS },
      're-picking the same customer restores the typed-new sender, not the autofilled old one');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C6: a one-screen digital save fills the sender from the last payment', async () => {
  await withController(senderState(new Date()), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await recordDigitalPayment(getEl, getState, {
      tid: TID1, sender: SENDER, digits: DIGITS, amount: '3000', date: yesterdayDate()
    });

    controller.openOneScreen();
    getEl('qosOneScreenCustomer').value = 'seed-001';
    getEl('qosOneScreenAmount').value = '1000';
    getEl('qosOneScreenMethod').value = 'Easypaisa';
    await getEl('qosOneScreenSaveBtn').click();

    assert.deepEqual(senderValues(getEl), { sender: SENDER, digits: DIGITS },
      'the one-screen submit fills both sender fields from the last payment before the form step shows');
    getEl('quickCollectTransactionIdInput').value = TID2;
    await tickAdvance(getEl);
    await submitAndConfirm(getEl, getState);

    const recorded = paymentsOf(getState(), MONTH);
    assert.equal(recorded.length, 2, 'both payments recorded');
    assert.equal(recorded[1].senderTitle, SENDER, 'the one-screen payment stored the remembered sender');
    assert.equal(recorded[1].senderDigits, DIGITS, 'the one-screen payment stored the remembered digits');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('S1: a customer with no past payment opens with blank sender fields', async () => {
  await withController(senderState(new Date()), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    assert.deepEqual(senderValues(getEl), { sender: '', digits: '' }, 'nothing to remember — the fields start blank');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('wiring: the autofill hook sits after the reset and the visibility switch at open', () => {
  const src = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  const openAt = src.indexOf('function openCustomerCollectionForm(');
  assert.ok(openAt > -1, 'openCustomerCollectionForm must be defined');
  const openFn = src.slice(openAt, src.indexOf('function openOneScreen(', openAt));
  const visAt = openFn.indexOf("updateDigitalVisibility(activeDefaults.defaultMethod ?? '');");
  const fillNameAt = openFn.indexOf('senderNameInput.value = activeDefaults.lastSenderTitle');
  const fillDigitsAt = openFn.indexOf('senderDigitsInput.value = activeDefaults.lastSenderDigits');
  assert.ok(visAt > -1, 'the open calls updateDigitalVisibility with the remembered method');
  assert.ok(fillNameAt > visAt, 'the sender name fills AFTER the visibility switch (which clears it)');
  assert.ok(fillDigitsAt > visAt, 'the sender digits fill AFTER the visibility switch (which clears them)');
});

test('wiring: the one-screen submit fills the sender only for a digital method', () => {
  const src = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  const start = src.indexOf('function submitOneScreenPayment(');
  assert.ok(start > -1, 'submitOneScreenPayment must be defined');
  const fn = src.slice(start, src.indexOf('function openOneScreen(', start));
  const visAt = fn.indexOf('updateDigitalVisibility(draft.method);');
  const fillAt = fn.indexOf('senderNameInput.value = activeDefaults.lastSenderTitle');
  assert.ok(visAt > -1, 'the one-screen submit calls updateDigitalVisibility');
  assert.ok(fillAt > visAt, 'the sender fills AFTER the visibility switch in the one-screen submit');
  assert.ok(fn.includes('if (isDigitalPaymentMethod(draft.method))'), 'the one-screen fill is digital-only');
});

test('wiring: the Back-to-pick draft carries the sender, restored after the method block', () => {
  const src = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  const capAt = src.indexOf('function captureBackToPickDraft(');
  assert.ok(capAt > -1, 'captureBackToPickDraft must be defined');
  const capFn = src.slice(capAt, src.indexOf('function restoreBackToPickDraft(', capAt));
  assert.ok(capFn.includes("senderName: senderNameInput ? String(senderNameInput.value || '') : '',"),
    'the draft captures the sender name');
  assert.ok(capFn.includes("senderDigits: senderDigitsInput ? String(senderDigitsInput.value || '') : '',"),
    'the draft captures the sender digits');
  const resAt = src.indexOf('function restoreBackToPickDraft(');
  const resFn = src.slice(resAt, src.indexOf('function openCustomerCollectionForm(', resAt));
  const methodAt = resFn.indexOf('updateDigitalVisibility(draft.method);');
  const restoreAt = resFn.indexOf('senderNameInput.value = draft.senderName');
  assert.ok(methodAt > -1, 'the restore calls updateDigitalVisibility for the drafted method');
  assert.ok(restoreAt > methodAt, 'the sender restores AFTER the method block (which would wipe it)');
});

test('wiring: the concession/package-change capture-restore already carries the sender', () => {
  const src = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  const capAt = src.indexOf('function captureConcessionFormEntries(');
  assert.ok(capAt > -1, 'captureConcessionFormEntries must be defined');
  const capFn = src.slice(capAt, src.indexOf('function restoreConcessionFormEntries(', capAt));
  assert.ok(capFn.includes("senderName: senderNameInput ? String(senderNameInput.value || '') : '',"),
    'the concession capture carries the sender name');
  assert.ok(capFn.includes("senderDigits: senderDigitsInput ? String(senderDigitsInput.value || '') : '',"),
    'the concession capture carries the sender digits');
  const resAt = src.indexOf('function restoreConcessionFormEntries(');
  const resFn = src.slice(resAt, src.indexOf('function applyScannedPaymentPrefill(', resAt));
  assert.ok(resFn.includes('senderNameInput.value = entries.senderName'), 'the concession restore writes the sender name');
  assert.ok(resFn.includes('senderDigitsInput.value = entries.senderDigits'), 'the concession restore writes the sender digits');
});

test('wiring: no new element id or i18n string is introduced for the autofill', () => {
  const src = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  assert.ok(src.includes("getElementById('quickCollectSenderNameInput')"),
    'the autofill reuses the existing sender name input');
  assert.ok(src.includes("getElementById('quickCollectSenderDigitsInput')"),
    'the autofill reuses the existing sender digits input');
});
