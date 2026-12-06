/**
 * plan631-qc-date-today-label.test.js — Plan 631 of the
 * Plans 591–690 programme (Quick Collect date honesty).
 *
 * The operator's case: the Quick Collect date field already defaults
 * to today on every fresh open (pinned by Plan 544), but its label
 * never says so — it reads the static "Payment Date (PKT)" whether
 * the field holds today or a leftover from a previous payment. The
 * operator cannot tell at a glance whether the payment is dated
 * today. Plan 631 is the label only: the label reads
 * "Payment date (today)" when the field holds today, and the plain
 * "Payment Date (PKT)" otherwise.
 *
 * Pins:
 *  - render: fresh open labels today; Yesterday / Prev Month / a
 *    picked custom date drop the label; Today brings it back; Custom
 *    keeps it until a date is picked; a hand edit follows the label
 *    both ways; a Back-to-pick draft restore of a non-today date
 *    drops it; an empty input never claims today; a scanned-prefill
 *    date follows the label through the same sync;
 *  - behaviour (unchanged): the date value still defaults to today
 *    on open; the chips still light the same way (Plan 544 pins);
 *  - wiring: the label sync lives inside syncDateChips — the single
 *    funnel every date set flows through — and reads PKT today via
 *    getPakistanLocalDate(); no new i18n key, no new styling.
 *
 * Harness: the Plan 544 controller harness (mock DOM + mock
 * localStorage), with the date-label id added to SETUP_IDS.
 * Synthetic data only — no real customer names, no realistic phone
 * numbers (pattern-fake digits only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createInitialState, updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth, calculatePaymentAllocations
} from '../core.js';
import {
  getPakistanLocalDate, setupQuickCollectModal
} from '../nav-quick-collect.js';
import { paymentDateChipTargets, paymentDateChipForDate } from '../backdated-payment-helper.js';

const wiringSrc = readFileSync(new URL('../nav-quick-collect.js', import.meta.url), 'utf8');
const cssSrc = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

const now = new Date();
const today = getPakistanLocalDate(now);
const targets = paymentDateChipTargets(today);
const month = today.slice(0, 7);

/** The day before prev-month-end: a custom date on every calendar day. */
function customDateFor(todayStr) {
  const prevEnd = paymentDateChipTargets(todayStr).prevMonthEnd;
  const d = new Date(`${prevEnd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Two synthetic customers on the PKR 1,000 package, billed this month. */
function plan631State() {
  let state = createInitialState(['Plan631 Tester One', 'Plan631 Tester Two']);
  state = updateCustomerProfile(state, 'seed-001', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000,
    phone: '03000001234', mohalla: 'BANII',
  }, now);
  state = updateCustomerProfile(state, 'seed-002', {
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000,
    phone: '03000005678', mohalla: 'BANII',
  }, now);
  state = generateMonthlyBillsThroughCurrentMonth(state, now);
  assert.equal(calculatePaymentAllocations(state).forMonth('seed-001', month)?.balanceDueCents, 100000, 'precondition: 1,000 still due for seed-001');
  assert.equal(calculatePaymentAllocations(state).forMonth('seed-002', month)?.balanceDueCents, 100000, 'precondition: 1,000 still due for seed-002');
  return state;
}

/** Plan 544 controller harness: the Plan 543 mock DOM, date-chip aware. */
function plan631Controller(initialState) {
  const registry = new Map();
  const createMockElement = (id, tag = 'div') => {
    const listeners = {};
    const attrs = {};
    const classes = new Set();
    const el = {
      tagName: tag.toUpperCase(), textContent: '', innerHTML: '', value: '',
      style: {}, hidden: false, disabled: false, checked: false, options: [], children: [],
      classList: {
        toggle: (name, force) => {
          const on = force === undefined ? !classes.has(name) : !!force;
          if (on) classes.add(name); else classes.delete(name);
          return on;
        },
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
        contains: (name) => classes.has(name),
      },
      getAttribute: (n) => attrs[n] ?? null,
      setAttribute: (n, v) => { attrs[n] = v; },
      removeAttribute: (n) => { delete attrs[n]; },
      hasAttribute: () => false,
      addEventListener: (type, h) => { (listeners[type] = listeners[type] || []).push(h); },
      dispatch: async (type, evt = {}) => { for (const h of (listeners[type] || [])) await h({ type, target: el, preventDefault: () => {}, ...evt }); },
      // The real DOM fires listeners synchronously; the chip tap
      // handler dispatches input/change on the date input and relies
      // on that (Plan 544's listeners must run before the tap returns).
      dispatchEvent: (evt) => {
        for (const h of (listeners[evt.type] || [])) h({ type: evt.type, target: el, preventDefault: () => {}, ...evt });
        return true;
      },
      click: async () => el.dispatch('click'),
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
      appendChild: (child) => { el.children.push(child); return child; },
      removeChild: () => {},
      insertAdjacentElement: (position, other) => { el.insertedAfter = { position, element: other }; return other; },
      before: () => {},
      after: () => {},
      scrollIntoView: () => {},
      focus: () => { el.focused = true; },
      select: () => {},
      showModal: () => { el.opened = true; el.open = true; },
      close: () => { el.open = false; },
      focused: false,
      insertedAfter: null,
      opened: false,
      open: false
    };
    // The real DOM registers an element by id when the id is set, so
    // a dynamically created element (the TID inline error) is found
    // by a later getElementById — and an id never set is never found.
    let idValue = String(id ?? '');
    Object.defineProperty(el, 'id', {
      get: () => idValue,
      set: (v) => { idValue = String(v ?? ''); if (idValue) registry.set(idValue, el); },
      enumerable: true, configurable: true
    });
    return el;
  };
  const getEl = (id, tag) => {
    if (!registry.has(id)) registry.set(id, createMockElement(id, tag));
    return registry.get(id);
  };

  // The real DOM's getElementById returns null for an id that does
  // not exist — it never conjures an element. The mock must do the
  // same, or the TID guard's "create the inline error" branch could
  // never be driven. So every id the setup reads is pre-created here
  // (the full getElementById list from nav-quick-collect.js), EXCEPT
  // quickCollectTxnError: that one is created dynamically by the TID
  // guard itself, and must be absent until then.
  // QC receipt-modal overhaul: qcSettleStatusBadge, quickCollectAnotherBtn,
  // rptRepeatPayment and snsSuccessNextSteps were removed from the success
  // step — the mock must not conjure elements the real DOM no longer has.
  const SETUP_IDS = ['bwbOtherMethodBtn', 'closeQuickCollectModalBtn', 'customersView', 'dtpDailyTargetProgress', 'edsEndOfDaySummary', 'edsEndOfDaySummaryButton', 'kpdAmountKeypad', 'lfdLastFourList', 'mhfMohallaFilter', 'mhfMohallaFilterSummary', 'ncaNewCustomerButton', 'ncaQuickAddForm', 'nplNamePrefixList', 'osbOfflineSavedBadge', 'pcfPendingClearanceFlag', 'pcfSuccessPendingClearanceFlag', 'quickCollectAdvanceCheckbox', 'quickCollectAdvanceTargetMonth', 'quickCollectAllCount', 'quickCollectAmountInput', 'quickCollectAmountWordsLine', 'quickCollectBackToPickBtn', 'quickCollectBluetoothPrintBtn', 'quickCollectCashChangeBox', 'quickCollectCashChangeLine', 'quickCollectCashReceivedInput', 'quickCollectCategoryTagSelect', 'quickCollectCollectedByInput', 'quickCollectConcessionBox', 'quickCollectConfirmBackBtn', 'quickCollectConfirmBtn', 'quickCollectConfirmSaveBtn', 'quickCollectConfirmSummary', 'quickCollectContributorField', 'quickCollectContributorSelect', 'quickCollectCrossPayerNameInput', 'quickCollectCrossPayerSelect', 'quickCollectCrossRelationshipInput', 'quickCollectCustomerHeader', 'quickCollectCustomerList', 'quickCollectDateInput', 'quickCollectDateLabel', 'quickCollectDigitalFields', 'quickCollectDoneCloseBtn', 'quickCollectDueAmountVal', 'quickCollectDuesCount', 'quickCollectDuplicateCancelBtn', 'quickCollectDuplicateMsg', 'quickCollectDuplicateProceedBtn', 'quickCollectDuplicateReasonInput', 'quickCollectDuplicateWarning', 'quickCollectExcessCashPurposeSelect', 'quickCollectGoToTransactionsBtn', 'quickCollectHandlingNoteBox', 'quickCollectHighDuesCount', 'quickCollectLargeCashApprover', 'quickCollectLargeCashThreshold', 'quickCollectLateFeeWaiverBox', 'quickCollectLooseChangeChips', 'quickCollectMethodSelect', 'quickCollectModal', 'quickCollectMonthSelect', 'quickCollectOpenOneScreenBtn', 'quickCollectOverpaymentChoice', 'quickCollectOverpaymentExtra', 'quickCollectOverrideDetails', 'quickCollectOverrideReasonInput', 'quickCollectOwnerPaymentInfo', 'quickCollectPackageBox', 'quickCollectPaidByInput', 'quickCollectPaymentForm', 'quickCollectPrefillLine', 'quickCollectPrintReceiptBtn', 'quickCollectPromiseLinkSelect', 'quickCollectReceiptCard', 'quickCollectRemainderWaadaRow', 'quickCollectRemoveScreenshotBtn', 'quickCollectReversalUndoBtn', 'quickCollectScreenshotInput', 'quickCollectScreenshotPreview', 'quickCollectScreenshotPreviewWrap', 'quickCollectSearchClearBtn', 'quickCollectSearchInput', 'quickCollectSenderDigitsInput', 'quickCollectSenderNameInput', 'quickCollectSettlementPreview', 'quickCollectShareImageBtn', 'quickCollectShopChips', 'quickCollectShopLabel', 'quickCollectShopRow', 'quickCollectSplitAmountInput', 'quickCollectSplitDigitalFields', 'quickCollectSplitFields', 'quickCollectSplitMethodSelect', 'quickCollectSplitOverrideReasonInput', 'quickCollectSplitSenderDigitsInput', 'quickCollectSplitSenderNameInput', 'quickCollectSplitToggle', 'quickCollectSplitTransactionIdInput', 'quickCollectStandingInstructionLine', 'quickCollectStepConfirm', 'quickCollectStepForm', 'quickCollectStepOneScreen', 'quickCollectStepPick', 'quickCollectStepSuccess', 'quickCollectSuccessHeading', 'quickCollectSuccessMessage', 'quickCollectSuspendedWarning', 'quickCollectTransactionIdInput', 'quickCollectUnderpaymentWarning', 'quickCollectUndoBtn', 'quickCollectUptimeLine', 'quickCollectUrduNoteInput', 'quickCollectWhatsAppBtn', 'rpvReceiptPreview', 'rqpRecentQuickPick', 'rsdReceiptShareDraft', 'rttRoundTotals', 'sccSecondConnectionAmount', 'sccSecondConnectionRecord', 'sccSecondConnectionStep', 'sccSecondConnectionTotal', 'sowStillOwesLine', 'transactionsView'];
  for (const setupId of SETUP_IDS) getEl(setupId);

  // The real DOM resets a select's value when its options are rebuilt
  // via innerHTML (the `selected` option wins). The mock must do the
  // same, or a fresh open would keep the previous opening's month.
  const monthSelectEl = getEl('quickCollectMonthSelect');
  let monthHtml = '';
  Object.defineProperty(monthSelectEl, 'innerHTML', {
    get: () => monthHtml,
    set: (v) => {
      monthHtml = String(v ?? '');
      const m = monthHtml.match(/value="([^"]+)"\s+selected/);
      if (m) monthSelectEl.value = m[1];
    }
  });

  // The four date chips live under the search box in the real sheet
  // (index.html ~27006): the modal answers them for the
  // '[data-qc-date-chip]' selector and nothing else, exactly like the
  // real DOM — every other selector still returns no matches.
  const dateChips = ['today', 'yesterday', 'prev-month-end', 'custom'].map(kind => {
    const chip = createMockElement('', 'button');
    chip.setAttribute('data-qc-date-chip', kind);
    return chip;
  });
  getEl('quickCollectModal').querySelectorAll = (selector) =>
    selector === '[data-qc-date-chip]' ? dateChips : [];

  const origLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {}
  };

  const origDocument = globalThis.document;
  globalThis.document = {
    getElementById: (id) => registry.get(id) ?? null,
    querySelector: () => null,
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
    getEl, toasts, controller, dateChips,
    get state() { return state; },
    restore() {
      globalThis.document = origDocument;
      globalThis.localStorage = origLocalStorage;
    }
  };
}

/** Which chip (if any) is lit right now — at most one. */
function litChip(h) {
  const lit = h.dateChips.filter(chip => chip.classList.contains('is-active'));
  assert.equal(lit.length <= 1, true, 'at most one date chip is lit');
  return lit.length === 1 ? lit[0].getAttribute('data-qc-date-chip') : null;
}

function dateInput(h) { return h.getEl('quickCollectDateInput'); }

async function tapChip(h, kind) {
  const chip = h.dateChips.find(c => c.getAttribute('data-qc-date-chip') === kind);
  assert.ok(chip, `chip ${kind} exists`);
  await chip.click();
  return chip;
}

/** The date label element in the mock DOM. */
function dateLabel(h) { return h.getEl('quickCollectDateLabel'); }

test('plan 631: a fresh open labels the date as today', () => {
  const h = plan631Controller(plan631State());
  try {
    h.controller.open('seed-001');
    assert.equal(dateInput(h).value, today, 'date still prefilled to today');
    assert.equal(litChip(h), 'today', 'Today still lit on the fresh open');
    assert.equal(dateLabel(h).textContent, 'Payment date (today)', 'label says today on the fresh open');
  } finally {
    h.restore();
  }
});

test('plan 631: tapping Yesterday / Prev Month drops the (today) label; Today brings it back', async () => {
  const h = plan631Controller(plan631State());
  try {
    h.controller.open('seed-001');
    assert.equal(dateLabel(h).textContent, 'Payment date (today)', 'precondition: today on the fresh open');
    await tapChip(h, 'yesterday');
    assert.equal(dateInput(h).value, targets.yesterday, 'date is yesterday');
    assert.equal(dateLabel(h).textContent, 'Payment Date (PKT)', 'yesterday is not today');
    await tapChip(h, 'today');
    assert.equal(dateInput(h).value, targets.today, 'date is today again');
    assert.equal(dateLabel(h).textContent, 'Payment date (today)', 'today label returns');
    await tapChip(h, 'prev-month-end');
    assert.equal(dateInput(h).value, targets.prevMonthEnd, 'date is prev-month-end');
    assert.equal(dateLabel(h).textContent, 'Payment Date (PKT)', 'prev-month-end is not today');
  } finally {
    h.restore();
  }
});

test('plan 631: tapping Custom keeps the today label until a date is picked', async () => {
  const h = plan631Controller(plan631State());
  try {
    h.controller.open('seed-001');
    await tapChip(h, 'custom');
    assert.equal(dateInput(h).value, today, 'Custom never invents a date');
    assert.equal(dateLabel(h).textContent, 'Payment date (today)', 'still today until a date is picked');
    const custom = customDateFor(today);
    dateInput(h).value = custom;
    dateInput(h).dispatchEvent(new Event('change', { bubbles: true }));
    assert.equal(dateLabel(h).textContent, 'Payment Date (PKT)', 'the picked date is not today');
  } finally {
    h.restore();
  }
});

test('plan 631: a hand edit follows the label both ways', async () => {
  const h = plan631Controller(plan631State());
  try {
    h.controller.open('seed-001');
    await tapChip(h, 'yesterday');
    assert.equal(dateLabel(h).textContent, 'Payment Date (PKT)', 'precondition: yesterday');
    dateInput(h).value = targets.today;
    dateInput(h).dispatchEvent(new Event('input', { bubbles: true }));
    assert.equal(dateLabel(h).textContent, 'Payment date (today)', 'hand-editing to today restores the label');
    dateInput(h).value = targets.yesterday;
    dateInput(h).dispatchEvent(new Event('input', { bubbles: true }));
    assert.equal(dateLabel(h).textContent, 'Payment Date (PKT)', 'hand-editing away drops it again');
  } finally {
    h.restore();
  }
});

test('plan 631: a Back-to-pick draft restore of a non-today date drops the label', async () => {
  const h = plan631Controller(plan631State());
  try {
    h.controller.open('seed-001');
    await tapChip(h, 'yesterday');
    assert.equal(dateLabel(h).textContent, 'Payment Date (PKT)', 'precondition: yesterday');
    await h.getEl('quickCollectBackToPickBtn').click();
    h.controller.selectAndOpen('seed-001');
    assert.equal(dateInput(h).value, targets.yesterday, 'draft restored the yesterday date');
    assert.equal(dateLabel(h).textContent, 'Payment Date (PKT)', 'the restored date is not today');
  } finally {
    h.restore();
  }
});

test('plan 631: the label never claims (today) when the input is empty', () => {
  const h = plan631Controller(plan631State());
  try {
    h.controller.open('seed-001');
    assert.equal(dateLabel(h).textContent, 'Payment date (today)', 'precondition: today on the fresh open');
    dateInput(h).value = '';
    dateInput(h).dispatchEvent(new Event('input', { bubbles: true }));
    assert.equal(dateLabel(h).textContent, 'Payment Date (PKT)', 'empty input is not today');
  } finally {
    h.restore();
  }
});

test('plan 631: a scanned-prefill date follows the label through the same sync', () => {
  const h = plan631Controller(plan631State());
  try {
    h.controller.open('seed-001');
    // A scanned receipt dated yesterday lands through syncDateChips,
    // the same funnel the prefill uses — the label follows the value.
    dateInput(h).value = targets.yesterday;
    dateInput(h).dispatchEvent(new Event('input', { bubbles: true }));
    assert.equal(dateLabel(h).textContent, 'Payment Date (PKT)', 'receipt date is not today');
    dateInput(h).value = targets.today;
    dateInput(h).dispatchEvent(new Event('input', { bubbles: true }));
    assert.equal(dateLabel(h).textContent, 'Payment date (today)', 'a today receipt reads today');
  } finally {
    h.restore();
  }
});

test('plan 631 wiring: the label sync lives in syncDateChips and reads PKT today', () => {
  const htmlSrc = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(htmlSrc.includes('<span id="quickCollectDateLabel">Payment Date (PKT)</span>'), 'label span with the plain wording in index.html');
  assert.ok(wiringSrc.includes("document.getElementById('quickCollectDateLabel')"), 'label looked up by id');
  assert.ok(wiringSrc.includes('function syncDateLabel()'), 'label sync helper exists');
  const syncIdx = wiringSrc.indexOf('function syncDateChips()');
  const syncBlock = wiringSrc.slice(syncIdx, wiringSrc.indexOf('function syncDateInputVisibility()', syncIdx));
  assert.ok(syncBlock.includes('syncDateLabel();'), 'the chip sync calls the label sync');
  const labelIdx = wiringSrc.indexOf('function syncDateLabel()');
  const labelBlock = wiringSrc.slice(labelIdx, labelIdx + 600);
  assert.ok(labelBlock.includes('getPakistanLocalDate()'), 'today is the PKT local date, never UTC');
  assert.ok(labelBlock.includes("'Payment date (today)'"), 'design literal for today');
  assert.ok(labelBlock.includes("'Payment Date (PKT)'"), 'plain wording otherwise');
  assert.ok(labelBlock.includes("value !== ''"), 'empty input never claims today');
  assert.ok(!labelBlock.includes('.focus('), 'label sync never moves focus');
  // The scanned prefill and the draft restore both flow through the
  // same sync, so their dates move the label too.
  const prefillIdx = wiringSrc.indexOf('function applyScannedPaymentPrefill(prefill)');
  const prefillBlock = wiringSrc.slice(prefillIdx, prefillIdx + 2500);
  assert.ok(prefillBlock.includes('syncDateChips();'), 'scanned prefill re-syncs the label');
  const draftIdx = wiringSrc.indexOf('function restoreBackToPickDraft(customerId, options = {})');
  const draftBlock = wiringSrc.slice(draftIdx, draftIdx + 1500);
  assert.ok(draftBlock.includes('syncDateChips();'), 'draft restore re-syncs the label');
  // No new i18n key and no new styling: the label is a hardcoded
  // English text change only, like the 629/630 live lines.
  assert.ok(!htmlSrc.includes('data-i18n="quickCollectDateLabel"'), 'no i18n key on the label');
});
