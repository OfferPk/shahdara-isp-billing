// Plan 629 — Quick Collect amount field shows the bill it is paying.
//
// The QC amount field showed only the amount: the bill figure lived in
// the prefill subtitle, which hides whenever the sheet opens with an
// empty amount (Plan 490) or a carried-over amount (Polish #13) —
// exactly the opens where the operator types fresh — and no line
// anywhere said "PKR 0 remaining" when a payment covered the dues in
// full. This file asserts the form now carries one always-visible
// live line under the amount field — "Bill {month} (PKR {payable}) ·
// PKR {remaining} remaining" — reading the payable total (D1: the
// figure the amount defaults to), the combined tender on a split
// (D3, Sharafat 1), and hiding when no amount is typed, when the
// customer has no dues, and while Advance is ticked (D2).
//
// The subtitle keeps totalDues (pinned, Plan 376) — the two figures
// differ by the charge amount when charges exist. That standing
// mismatch is recorded, not fixed here (D1(a)); the C9 test pins it
// as the documented behaviour.
//
// This file is NOT a pinning file: 0 parity literals.
//
// Harness: the Plan 626/627/628 mock DOM + controller harness (mock
// elements behind getElementById, submit + Plan 382 confirm).
// Synthetic data only — no real customer names, no realistic phone
// numbers (pattern-fake digits only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const {
  createInitialState, updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth,
  addPayment
} = await import(pathToFileURL(join(root, 'core.js')).href);
const { setupQuickCollectModal } = await import(pathToFileURL(join(root, 'nav-quick-collect.js')).href);
const { underpaymentRemainingCents } = await import(pathToFileURL(join(root, 'underpayment-warning.js')).href);

const OCT = '2026-10';
const NOV = '2026-11';

// A customer whose oldest unpaid bill is October 2026: profile created
// 5 Oct 2026, bills generated through that date, so only the October
// bill exists and it is unpaid. The form opens on the real clock
// (December), so the target month is the earliest unpaid month: 2026-10.
function octUnpaidState() {
  const nowOct = new Date('2026-10-05T12:00:00Z');
  let state = createInitialState(['Plan629 Tester']);
  state = updateCustomerProfile(state, 'seed-001', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 3000
  }, nowOct);
  state = generateMonthlyBillsThroughCurrentMonth(state, nowOct);
  return state;
}

// The same customer with a manual baqaya entry of 500 on top of the
// 3,000 October bill: bill dues stay 3,000, the payable total is
// 3,500. The Plan 626 fixture shape (MBQ id, amount, date).
function baqayaState() {
  const state = octUnpaidState();
  state.customers[0].manualBaqaya = [{ id: 'MBQ-101', amount: 500, date: '2026-10-01' }];
  return state;
}

// The same customer with the October bill paid in full: no open bill,
// so the prefill subtitle hides — but the form still has a target
// month (the current month fallback) and an advance pre-ticked.
function fullyPaidState() {
  let state = octUnpaidState();
  const bill = state.customers[0].bills.find((b) => b.month === OCT);
  assert.ok(bill, 'precondition: the October bill exists');
  state = addPayment(state, 'seed-001', OCT, {
    date: '2026-10-20', amount: bill.dueAmount, method: 'Cash'
  }, new Date('2026-10-20T12:00:00Z'));
  return state;
}

const paymentsOf = (state, month) =>
  state.customers[0].bills.find((b) => b.month === month)?.payments ?? [];

/** Plan 626/627/628 mock DOM, as-is. The mock creates any id on demand, so
 *  the FIXED markup's new host (quickCollectRemainingLine) is readable
 *  through the same getEl — on the base it is never written to, so its
 *  text stays ''. */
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
        if (String(sel || '').includes('data-qc-waive-late-fee')) {
          if (!el._waiverCheckbox) el._waiverCheckbox = createMockElement(`${id}-waiver-checkbox`, 'input');
          return el._waiverCheckbox;
        }
        return null;
      },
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
  // Batch26 QC: no silent Cash — the operator picks Cash explicitly.
  if (!getEl('quickCollectMethodSelect').value) { getEl('quickCollectMethodSelect').value = 'Cash'; await getEl('quickCollectMethodSelect').dispatch('change'); }
  await getEl('quickCollectPaymentForm').dispatch('submit');
  assert.deepEqual(paymentsOf(getState(), OCT), [],
    'Plan 382: the first submit shows the summary — nothing posts yet');
  await getEl('quickCollectConfirmSaveBtn').click();
  await getEl('quickCollectPaymentForm').dispatch('submit');
}

const errorToast = (toasts) => toasts.find((t) => t.opts?.type === 'error');

// The remaining line the fix adds: its host, its visible text.
const remainingLine = (getEl) => getEl('quickCollectRemainingLine');
const remainingText = (getEl) => {
  const line = remainingLine(getEl);
  return line && !line.hidden ? line.textContent : '';
};

async function typeAmount(getEl, value) {
  getEl('quickCollectAmountInput').value = value;
  await getEl('quickCollectAmountInput').dispatch('input');
}

async function typeLeg2(getEl, value) {
  getEl('quickCollectSplitAmountInput').value = value;
  await getEl('quickCollectSplitAmountInput').dispatch('input');
}

// Pure: the remaining figure is the payable total minus the tender,
// clamped at zero — the same consumer the new line uses.
test('P1 (pure): a full payment leaves PKR 0 remaining', () => {
  assert.equal(underpaymentRemainingCents(300000, 300000), 0);
});

test('P2 (pure): a partial payment leaves the correct remainder', () => {
  assert.equal(underpaymentRemainingCents(300000, 250000), 50000);
});

test('P3 (pure): an overpayment clamps at zero, never negative', () => {
  assert.equal(underpaymentRemainingCents(300000, 350000), 0);
});

test('P4 (pure): no usable amount leaves nothing to show', () => {
  assert.equal(underpaymentRemainingCents(300000, 0), 0);
  assert.equal(underpaymentRemainingCents(300000, null), 0);
  assert.equal(underpaymentRemainingCents(0, 300000), 0);
});

test('C1 (source): the QC amount group carries a bill + remaining line host next to the amount', () => {
  const page = readFileSync(join(root, 'index.html'), 'utf8');
  const qc = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  const amountAt = page.indexOf('id="quickCollectAmountInput"');
  const prefillAt = page.indexOf('id="quickCollectPrefillLine"');
  const hostAt = page.indexOf('id="quickCollectRemainingLine"');
  const wordsAt = page.indexOf('id="quickCollectAmountWordsLine"');
  assert.ok(amountAt !== -1, 'precondition: the amount input exists');
  assert.ok(hostAt !== -1, 'the remaining line host exists in the QC form markup');
  assert.ok(hostAt > amountAt && hostAt > prefillAt && hostAt < wordsAt,
    'the host sits next to the amount — after the prefill line, before the words line');
  assert.ok(qc.includes("getElementById('quickCollectRemainingLine')"),
    'nav-quick-collect.js looks the host up by id');
  assert.ok(qc.includes('function renderRemainingLine()'),
    'nav-quick-collect.js renders into the remaining line host');
});

test('C2: opening the form with the suggested amount shows the bill and PKR 0 remaining', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    const text = remainingText(getEl);
    assert.equal(text, 'Bill 2026-10 (PKR 3,000) · PKR 0 remaining',
      `the line names the bill and the zero remainder on open — got: ${JSON.stringify(text)}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C3: typing a partial amount shows the correct remainder', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '2500');
    const text = remainingText(getEl);
    assert.equal(text, 'Bill 2026-10 (PKR 3,000) · PKR 500 remaining',
      `a partial payment reads its remainder — got: ${JSON.stringify(text)}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C4: typing the full amount — and then more — returns to PKR 0 remaining', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '2500');
    assert.ok(remainingText(getEl).includes('PKR 500 remaining'), 'precondition: partial remainder showing');
    await typeAmount(getEl, '3000');
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,000) · PKR 0 remaining',
      `the full amount leaves zero remaining — got: ${JSON.stringify(remainingText(getEl))}`);
    await typeAmount(getEl, '3500');
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,000) · PKR 0 remaining',
      `an overpayment still reads zero, never negative — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C5: clearing the amount hides the line', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    assert.ok(remainingText(getEl).includes('PKR 0 remaining'), 'precondition: line showing on open');
    await typeAmount(getEl, '');
    assert.equal(remainingText(getEl), '',
      `no amount typed, no remaining to show — got: ${JSON.stringify(remainingText(getEl))}`);
    await typeAmount(getEl, '1500');
    assert.ok(remainingText(getEl).includes('PKR 1,500 remaining'), 'typing again re-shows the line');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C6: ticking Advance hides the line, clearing it re-shows it', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    assert.ok(remainingText(getEl).includes('PKR 0 remaining'), 'precondition: line showing on open');
    getEl('quickCollectAdvanceCheckbox').checked = true;
    await getEl('quickCollectAdvanceCheckbox').dispatch('change');
    assert.equal(remainingText(getEl), '',
      `an advance has no remaining dues — got: ${JSON.stringify(remainingText(getEl))}`);
    getEl('quickCollectAdvanceCheckbox').checked = false;
    await getEl('quickCollectAdvanceCheckbox').dispatch('change');
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,000) · PKR 0 remaining',
      `clearing Advance re-shows the line — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C7: on a split the line reads the combined tender, not leg 1 alone', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '1500');
    assert.ok(remainingText(getEl).includes('PKR 1,500 remaining'), 'precondition: leg 1 alone leaves 1,500');
    getEl('quickCollectSplitToggle').checked = true;
    await getEl('quickCollectSplitToggle').dispatch('change');
    // Toggling the split on adds an empty leg 2 — the combined tender
    // is unchanged, so the remainder is unchanged.
    assert.ok(remainingText(getEl).includes('PKR 1,500 remaining'),
      `an empty leg 2 changes nothing — got: ${JSON.stringify(remainingText(getEl))}`);
    await typeLeg2(getEl, '1000');
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,000) · PKR 500 remaining',
      `leg 1 + leg 2 together leave 500 — got: ${JSON.stringify(remainingText(getEl))}`);
    await typeLeg2(getEl, '1500');
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,000) · PKR 0 remaining',
      `the combined tender covers the bill in full — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C8: a fully-paid customer shows no line — there is no bill to pay against', async () => {
  await withController(fullyPaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    assert.equal(remainingText(getEl), '',
      `no dues, no remaining line — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C9 (D1): with charges the line uses the payable total, the subtitle keeps bill dues', async () => {
  await withController(baqayaState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    // Payable total 3,500 (3,000 bill + 500 manual baqaya); the
    // suggested amount lifts to the payable total, so the line reads
    // zero remaining against 3,500 — while the pinned subtitle still
    // names bill dues of 3,000. That standing mismatch is recorded,
    // not fixed here.
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,500) · PKR 0 remaining',
      `the line follows the payable total — got: ${JSON.stringify(remainingText(getEl))}`);
    const prefill = getEl('quickCollectPrefillLine');
    assert.ok(!prefill.hidden && prefill.textContent.includes('(PKR 3,000)'),
      `the subtitle still names bill dues — got: ${JSON.stringify(prefill.textContent)}`);
    await typeAmount(getEl, '3000');
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,500) · PKR 500 remaining',
      `typing the bill alone still leaves the charge standing — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C10: picking another month in the month select re-states the line', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    assert.ok(remainingText(getEl).includes('Bill 2026-10'), 'precondition: October first');
    getEl('quickCollectMonthSelect').value = NOV;
    await getEl('quickCollectMonthSelect').dispatch('change');
    assert.equal(remainingText(getEl), 'Bill 2026-11 (PKR 3,000) · PKR 0 remaining',
      `the line follows the month select — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('S1: a plain payment still records on the right bill', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await submitAndConfirm(getEl, getState);
    const recorded = paymentsOf(getState(), OCT);
    assert.equal(recorded.length, 1, 'the payment records');
    assert.equal(recorded[0].method, 'Cash', 'the recorded method is Cash');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('S2 (source): the subtitle, bill-month line and warning are untouched — the fix adds a line, it does not rewrite them', () => {
  const qc = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  assert.match(qc, /const billPart = `Bill \$\{month\} \(PKR \$\{dues\.toLocaleString\('en-PK'\)\}\)`;/,
    'renderFormSubtitle still renders "Bill YYYY-MM (PKR dues)" as before');
  assert.ok(qc.includes('function renderBillMonthLine()'),
    'renderBillMonthLine still exists as before');
  assert.ok(qc.includes('function renderUnderpaymentWarning()'),
    'renderUnderpaymentWarning still exists as before');
  assert.ok(qc.includes('underpaymentWarning(payableCents, amountCents)'),
    'the warning still reads the payable figure as before');
  // The dead due-amount lookup stays exactly as found — looked up once,
  // null-guarded, never written to — and its id stays absent from the
  // markup: the fix does not revive it.
  assert.ok(qc.includes("const dueAmountVal = document.getElementById('quickCollectDueAmountVal');"),
    'the dead due-amount lookup is left exactly as found, not revived');
  const page = readFileSync(join(root, 'index.html'), 'utf8');
  assert.equal(page.indexOf('id="quickCollectDueAmountVal"'), -1,
    'the dead id stays absent from the markup');
});
