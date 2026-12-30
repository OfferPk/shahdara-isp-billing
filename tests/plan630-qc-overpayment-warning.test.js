// Plan 630 — Quick Collect warns before recording a payment larger
// than the bill.
//
// The Plan 386 choice box already surfaced the extra figure, but it
// is a disposition CHOICE, not a warning: no radio is pre-ticked, an
// unticked choice records nothing, and the operator can confirm
// without ever engaging with it — and the confirm summary carried no
// trace of the excess at all. This file asserts the form now carries
// one live warning line beside the amount — "More than the bill —
// the extra becomes credit · Extra PKR {x}" — reading the payable
// total (D1: the figure the 386 box, the 629 line and the amount
// default all use), the combined tender on a split (D4, Sharafat 1),
// and hiding at or below the dues, on Advance, and on an empty
// amount (D2) — plus the excess carried into the confirm summary
// (D3), so the operator confirms the exact figures including the
// extra before it becomes credit.
//
// The warning never blocks a deliberate overpayment: the confirm
// step already gates every overpayment (direct-save is excluded when
// the amount exceeds the dues, R9) and only the figure was missing.
//
// This file is NOT a pinning file: 0 parity literals.
//
// Harness: the Plan 626/627/628/629 mock DOM + controller harness
// (mock elements behind getElementById, submit + Plan 382 confirm),
// extended so the overpayment radios answer the box-scoped checked
// query the submit handler uses. Synthetic data only — no real
// customer names, no realistic phone numbers (pattern-fake digits
// only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const {
  createInitialState, updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth,
  addPayment, calculatePaymentAllocations
} = await import(pathToFileURL(join(root, 'core.js')).href);
const { setupQuickCollectModal } = await import(pathToFileURL(join(root, 'nav-quick-collect.js')).href);
const { overpaymentExtraCents } = await import(pathToFileURL(join(root, 'overpayment-choice.js')).href);
const {
  normalizeSaveConfirmationSummary,
  saveConfirmationSummaryLines,
  saveConfirmationSummaryKey,
} = await import(pathToFileURL(join(root, 'save-confirmation-summary.js')).href);

const OCT = '2026-10';
const NOV = '2026-11';

// A customer whose oldest unpaid bill is October 2026: profile created
// 5 Oct 2026, bills generated through that date, so only the October
// bill exists and it is unpaid. The form opens on the real clock
// (December), so the target month is the earliest unpaid month: 2026-10.
function octUnpaidState() {
  const nowOct = new Date('2026-10-05T12:00:00Z');
  let state = createInitialState(['Plan630 Tester']);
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
// month (the current month fallback) and Advance is pre-ticked, since
// there are no dues to collect against.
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

/** Plan 626/627/628/629 mock DOM, as-is, plus the overpayment-radio
 *  answer: the choice box's querySelector returns the picked radio
 *  while it is checked, and null when none is picked (or the box
 *  cleared it, Plan 537) — the same read the submit handler uses. */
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
        if (String(sel || '').includes('quickCollectOverpaymentChoice')) {
          return el._pickedRadio && el._pickedRadio.checked ? el._pickedRadio : null;
        }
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

// The warning line the fix adds: its host, its visible text.
const warningLine = (getEl) => getEl('quickCollectOverpaymentWarningLine');
const warningText = (getEl) => {
  const line = warningLine(getEl);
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

// Pick an overpayment radio the way the operator does — through the
// box, so the submit handler and the summary read the same pick.
function pickOverpaymentChoice(getEl, choice) {
  const box = getEl('quickCollectOverpaymentChoice');
  box._pickedRadio = { value: choice, checked: true };
}

// A plain entry for the summary module, with the Plan 630 fields.
function summaryEntry(overrides = {}) {
  return {
    customerId: 'CUST-1',
    customerName: 'Customer One',
    mohalla: 'Mohalla A',
    amount: 3500,
    amountWords: 'Three thousand five hundred',
    method: 'Cash',
    billMonth: '2026-11',
    advance: false,
    advanceTargetMonth: '',
    legs: [],
    overpaymentExtraCents: 50000,
    overpaymentChoice: '',
    ...overrides,
  };
}

// Pure: the extra is the combined tender over the payable total, in
// integer cents — the same consumer the new line uses.
test('P1 (pure): an amount above the dues leaves the exact extra', () => {
  assert.equal(overpaymentExtraCents(300000, 350000), 50000);
});

test('P2 (pure): at or below the dues there is no extra at all', () => {
  assert.equal(overpaymentExtraCents(300000, 300000), 0);
  assert.equal(overpaymentExtraCents(300000, 250000), 0);
});

test('P3 (pure): no usable amount leaves no extra', () => {
  assert.equal(overpaymentExtraCents(300000, 0), 0);
  assert.equal(overpaymentExtraCents(300000, null), 0);
  assert.equal(overpaymentExtraCents(300000, ''), 0);
  assert.equal(overpaymentExtraCents(null, 350000), 0);
});

test('P4 (pure): a zero-dues customer owes the whole typed amount as extra', () => {
  assert.equal(overpaymentExtraCents(0, 100000), 100000);
});

// Pure (summary module): the extra normalizes with the choice.
test('P5 (summary): an overpayment normalizes with its extra and choice', () => {
  const summary = normalizeSaveConfirmationSummary(summaryEntry());
  assert.ok(summary);
  assert.equal(summary.overpaymentExtraCents, 50000);
  assert.equal(summary.overpaymentChoice, '');
  const picked = normalizeSaveConfirmationSummary(summaryEntry({ overpaymentChoice: 'advance' }));
  assert.equal(picked.overpaymentChoice, 'advance');
  const held = normalizeSaveConfirmationSummary(summaryEntry({ overpaymentChoice: 'CREDIT' }));
  assert.equal(held.overpaymentChoice, 'credit');
});

test('P6 (summary): an unknown choice folds to none; a zero extra forces none', () => {
  assert.equal(normalizeSaveConfirmationSummary(summaryEntry({ overpaymentChoice: 'keep' })).overpaymentChoice, '');
  assert.equal(normalizeSaveConfirmationSummary(summaryEntry({ overpaymentExtraCents: 0, overpaymentChoice: 'advance' })).overpaymentChoice, '');
  assert.equal(normalizeSaveConfirmationSummary(summaryEntry({ overpaymentExtraCents: 'abc' })).overpaymentExtraCents, 0);
  assert.equal(normalizeSaveConfirmationSummary(summaryEntry({ overpaymentExtraCents: -500 })).overpaymentExtraCents, 0);
});

test('P7 (summary lines): the extra line reads after the amount block, with the choice or "not chosen"', () => {
  const lines = saveConfirmationSummaryLines(normalizeSaveConfirmationSummary(summaryEntry()));
  assert.deepEqual(lines.map((line) => line.label), [
    'Customer', 'Mohalla', 'Amount', 'Amount in words', 'Extra over dues', 'Method', 'Settles',
  ]);
  assert.equal(lines.find((line) => line.label === 'Extra over dues').value, 'PKR 500 (not chosen)');
  const advance = saveConfirmationSummaryLines(normalizeSaveConfirmationSummary(summaryEntry({ overpaymentChoice: 'advance' })));
  assert.equal(advance.find((line) => line.label === 'Extra over dues').value, 'PKR 500 as advance');
  const credit = saveConfirmationSummaryLines(normalizeSaveConfirmationSummary(summaryEntry({ overpaymentChoice: 'credit' })));
  assert.equal(credit.find((line) => line.label === 'Extra over dues').value, 'PKR 500 held as credit');
});

test('P8 (summary lines): no extra means no extra line — the old order stands', () => {
  const lines = saveConfirmationSummaryLines(normalizeSaveConfirmationSummary(summaryEntry({ overpaymentExtraCents: 0 })));
  assert.deepEqual(lines.map((line) => line.label), [
    'Customer', 'Mohalla', 'Amount', 'Amount in words', 'Method', 'Settles',
  ]);
});

test('P9 (summary key): changing the extra or the choice re-arms the confirm', () => {
  const base = saveConfirmationSummaryKey(normalizeSaveConfirmationSummary(summaryEntry()));
  assert.notEqual(base, saveConfirmationSummaryKey(normalizeSaveConfirmationSummary(summaryEntry({ overpaymentExtraCents: 60000 }))));
  assert.notEqual(base, saveConfirmationSummaryKey(normalizeSaveConfirmationSummary(summaryEntry({ overpaymentChoice: 'advance' }))));
  assert.equal(base, saveConfirmationSummaryKey(normalizeSaveConfirmationSummary(summaryEntry())));
});

test('C1 (source): the QC amount group carries an overpayment warning host next to the amount', () => {
  const page = readFileSync(join(root, 'index.html'), 'utf8');
  const qc = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  const amountAt = page.indexOf('id="quickCollectAmountInput"');
  const remainingAt = page.indexOf('id="quickCollectRemainingLine"');
  const hostAt = page.indexOf('id="quickCollectOverpaymentWarningLine"');
  const boxAt = page.indexOf('id="quickCollectOverpaymentChoice"');
  assert.ok(amountAt !== -1, 'precondition: the amount input exists');
  assert.ok(hostAt !== -1, 'the warning line host exists in the QC form markup');
  assert.ok(hostAt > amountAt && hostAt > remainingAt && hostAt < boxAt,
    'the host sits next to the amount — after the remaining line, before the choice box');
  assert.ok(qc.includes("getElementById('quickCollectOverpaymentWarningLine')"),
    'nav-quick-collect.js looks the host up by id');
  assert.ok(qc.includes('function renderOverpaymentWarningLine()'),
    'nav-quick-collect.js renders into the warning line host');
});

test('C2: typing more than the bill shows the warning with the exact extra', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    assert.equal(warningText(getEl), '', 'precondition: no warning on the suggested amount');
    await typeAmount(getEl, '3500');
    assert.equal(warningText(getEl), 'More than the bill — the extra becomes credit · Extra PKR 500',
      `the warning names the excess — got: ${JSON.stringify(warningText(getEl))}`);
    // The 629 line still reads zero remaining on an overpayment — the
    // warning is the surface that flags it, not a rewrite of the line.
    const remaining = getEl('quickCollectRemainingLine');
    assert.ok(!remaining.hidden && remaining.textContent.includes('PKR 0 remaining'),
      `the remaining line still reads zero — got: ${JSON.stringify(remaining.textContent)}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C3: at or below the bill there is no warning', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '3000');
    assert.equal(warningText(getEl), '',
      `the full amount is not an overpayment — got: ${JSON.stringify(warningText(getEl))}`);
    await typeAmount(getEl, '2500');
    assert.equal(warningText(getEl), '',
      `a partial payment is not an overpayment — got: ${JSON.stringify(warningText(getEl))}`);
    const under = getEl('quickCollectUnderpaymentWarning');
    assert.ok(!under.hidden, 'the underpayment warning still shows on a partial payment');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C4: clearing the amount hides the warning; typing again re-shows it', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '3500');
    assert.ok(warningText(getEl).includes('Extra PKR 500'), 'precondition: warning showing');
    await typeAmount(getEl, '');
    assert.equal(warningText(getEl), '',
      `no amount typed, no extra to warn about — got: ${JSON.stringify(warningText(getEl))}`);
    await typeAmount(getEl, '3500');
    assert.ok(warningText(getEl).includes('Extra PKR 500'), 'typing again re-shows the warning');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C5: ticking Advance hides the warning, clearing it re-shows it', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '3500');
    assert.ok(warningText(getEl).includes('Extra PKR 500'), 'precondition: warning showing');
    getEl('quickCollectAdvanceCheckbox').checked = true;
    await getEl('quickCollectAdvanceCheckbox').dispatch('change');
    assert.equal(warningText(getEl), '',
      `an advance has no excess over the dues — got: ${JSON.stringify(warningText(getEl))}`);
    getEl('quickCollectAdvanceCheckbox').checked = false;
    await getEl('quickCollectAdvanceCheckbox').dispatch('change');
    assert.equal(warningText(getEl), 'More than the bill — the extra becomes credit · Extra PKR 500',
      `clearing Advance re-shows the warning — got: ${JSON.stringify(warningText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C6: on a split the warning reads the combined tender, not leg 1 alone', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '2000');
    assert.equal(warningText(getEl), '', 'precondition: leg 1 alone is within the dues');
    getEl('quickCollectSplitToggle').checked = true;
    await getEl('quickCollectSplitToggle').dispatch('change');
    assert.equal(warningText(getEl), '', 'an empty leg 2 changes nothing');
    await typeLeg2(getEl, '1500');
    assert.equal(warningText(getEl), 'More than the bill — the extra becomes credit · Extra PKR 500',
      `leg 1 + leg 2 together exceed the bill by 500 — got: ${JSON.stringify(warningText(getEl))}`);
    await typeLeg2(getEl, '1000');
    assert.equal(warningText(getEl), '',
      `the combined tender back within the dues clears the warning — got: ${JSON.stringify(warningText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C7: a fully-paid customer shows the warning once Advance is unticked — any amount is all extra', async () => {
  await withController(fullyPaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    // Advance is pre-ticked when there are no dues, so the warning
    // stays hidden while the money is advance.
    assert.equal(getEl('quickCollectAdvanceCheckbox').checked, true, 'precondition: Advance pre-ticked, no dues');
    await typeAmount(getEl, '1000');
    assert.equal(warningText(getEl), '', 'advance money has no excess to warn about');
    getEl('quickCollectAdvanceCheckbox').checked = false;
    await getEl('quickCollectAdvanceCheckbox').dispatch('change');
    assert.equal(warningText(getEl), 'More than the bill — the extra becomes credit · Extra PKR 1,000',
      `with no bill, the whole typed amount is extra — got: ${JSON.stringify(warningText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C8: with charges the warning uses the payable total, not bill dues alone', async () => {
  await withController(baqayaState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    // Payable total 3,500 (3,000 bill + 500 manual baqaya).
    await typeAmount(getEl, '3500');
    assert.equal(warningText(getEl), '',
      `the payable total is not an overpayment — got: ${JSON.stringify(warningText(getEl))}`);
    await typeAmount(getEl, '4000');
    assert.equal(warningText(getEl), 'More than the bill — the extra becomes credit · Extra PKR 500',
      `the extra is over the payable total — got: ${JSON.stringify(warningText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C9: picking another month in the month select re-states the warning', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '3500');
    assert.ok(warningText(getEl).includes('Extra PKR 500'), 'precondition: warning showing for October');
    getEl('quickCollectMonthSelect').value = NOV;
    await getEl('quickCollectMonthSelect').dispatch('change');
    assert.equal(warningText(getEl), 'More than the bill — the extra becomes credit · Extra PKR 500',
      `the warning follows the month select — got: ${JSON.stringify(warningText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

// Confirm: the summary carries the excess, with the choice or "not
// chosen" — the operator confirms the exact figures before the
// payment posts.
test('M1: the confirm summary carries the extra — unpicked, then picked', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, getState, toasts }) => {
    controller.open('seed-001');
    getEl('quickCollectMethodSelect').value = 'Cash'; await getEl('quickCollectMethodSelect').dispatch('change'); // Batch26: operator picks Cash
    await typeAmount(getEl, '3500');
    await getEl('quickCollectPaymentForm').dispatch('submit');
    const summaryHtml = getEl('quickCollectConfirmSummary').innerHTML;
    assert.ok(summaryHtml.includes('<dt>Extra over dues</dt><dd>PKR 500 (not chosen)</dd>'),
      `the summary names the unpicked extra — got: ${JSON.stringify(summaryHtml)}`);
    // Going back, picking the advance radio, and submitting again
    // re-shows the summary with the picked disposition.
    await getEl('quickCollectConfirmBackBtn').click();
    pickOverpaymentChoice(getEl, 'advance');
    await getEl('quickCollectPaymentForm').dispatch('submit');
    const pickedHtml = getEl('quickCollectConfirmSummary').innerHTML;
    assert.ok(pickedHtml.includes('<dt>Extra over dues</dt><dd>PKR 500 as advance</dd>'),
      `the summary names the picked disposition — got: ${JSON.stringify(pickedHtml)}`);
    assert.deepEqual(paymentsOf(getState(), OCT), [], 'nothing posts before confirm');
    await getEl('quickCollectConfirmSaveBtn').click();
    await getEl('quickCollectPaymentForm').dispatch('submit');
    assert.equal(paymentsOf(getState(), OCT).length, 1, 'the overpayment still records after confirm');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('M2: direct-save stays excluded on an overpayment — the confirm step always runs', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, getState, toasts }) => {
    controller.open('seed-001');
    getEl('quickCollectMethodSelect').value = 'Cash'; await getEl('quickCollectMethodSelect').dispatch('change'); // Batch26: operator picks Cash
    await typeAmount(getEl, '3500');
    assert.equal(getEl('quickCollectDirectSaveBtn').hidden, true,
      'the direct-save button hides when the amount exceeds the dues');
    // The tap arms the one-shot direct-save flag; the mock form has
    // no requestSubmit, so the submit the tap would have fired is
    // dispatched explicitly — the flag it sets is what matters.
    await getEl('quickCollectDirectSaveBtn').click();
    await getEl('quickCollectPaymentForm').dispatch('submit');
    assert.deepEqual(paymentsOf(getState(), OCT), [],
      'even a direct-save tap cannot skip the confirm on an overpayment');
    assert.ok(getEl('quickCollectConfirmSummary').innerHTML.includes('Extra over dues'),
      'the confirm summary is shown with the extra');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

// Credit: the excess a QC overpayment creates matches the typed
// excess exactly — the allocation engine in integer cents.
test('S1: a QC overpayment creates credit equal to the typed excess, exactly', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, getState, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '3500');
    pickOverpaymentChoice(getEl, 'advance');
    await submitAndConfirm(getEl, getState);
    const recorded = paymentsOf(getState(), OCT);
    assert.equal(recorded.length, 1, 'the payment records');
    assert.deepEqual(recorded[0].overpaymentChoice, { choice: 'advance', extraCents: 50000 },
      'the recorded choice carries the exact extra in cents');
    const allocation = calculatePaymentAllocations(getState());
    assert.equal(allocation.forMonth('seed-001', OCT).excessGeneratedCents, 50000,
      'the engine creates exactly the typed excess as credit');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('S2 (source): the subtitle, bill-month line, choice box, remaining line and warning are untouched — the fix adds a line, it does not rewrite them', () => {
  const qc = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  assert.match(qc, /const billPart = `Bill \$\{month\} \(PKR \$\{dues\.toLocaleString\('en-PK'\)\}\)`;/,
    'renderFormSubtitle still renders "Bill YYYY-MM (PKR dues)" as before');
  assert.ok(qc.includes('function renderBillMonthLine()'),
    'renderBillMonthLine still exists as before');
  assert.ok(qc.includes('function renderRemainingLine()'),
    'renderRemainingLine still exists as before');
  assert.ok(qc.includes('function renderOverpaymentChoice()'),
    'renderOverpaymentChoice still exists as before');
  assert.ok(qc.includes('function renderUnderpaymentWarning()'),
    'renderUnderpaymentWarning still exists as before');
  assert.ok(qc.includes('if (!Number.isFinite(amountVal) || amountVal <= 0 || amountVal > dues) return false;'),
    'isDirectSaveStandard still excludes overpayments from direct-save');
  const page = readFileSync(join(root, 'index.html'), 'utf8');
  assert.ok(page.includes('id="quickCollectOverpaymentChoice"'),
    'the choice box markup is untouched');
  assert.ok(page.includes('value="advance"') && page.includes('value="credit"'),
    'both choice radios are untouched');
  const styles = readFileSync(join(root, 'styles.css'), 'utf8');
  const rules = styles.match(/\.qc-overpayment-warning-line[^{]*\{[^}]*\}/g) || [];
  assert.ok(rules.length >= 1, 'the warning rule exists');
  const baseline = styles.replace(/\.qc-overpayment-warning-line[^{]*\{[^}]*\}/g, '');
  const baselineHexes = new Set((baseline.match(/#[0-9a-fA-F]{3,8}/g) || []).map((h) => h.toLowerCase()));
  for (const rule of rules) {
    const hexes = rule.match(/#[0-9a-fA-F]{3,8}/g) || [];
    for (const hex of hexes) {
      assert.ok(baselineHexes.has(hex.toLowerCase()), `new hex colour ${hex} in the warning rule`);
    }
  }
});
