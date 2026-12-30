// Plan 633 — Split-tender second leg shows its own remaining due.
//
// The split-tender form showed the total and the first leg's amount,
// but the second leg had no "remaining due" line of its own — the
// operator typed the second amount without seeing what is left after
// the first leg. This file asserts the form now carries one live line
// beside leg 2 — "PKR {remaining} remaining" — reading the payable
// total (D1: the figure the 629 line, the 630 warning and the amount
// default all use) minus LEG 1 only (D1(a), the parent's accepted
// reading): the amount leg 2 still has to cover, so the operator sees
// the target BEFORE typing it. The line shows whenever the split is
// on + the customer has dues + Advance is not ticked (D3), regardless
// of leg 1 typed — a blank leg 1 reads the full bill — and a leg-1
// overshoot clamps to PKR 0 remaining (D6).
//
// The two "remaining" numbers differ by design (R8): the 629 line
// reads the COMBINED tender (leg 1 + leg 2), this line reads LEG 1
// only. Typing leg 2 re-renders this line (so it can never go stale)
// but does not change its value — the value is leg-1-determined.
// The design's acceptance clauses 2–3 ("typing leg 2 updates the
// remainder", "exact cover reads PKR 0 remaining") assumed a single
// remaining readout and predate Plan 629; they do not hold literally
// under this reading, and the PR body corrects them — C4 pins the
// honest behaviour instead of the stale clauses.
//
// This file is NOT a pinning file: 0 parity literals.
//
// Harness: the Plan 626/627/628/629/630 mock DOM + controller harness
// (mock elements behind getElementById, submit + Plan 382 confirm),
// extended so the split block's class-based hosts answer queries the
// way the real page does. Synthetic data only — no real customer
// names, no realistic phone numbers (pattern-fake digits only).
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
const { splitTotalLineText } = await import(pathToFileURL(join(root, 'split-total.js')).href);

const OCT = '2026-10';
const NOV = '2026-11';

// A customer whose oldest unpaid bill is October 2026: profile created
// 5 Oct 2026, bills generated through that date, so only the October
// bill exists and it is unpaid. The form opens on the real clock
// (December), so the target month is the earliest unpaid month: 2026-10.
function octUnpaidState() {
  const nowOct = new Date('2026-10-05T12:00:00Z');
  let state = createInitialState(['Plan633 Tester']);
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

/** Plan 626/627/628/629/630 mock DOM, as-is, plus the split-block
 *  class hosts: the split fields block answers queries for the two
 *  class-based lines (the Plan 533 total line and the Plan 633 leg-2
 *  remaining line) with cached mock elements, the way the real page's
 *  querySelector answers them — so the render fns have hosts to write
 *  into and the tests read the same objects the renders wrote. */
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
        if (String(sel || '').includes('qc-split-leg2-remaining-line')) {
          if (!el._splitLeg2RemainingLine) el._splitLeg2RemainingLine = createMockElement(`${id}-leg2-remaining`, 'p');
          return el._splitLeg2RemainingLine;
        }
        if (String(sel || '').includes('qc-split-total-line')) {
          if (!el._splitTotalLine) el._splitTotalLine = createMockElement(`${id}-split-total`, 'p');
          return el._splitTotalLine;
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

// The three live lines this plan reads: the 629 combined-tender line,
// the 630 overpayment warning, and the new leg-2 line — plus the 533
// split total, so the tests can assert the neighbours did not move.
const remainingLine = (getEl) => getEl('quickCollectRemainingLine');
const remainingText = (getEl) => {
  const line = remainingLine(getEl);
  return line && !line.hidden ? line.textContent : '';
};
const warningLine = (getEl) => getEl('quickCollectOverpaymentWarningLine');
const warningText = (getEl) => {
  const line = warningLine(getEl);
  return line && !line.hidden ? line.textContent : '';
};
const splitLeg2RemainingLine = (getEl) => getEl('quickCollectSplitFields').querySelector('.qc-split-leg2-remaining-line');
const leg2LineText = (getEl) => {
  const line = splitLeg2RemainingLine(getEl);
  return line && !line.hidden ? line.textContent : '';
};
const splitTotalLine = (getEl) => getEl('quickCollectSplitFields').querySelector('.qc-split-total-line');
const splitTotalText = (getEl) => {
  const line = splitTotalLine(getEl);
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

async function toggleSplitOn(getEl) {
  getEl('quickCollectSplitToggle').checked = true;
  await getEl('quickCollectSplitToggle').dispatch('change');
}

async function toggleSplitOff(getEl) {
  getEl('quickCollectSplitToggle').checked = false;
  await getEl('quickCollectSplitToggle').dispatch('change');
}

// Pure: the remaining after leg 1 is the payable total minus leg 1,
// clamped at zero — the same helper the 629 line uses for the
// combined tender, here with leg 1 alone. The helper returns 0 for a
// non-positive amount (its warning semantics: nothing typed, nothing
// to warn about) — the render fn guards that case itself, so a blank
// leg 1 still reads the full bill (C5 pins it).
test('P1 (pure): the remaining after leg 1 is payable minus leg 1, clamped at zero', () => {
  assert.equal(underpaymentRemainingCents(300000, 200000), 100000);
  assert.equal(underpaymentRemainingCents(300000, 300000), 0);
  assert.equal(underpaymentRemainingCents(300000, 350000), 0);
  assert.equal(underpaymentRemainingCents(300000, 0), 0);
  assert.equal(underpaymentRemainingCents(350000, 300000), 50000);
  assert.equal(splitTotalLineText(2000, 1000), 'Split total: PKR 3,000 (leg 1 + leg 2)');
});

test('C1 (source): the leg-2 line host sits in the split block, after the total line, above the digital fields — class hook only', () => {
  const page = readFileSync(join(root, 'index.html'), 'utf8');
  const splitAt = page.indexOf('id="quickCollectSplitFields"');
  assert.ok(splitAt > 0, 'split fields block exists');
  const block = page.slice(splitAt, splitAt + 2500);
  assert.ok(block.includes('id="quickCollectSplitAmountInput"'), 'leg-2 amount input is in the block');
  assert.ok(block.includes('<p class="field-help qc-split-leg2-remaining-line" hidden>'), 'field-help line, hidden by default');
  const totalAt = block.indexOf('qc-split-total-line');
  const leg2At = block.indexOf('qc-split-leg2-remaining-line');
  assert.ok(totalAt > 0, 'precondition: the total line is in the block');
  assert.ok(leg2At > totalAt, 'the leg-2 line sits after the total line');
  assert.ok(leg2At < block.indexOf('id="quickCollectSplitDigitalFields"'), 'the leg-2 line sits above the digital fields');
  assert.ok(!page.includes('id="qc-split-leg2'), 'no id on the leg-2 line — the class hook is the only hook');
  const qc = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  assert.ok(qc.includes("splitFields.querySelector('.qc-split-leg2-remaining-line')"),
    'found through the split fields block, never the bare document');
  assert.ok(qc.includes('function renderSplitLeg2Remaining()'), 'nav-quick-collect.js renders into the leg-2 line host');
  // Wiring: 10 call sites — 7 statements (month refresh, visibility,
  // draft restore, open, chip, keypad, loose change) + 3 listener
  // arrows (amount input, Advance change, leg-2 input).
  assert.equal((qc.match(/renderSplitLeg2Remaining\(\);/g) || []).length, 9,
    'nine statement calls (batch3 draft restore, batch27 refresh helper)');
  assert.equal((qc.match(/=> renderSplitLeg2Remaining\(\)\)/g) || []).length, 3,
    'three listener arrows');
});

test('C2: opening with the suggested amount and toggling split on shows PKR 0 remaining — leg 1 alone covers the bill', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    assert.equal(leg2LineText(getEl), '', 'precondition: split off, no leg-2 line');
    await toggleSplitOn(getEl);
    assert.equal(leg2LineText(getEl), 'PKR 0 remaining',
      `leg 1 alone covers the bill — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,000) · PKR 0 remaining',
      `the 629 line agrees — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C3: leg 1 of 2,000 on a 3,000 bill reads PKR 1,000 remaining beside leg 2', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await toggleSplitOn(getEl);
    await typeAmount(getEl, '2000');
    assert.equal(leg2LineText(getEl), 'PKR 1,000 remaining',
      `leg 2 still has to cover 1,000 — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,000) · PKR 1,000 remaining',
      `the 629 line reads the same figure while leg 2 is empty — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(splitTotalText(getEl), 'Split total: PKR 2,000 (leg 1 + leg 2)',
      `the total reads leg 1 alone — got: ${JSON.stringify(splitTotalText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C4 (D1(a)): typing leg 2 does NOT change the leg-2 line — its value is leg-1-determined; the 629 line is the one that moves', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '2000');
    await toggleSplitOn(getEl);
    assert.equal(leg2LineText(getEl), 'PKR 1,000 remaining', 'precondition: leg 1 leaves 1,000 for leg 2');
    await typeLeg2(getEl, '1000');
    assert.equal(leg2LineText(getEl), 'PKR 1,000 remaining',
      `typing leg 2 leaves the leg-2 figure unchanged — it states what leg 2 must cover, not what is left after both — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,000) · PKR 0 remaining',
      `the 629 line is the combined-tender figure — it moves to zero — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(splitTotalText(getEl), 'Split total: PKR 3,000 (leg 1 + leg 2)',
      `the total reads both legs — got: ${JSON.stringify(splitTotalText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C5: an empty leg 1 reads the full bill as remaining — leg 2 must cover everything', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await toggleSplitOn(getEl);
    await typeAmount(getEl, '');
    assert.equal(leg2LineText(getEl), 'PKR 3,000 remaining',
      `no leg 1 yet — the whole bill is still for leg 2 — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(remainingText(getEl), '',
      'the 629 line hides on an empty amount — the leg-2 line does not');
    assert.equal(splitTotalText(getEl), '', 'no total yet — neither leg has a figure');
    // A mistyped negative leg 1 contributes nothing either — the
    // whole bill is still for leg 2, never more than the bill.
    await typeAmount(getEl, '-500');
    assert.equal(leg2LineText(getEl), 'PKR 3,000 remaining',
      `a negative leg 1 is not a payment — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C6: a leg 1 that overshoots the bill clamps to PKR 0 remaining, and the 630 warning covers the excess', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '3500');
    await toggleSplitOn(getEl);
    assert.equal(leg2LineText(getEl), 'PKR 0 remaining',
      `leg 1 alone already covers the bill — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(warningText(getEl), 'More than the bill — the extra becomes credit · Extra PKR 500',
      `the warning names the combined-tender excess — got: ${JSON.stringify(warningText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C7: ticking Advance hides the leg-2 line, clearing it re-shows it', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '2000');
    await toggleSplitOn(getEl);
    assert.equal(leg2LineText(getEl), 'PKR 1,000 remaining', 'precondition: line showing');
    getEl('quickCollectAdvanceCheckbox').checked = true;
    await getEl('quickCollectAdvanceCheckbox').dispatch('change');
    assert.equal(leg2LineText(getEl), '',
      `an advance has no remaining due — got: ${JSON.stringify(leg2LineText(getEl))}`);
    getEl('quickCollectAdvanceCheckbox').checked = false;
    await getEl('quickCollectAdvanceCheckbox').dispatch('change');
    assert.equal(leg2LineText(getEl), 'PKR 1,000 remaining',
      `clearing Advance re-shows the line — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C8: toggling the split off hides the leg-2 line', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '2000');
    await toggleSplitOn(getEl);
    assert.equal(leg2LineText(getEl), 'PKR 1,000 remaining', 'precondition: line showing');
    await toggleSplitOff(getEl);
    assert.equal(leg2LineText(getEl), '',
      `split off — no second leg to state a remainder for — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C9: a fully-paid customer shows no leg-2 line — there is nothing for leg 2 to cover', async () => {
  await withController(fullyPaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await toggleSplitOn(getEl);
    assert.equal(leg2LineText(getEl), '',
      `no dues, no remaining line — got: ${JSON.stringify(leg2LineText(getEl))}`);
    // Unticking Advance and typing an amount still leaves no line:
    // the customer has no dues at all.
    getEl('quickCollectAdvanceCheckbox').checked = false;
    await getEl('quickCollectAdvanceCheckbox').dispatch('change');
    await typeAmount(getEl, '1000');
    assert.equal(leg2LineText(getEl), '',
      `still no dues — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C10 (D1, figure trap): with charges the leg-2 line uses the payable total, not bill dues', async () => {
  await withController(baqayaState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '3000');
    await toggleSplitOn(getEl);
    assert.equal(leg2LineText(getEl), 'PKR 500 remaining',
      `payable 3,500 minus leg 1 of 3,000 leaves the 500 charge standing — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(remainingText(getEl), 'Bill 2026-10 (PKR 3,500) · PKR 500 remaining',
      `the 629 line agrees — got: ${JSON.stringify(remainingText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('C11: picking another month in the month select re-states the leg-2 line for the picked month', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '1500');
    await toggleSplitOn(getEl);
    assert.equal(leg2LineText(getEl), 'PKR 1,500 remaining', 'precondition: October, leg 1 leaves 1,500');
    getEl('quickCollectMonthSelect').value = NOV;
    await getEl('quickCollectMonthSelect').dispatch('change');
    assert.equal(leg2LineText(getEl), 'PKR 1,500 remaining',
      `the line follows the month select — November owes 3,000 too, leg 1 still leaves 1,500 — got: ${JSON.stringify(leg2LineText(getEl))}`);
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('S1: a split payment still records both legs on the right bill — the line changes nothing about the record', async () => {
  await withController(octUnpaidState(), async ({ controller, getEl, toasts, getState }) => {
    controller.open('seed-001');
    await typeAmount(getEl, '2000');
    await toggleSplitOn(getEl);
    getEl('quickCollectSplitMethodSelect').value = 'Easypaisa';
    getEl('quickCollectSplitTransactionIdInput').value = '12345678901';
    await typeLeg2(getEl, '1000');
    await submitAndConfirm(getEl, getState);
    const recorded = paymentsOf(getState(), OCT);
    assert.equal(recorded.length, 2, 'both split legs recorded');
    assert.deepEqual(recorded.map((p) => Number(p.amount)).sort((a, b) => a - b), [1000, 2000], 'the two leg amounts');
    assert.deepEqual(recorded.map((p) => p.method).sort(), ['Cash', 'Easypaisa'], 'the two leg methods');
    assert.ok(recorded.some((p) => p.transactionId === '12345678901'), 'the leg-2 TID rides the Easypaisa leg');
    assert.equal(errorToast(toasts), undefined, `no error toast — got: ${errorToast(toasts)?.msg}`);
  });
});

test('S2 (source): the 629 line, the 533 total and the 630 warning are untouched — the fix adds a line, it does not rewrite them', () => {
  const qc = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
  assert.ok(qc.includes('function renderRemainingLine()'), 'renderRemainingLine still exists as before');
  assert.ok(qc.includes('function renderOverpaymentWarningLine()'), 'renderOverpaymentWarningLine still exists as before');
  assert.ok(qc.includes('function renderSplitTotal()'), 'renderSplitTotal still exists as before');
  assert.ok(qc.includes('underpaymentRemainingCents(payableCents, tenderCents)'),
    'the 629 line still reads the combined tender');
  assert.ok(qc.includes("splitTotalLineText(amountInput?.value, splitAmountInput?.value)"),
    'the 533 total still reads leg 1 + leg 2');
  // The plan533 wiring pins still hold: five statement calls, five
  // split change listeners, and the 600-char visibility slice still
  // carries the total render.
  assert.equal((qc.match(/renderSplitTotal\(\);/g) || []).length, 6, 'six renderSplitTotal statement calls (batch3 draft restore)');
  assert.equal((qc.match(/splitToggle\?\.addEventListener\('change'/g) || []).length, 5, 'five split change listeners (Batch23 QC4 waada + preview renders ride updateSplitVisibility)');
  const visAt = qc.indexOf('function updateSplitVisibility()');
  assert.ok(visAt > 0, 'updateSplitVisibility exists');
  assert.ok(qc.slice(visAt, visAt + 600).includes('renderSplitTotal();'), 'the visibility slice still re-renders the total');
  const total = readFileSync(join(root, 'split-total.js'), 'utf8');
  assert.ok(total.includes('export function splitTotalLineText'), 'split-total.js still exports the total line');
  const under = readFileSync(join(root, 'underpayment-warning.js'), 'utf8');
  assert.ok(under.includes('export function underpaymentRemainingCents'), 'underpayment-warning.js still exports the remaining helper');
});
