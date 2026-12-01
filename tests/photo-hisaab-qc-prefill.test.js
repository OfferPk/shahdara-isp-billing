/**
 * photo-hisaab-qc-prefill.test.js - Photo se Hisaab advanced: the
 * scanned payment receipt fills the Quick Collect form.
 *
 * prefillFromScan re-opens the form for the receipt's customer and
 * fills amount / method / date / month / TID / sender fields +
 * screenshot proof. The QC Save is the ONLY write — this file
 * asserts no payment is recorded by the prefill itself.
 *
 * Harness: the Plan 626 mock DOM + controller harness shape from
 * collect-button-opens-sheet.test.js, with two additions the prefill
 * needs — dispatchEvent on mock elements (the prefill dispatches
 * 'input'/'change' so the amount words and month boxes refresh) and
 * <option> parsing in the innerHTML setter (the form rebuilds the
 * month select from monthsForHistory, and the prefill only sets a
 * month that is one of the options). Synthetic data only — no real
 * customer names, no realistic phone numbers (pattern-fake digits).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const {
  createInitialState, updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth
} = await import(pathToFileURL(join(root, 'core.js')).href);
const { getPakistanLocalDate, setupQuickCollectModal } = await import(pathToFileURL(join(root, 'nav-quick-collect.js')).href);

const MONTH = getPakistanLocalDate(new Date()).slice(0, 7);
const REF = new Date();

function collectState(now) {
  let state = createInitialState(['Collect Tester One', 'Collect Tester Two', 'Collect Tester Archived']);
  state = updateCustomerProfile(state, 'seed-001', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 3000
  }, now);
  state = updateCustomerProfile(state, 'seed-002', {
    packageSpeed: '5Mbps / 200GB', monthlySellingAmount: 2000
  }, now);
  state = updateCustomerProfile(state, 'seed-003', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 3000
  }, now);
  state = generateMonthlyBillsThroughCurrentMonth(state, now);
  return state;
}

const paymentsOf = (state, month) =>
  state.customers[0].bills.find((b) => b.month === month)?.payments ?? [];

/** Plan 626 mock DOM shape, plus dispatchEvent + option parsing. */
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
      dispatch: async (type, evt = {}) => { for (const h of [...(listeners[type] || [])]) await h({ type, target: el, preventDefault: () => {}, ...evt }); },
      dispatchEvent: (evt) => { void el.dispatch(evt.type, evt); return true; },
      click: async () => el.dispatch('click'),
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
      set: (v) => {
        html = String(v ?? '');
        el.children.length = 0;
        // The form rebuilds selects from HTML; the prefill reads the
        // month options, so parse them out of the markup.
        el.options = [...html.matchAll(/<option[^>]*value="([^"]*)"/g)].map(m => ({ value: m[1] }));
      }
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

async function withController(state, fn, extraOptions = {}) {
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
      onEditCustomer: () => {},
      ...extraOptions
    });
    await fn({ controller, getEl, toasts, getState: () => current });
  } finally {
    await new Promise((resolve) => setTimeout(resolve, 130));
    globalThis.document = origDocument;
  }
}

const SCAN_PREFILL = {
  kind: 'payment',
  app: 'Easypaisa',
  amount: 3000,
  date: '2026-12-01',
  month: MONTH,
  senderName: 'Collect Tester One',
  senderNumber: '',
  senderDigits: '',
  tid: 'TID-TEST-001',
  customerId: 'seed-001',
  customerName: 'Collect Tester One',
  screenshot: 'data:image/png;base64,aaaa'
};

test('prefillFromScan fills the form from the scanned receipt — and records nothing', async () => {
  await withController(collectState(REF), async ({ controller, getEl, getState, toasts }) => {
    assert.equal(typeof controller.prefillFromScan, 'function', 'the controller exposes prefillFromScan');
    controller.prefillFromScan(SCAN_PREFILL);
    assert.equal(getEl('quickCollectAmountInput').value, '3000', 'the scanned amount fills the amount');
    assert.equal(getEl('quickCollectMethodSelect').value, 'Easypaisa', 'the app becomes the method');
    assert.equal(getEl('quickCollectDateInput').value, '2026-12-01', 'the receipt date fills the date');
    assert.equal(getEl('quickCollectMonthSelect').value, MONTH, 'the receipt month fills the month');
    assert.equal(getEl('quickCollectTransactionIdInput').value, 'TID-TEST-001', 'the TID fills the transaction id');
    assert.equal(getEl('quickCollectSenderNameInput').value, 'Collect Tester One', 'the sender name fills');
    assert.equal(getEl('quickCollectSenderDigitsInput').value, '', 'no sender digits when the account was masked');
    assert.equal(getEl('quickCollectPaidByInput').value, 'Collect Tester One', 'paid-by is the sender name');
    assert.equal(getEl('quickCollectOverrideReasonInput').value, '', 'the override reason starts empty');
    assert.equal(getEl('quickCollectScreenshotPreview').src, SCAN_PREFILL.screenshot, 'the scanned photo rides as the screenshot proof');
    assert.equal(getEl('quickCollectScreenshotPreviewWrap').hidden, false, 'the proof preview shows');
    assert.equal(getEl('quickCollectPrefillLine').hidden, false, 'the scan note shows');
    assert.match(getEl('quickCollectPrefillLine').textContent, /Scanned from photo/, 'the note names the scan');
    assert.deepEqual(paymentsOf(getState(), MONTH), [], 'the prefill records NO payment — the QC Save is the only write');
    assert.ok(toasts.some((t) => String(t.msg).includes('Scanned receipt filled in')), 'the fill is toasted');
  });
});

test('prefillFromScan re-opens the form for the receipt customer, even when another customer is open', async () => {
  await withController(collectState(REF), async ({ controller, getEl }) => {
    controller.selectAndOpen('seed-001');
    assert.equal(getEl('quickCollectAmountInput').value, '3000', 'precondition: customer one is open');
    controller.prefillFromScan({ ...SCAN_PREFILL, customerId: 'seed-002', amount: 2000 });
    assert.match(getEl('quickCollectCustomerHeader').innerHTML, /Collect Tester Two/, 'the form re-opened for customer two');
    assert.equal(getEl('quickCollectAmountInput').value, '2000', 'the scanned amount follows the receipt, not the old form');
  });
});

test('prefillFromScan sets the month only when it is one of the select options', async () => {
  await withController(collectState(REF), async ({ controller, getEl }) => {
    controller.prefillFromScan(SCAN_PREFILL);
    const before = getEl('quickCollectMonthSelect').value;
    controller.prefillFromScan({ ...SCAN_PREFILL, month: '2020-01' });
    assert.equal(getEl('quickCollectMonthSelect').value, before, 'a month outside the history options is left alone, not forced');
  });
});

test('the form-step scan button calls onScanReceipt', async () => {
  const calls = [];
  await withController(collectState(REF), async ({ getEl }) => {
    await getEl('quickCollectScanReceiptBtn').click();
    assert.deepEqual(calls, ['scan'], 'the button opens the scanner');
  }, { onScanReceipt: () => calls.push('scan') });
});
