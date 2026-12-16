// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// G35e: exact gap pins follow the space-token form (same values).
// "Add or correct an expense" form polish (2026-12-08).
//
// D1 Category + Area / Mohalla open the light bottom-sheet picker instead
// of Android's dark native popup (variable dynamic import + injected
// `openPicker` seam + native-select fallback — the picker module now exists
// on this tree). D2 Payment date pre-fills with today (PKT) and
// gets Today / Yesterday chips. D3 Notes is compact and Record actual
// expense is full-width. D4 the floating + FAB hides on the Expenses
// screen. The focus ring is a single crisp ring form-wide.
//
// The picker module (bottom-sheet-picker.js, the 16th item) now exists
// on this tree (Bottom-sheet picker, item 16), so the wiring resolves it with a lazy dynamic import
// at click time + a native-select fallback; the unit tests drive it
// through the injected `openPicker` seam and through the fallback path.
// No bare parity digits anywhere in this file (plan591 G5a sweep rule):
// the picker titles are plain strings and the chips reuse existing keys,
// so parity is unchanged by this item.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPENSE_CATEGORIES } from '../phase3.js';
import { computePaymentDateChip, paymentDateChipForDate } from '../backdated-payment-helper.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(repoRoot, name), 'utf8');

// A fixed fake "today" for every chip/prefill assertion — never the
// operator's real today.
const FAKE_TODAY = '2026-11-04';
const FAKE_YESTERDAY = '2026-11-03';
const FAKE_OTHER = '2026-10-20';

// ---------------------------------------------------------------------------
// Mock DOM (mirrors the field-work-orders test's pattern): plain objects
// with the listeners / dataset / classList surface setupExpenseFormPickers
// touches. Selects keep value <-> selectedIndex in sync, the way the real
// DOM does. classList is Set-backed so the chip lit-state is observable.
// ---------------------------------------------------------------------------
function mockElement(id, attributes = {}) {
  const classes = new Set();
  const el = {
    id,
    hidden: false,
    value: '',
    textContent: '',
    innerHTML: '',
    dataset: {},
    style: {},
    _listeners: {},
    _focused: false,
    _attrs: { ...attributes },
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name); else classes.add(name);
        } else if (force) classes.add(name); else classes.delete(name);
      },
      contains(name) { return classes.has(name); },
    },
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    dispatchEvent(evt) {
      const fns = this._listeners[evt.type] || [];
      fns.forEach((fn) => fn(evt));
      return true;
    },
    click() { this.dispatchEvent({ type: 'click' }); },
    setAttribute(name, value) { this._attrs[name] = String(value); },
    getAttribute(name) { return name in this._attrs ? this._attrs[name] : null; },
    focus() { this._focused = true; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
  return el;
}

function mockSelect(id, optionPairs, initialValue) {
  const el = mockElement(id);
  let _value = initialValue;
  el.options = optionPairs.map(([value, textContent]) => ({ value, textContent }));
  el.selectedIndex = Math.max(0, el.options.findIndex((o) => o.value === initialValue));
  Object.defineProperty(el, 'value', {
    get() { return _value; },
    set(v) {
      _value = v;
      const i = el.options.findIndex((o) => o.value === v);
      if (i >= 0) el.selectedIndex = i;
    },
    configurable: true,
  });
  return el;
}

function buildMockDocument() {
  const elements = {};
  const register = (el) => { elements[el.id] = el; return el; };

  register(mockElement('expenseDate'));
  // Mirror the shipped markup's options + defaults. The selects start
  // hidden (value stores) — the triggers are the visible controls.
  const categorySelect = register(mockSelect('expenseCategory',
    [['', 'Choose category'], ...EXPENSE_CATEGORIES.map((name) => [name, name])], ''));
  categorySelect.hidden = true;
  const areaSelect = register(mockSelect('expenseArea', [
    ['', 'Whole business (unallocated)'],
    ['Test Area Alpha', 'Test Area Alpha'],
    ['Test Area Beta', 'Test Area Beta'],
  ], ''));
  areaSelect.hidden = true;
  register(mockElement('expenseCategoryTrigger'));
  register(mockElement('expenseCategoryTriggerLabel'));
  register(mockElement('expenseAreaTrigger'));
  register(mockElement('expenseAreaTriggerLabel'));
  const todayChip = register(mockElement('expenseDateChipToday', { 'data-expense-date-chip': 'today' }));
  const yesterdayChip = register(mockElement('expenseDateChipYesterday', { 'data-expense-date-chip': 'yesterday' }));
  const chips = [todayChip, yesterdayChip];

  const doc = {
    getElementById: (id) => elements[id] || null,
    querySelector: () => null,
    querySelectorAll: (selector) => (selector === '[data-expense-date-chip]' ? [...chips] : []),
    createElement: (tag) => mockElement(`created-${tag}`),
  };
  return { doc, elements, chips };
}

async function setupForm({ openPicker } = {}) {
  const { doc, elements, chips } = buildMockDocument();
  const prevDocument = globalThis.document;
  globalThis.document = doc;
  const picker = await import('../expense-form-picker.js');
  picker.setupExpenseFormPickers({
    ...(openPicker ? { openPicker } : {}),
    getToday: () => FAKE_TODAY,
  });
  return { elements, chips, restore: () => { globalThis.document = prevDocument; } };
}

// ---------------------------------------------------------------------------
// Markup pins.
// ---------------------------------------------------------------------------
test('expense form polish: picker triggers replace the native selects in the markup', () => {
  const indexHtml = read('index.html');

  assert.match(indexHtml, /id="expenseCategoryTrigger" class="expense-picker-trigger" type="button" aria-haspopup="dialog" aria-controls="bottomSheetPicker"/);
  assert.match(indexHtml, /id="expenseCategoryTriggerLabel" class="expense-picker-trigger-label">Choose category</);
  assert.match(indexHtml, /id="expenseAreaTrigger" class="expense-picker-trigger" type="button" aria-haspopup="dialog" aria-controls="bottomSheetPicker"/);
  assert.match(indexHtml, /id="expenseAreaTriggerLabel" class="expense-picker-trigger-label">Whole business \(unallocated\)</);
  assert.match(indexHtml, /<select id="expenseCategory" name="category" required hidden>/);
  assert.match(indexHtml, /<select id="expenseArea" name="area" hidden>/);
  assert.ok(indexHtml.includes('class="expense-picker-trigger-chevron"'), 'both triggers carry the chevron');
});

test('expense form polish: Today / Yesterday chips sit next to the Payment date label', () => {
  const indexHtml = read('index.html');

  assert.match(indexHtml, /id="expenseDateChips"/);
  assert.match(indexHtml, /class="qc-date-chip" data-expense-date-chip="today" data-i18n="bdate_chip_today">Today</);
  assert.match(indexHtml, /class="qc-date-chip" data-expense-date-chip="yesterday" data-i18n="bdate_chip_yesterday">Yesterday</);
  // The chip labels reuse the QC modal's existing keys — no new key, no
  // parity move.
  const languageJs = read('nav-language.js');
  assert.ok(languageJs.includes("bdate_chip_today: 'Today'"));
  assert.ok(languageJs.includes("bdate_chip_yesterday: 'Yesterday'"));
});

// ---------------------------------------------------------------------------
// Behaviour: picker wiring through the injected seam + the fallback.
// ---------------------------------------------------------------------------
test('expense form polish: trigger opens the picker with live options; the pick writes back', async () => {
  const calls = [];
  const { elements, restore } = await setupForm({
    openPicker: (config) => { calls.push(config); },
  });
  try {
    // Initial labels mirror the selects at setup.
    assert.equal(elements.expenseCategoryTriggerLabel.textContent, 'Choose category');
    assert.equal(elements.expenseAreaTriggerLabel.textContent, 'Whole business (unallocated)');

    // Category trigger → picker with the live category list, current value.
    elements.expenseCategoryTrigger.click();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].title, 'Category');
    assert.deepEqual(calls[0].options, EXPENSE_CATEGORIES.map((name) => ({ value: name, label: name })));
    assert.equal(calls[0].value, '');

    // Picking a category writes the hidden select + dispatches change, so
    // the trigger label follows.
    calls[0].onSelect('Electricity');
    assert.equal(elements.expenseCategory.value, 'Electricity');
    assert.equal(elements.expenseCategoryTriggerLabel.textContent, 'Electricity');

    // Area trigger passes its own title and the live Area options —
    // including the empty-value unallocated row, a valid Area state.
    elements.expenseAreaTrigger.click();
    assert.equal(calls[1].title, 'Area / Mohalla');
    assert.deepEqual(calls[1].options, [
      { value: '', label: 'Whole business (unallocated)' },
      { value: 'Test Area Alpha', label: 'Test Area Alpha' },
      { value: 'Test Area Beta', label: 'Test Area Beta' },
    ]);
    assert.equal(calls[1].value, '');
    calls[1].onSelect('Test Area Beta');
    assert.equal(elements.expenseArea.value, 'Test Area Beta');
    assert.equal(elements.expenseAreaTriggerLabel.textContent, 'Test Area Beta');

    // A native change also flows into the trigger label.
    elements.expenseCategory.value = 'Repairs';
    elements.expenseCategory.dispatchEvent(new Event('change'));
    assert.equal(elements.expenseCategoryTriggerLabel.textContent, 'Repairs');
  } finally {
    restore();
  }
});

test('expense form polish: with the picker module present the trigger opens the picker (no fallback)', async () => {
  const { elements, restore } = await setupForm();
  try {
    // The selects start hidden (value stores); the triggers are visible.
    assert.equal(elements.expenseCategory.hidden, true);
    assert.equal(elements.expenseCategoryTrigger.hidden, false);
    elements.expenseCategoryTrigger.click();
    // Bottom-sheet picker (2026-12-06): the picker module now exists on
    // this tree, so the lazy dynamic import resolves and the real picker
    // opens — the fallback below only runs when the import rejects, so the
    // native select stays hidden and the trigger stays visible. (The mock
    // document has no picker sheet markup, so the real picker returns
    // immediately; the seam test above covers the pick write-through.)
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(elements.expenseCategory.hidden, true);
    assert.equal(elements.expenseCategoryTrigger.hidden, false);
    // The other trigger is untouched.
    assert.equal(elements.expenseAreaTrigger.hidden, false);
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------------------
// Build-graph pin: the picker module path is a VARIABLE, never a literal
// dynamic-import specifier.
// ---------------------------------------------------------------------------
test('expense form polish: picker module path is a variable import, never a literal specifier', () => {
  const pickerJs = read('expense-form-picker.js');

  // The constant holds the path; the import goes through it.
  assert.match(pickerJs, /const expensePickerModule = '\.\/bottom-sheet-picker\.js';/);
  assert.match(pickerJs, /await import\(expensePickerModule\)/);
  // NEGATIVE: a literal import of the picker path makes the build's
  // runtime-graph walker treat the not-yet-merged module as a hard
  // dependency and fail the build + every wiring / manifest / bundle test
  // that walks the graph (24 gate failures on the Field Work Orders
  // item, 2026-12-06).
  assert.doesNotMatch(pickerJs, /import\('\.\/bottom-sheet-picker\.js'\)/);
  assert.doesNotMatch(pickerJs, /import\("\.\/bottom-sheet-picker\.js"\)/);
  assert.doesNotMatch(pickerJs, /from '\.\/bottom-sheet-picker\.js'/);
});

// ---------------------------------------------------------------------------
// Behaviour: date chips set PKT dates; the lit chip follows the value.
// ---------------------------------------------------------------------------
test('expense form polish: chips set today / yesterday PKT dates', () => {
  assert.equal(computePaymentDateChip('today', FAKE_TODAY), FAKE_TODAY);
  assert.equal(computePaymentDateChip('yesterday', FAKE_TODAY), FAKE_YESTERDAY);
  assert.equal(paymentDateChipForDate(FAKE_TODAY, FAKE_TODAY), 'today');
  assert.equal(paymentDateChipForDate(FAKE_YESTERDAY, FAKE_TODAY), 'yesterday');
  assert.equal(paymentDateChipForDate(FAKE_OTHER, FAKE_TODAY), 'custom');
});

test('expense form polish: chip taps set the date and light the tapped chip', async () => {
  const { elements, chips, restore } = await setupForm();
  try {
    const [todayChip, yesterdayChip] = chips;
    todayChip.click();
    assert.equal(elements.expenseDate.value, FAKE_TODAY);
    assert.equal(todayChip.classList.contains('is-active'), true);
    assert.equal(yesterdayChip.classList.contains('is-active'), false);

    yesterdayChip.click();
    assert.equal(elements.expenseDate.value, FAKE_YESTERDAY);
    assert.equal(todayChip.classList.contains('is-active'), false);
    assert.equal(yesterdayChip.classList.contains('is-active'), true);
  } finally {
    restore();
  }
});

test('expense form polish: the lit chip follows the value however it was set', async () => {
  const { elements, chips, restore } = await setupForm();
  try {
    const [todayChip, yesterdayChip] = chips;
    // A hand-set non-today date (edit fill / prefill / draft restore)
    // lights no chip — never a stale lit "Today".
    elements.expenseDate.value = FAKE_OTHER;
    elements.expenseDate.dispatchEvent(new Event('change'));
    assert.equal(todayChip.classList.contains('is-active'), false);
    assert.equal(yesterdayChip.classList.contains('is-active'), false);

    // A hand-set today lights Today.
    elements.expenseDate.value = FAKE_TODAY;
    elements.expenseDate.dispatchEvent(new Event('change'));
    assert.equal(todayChip.classList.contains('is-active'), true);
    assert.equal(yesterdayChip.classList.contains('is-active'), false);
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------------------
// Date prefill: only when empty, and the draft restore wins.
// ---------------------------------------------------------------------------
test('expense form polish: date prefill only when empty, and the draft restore wins', () => {
  const appJs = read('app.js');

  // Guarded prefill in resetExpenseForm AND once at load — exactly two
  // sites, never unconditional.
  const guarded = appJs.match(/if\(expenseDateInput&&!expenseDateInput\.value\)expenseDateInput\.value=getPakistanLocalDate\(\);/g) || [];
  assert.equal(guarded.length, 2, 'prefill is guarded (reset + load), never unconditional');

  // The guarded prefill sits inside resetExpenseForm.
  const resetStart = appJs.indexOf('function resetExpenseForm() {');
  const resetEnd = appJs.indexOf('\n}', resetStart);
  assert.ok(resetStart >= 0 && resetEnd > resetStart, 'resetExpenseForm found');
  assert.match(appJs.slice(resetStart, resetEnd), /if\(expenseDateInput&&!expenseDateInput\.value\)expenseDateInput\.value=getPakistanLocalDate\(\);/);

  // Ordering: the load-time prefill + setup run after the Cancel
  // listener and before the draft wiring, and the draft restore runs
  // after the wiring — so a restored draft overwrites the prefill.
  const cancelAt = appJs.indexOf("$('#expenseCancel').addEventListener('click',resetExpenseForm);");
  const setupAt = appJs.indexOf('setupExpenseFormPickers({ getToday: getPakistanLocalDate });');
  const wireAt = appJs.indexOf("wireFormDraftAutosave($('#expenseForm')");
  const restoreAt = appJs.indexOf('expenseDraftController.restore();');
  assert.ok(cancelAt > 0 && setupAt > cancelAt, 'setup runs after the Cancel listener');
  assert.ok(wireAt > setupAt, 'draft wiring runs after the load-time prefill');
  assert.ok(restoreAt > wireAt, 'draft restore runs after wiring, so it wins over the prefill');

  // The draft restore syncs the trigger labels + chips explicitly
  // (restore sets fields directly, firing no 'change' event).
  assert.match(appJs, /onRestore: \(\) => \{[^}]*syncExpenseFormControls\(\);/s);
});

// ---------------------------------------------------------------------------
// CSS pins: focus ring, Notes, Record, triggers, chips row.
// ---------------------------------------------------------------------------
test('expense form polish: single focus ring, compact Notes, full-width Record', () => {
  const styles = read('styles.css');

  assert.match(styles, /#expenseForm input:focus,#expenseForm select:focus,#expenseForm textarea:focus\{outline:none;border-color:var\(--color-success\);box-shadow:0 0 0 3px rgba\(5,150,105,0\.14\)\}/);
  // The :focus-visible outline:none carries !important — Issue 229's global
  // :focus-visible baseline (Plan 589) sets outline with !important, so a
  // plain outline:none can never beat it and keyboard focus would keep the
  // old 3px green outline on top of the ring. The :focus rule needs none:
  // mouse focus never matches the global :focus-visible rule.
  assert.match(styles, /#expenseForm input:focus-visible,#expenseForm select:focus-visible,#expenseForm textarea:focus-visible\{outline:none !important;border-color:var\(--color-success\);box-shadow:0 0 0 3px rgba\(5,150,105,0\.14\)\}/);
  assert.ok(!/#expenseForm input:focus,#expenseForm select:focus,#expenseForm textarea:focus\{[^}]*!important/.test(styles), ':focus rule stays !important-free');
  // Buttons keep their own focus rule — the ring is for fields only.
  assert.ok(styles.includes('.primary-button:focus-visible'), 'buttons keep their own focus-visible rule');
  assert.match(styles, /#expenseNotes\{min-height:68px;resize:none\}/);
  // Rebase (2026-12-10, #1679 D5): the 44px rule is consolidated into the
  // single 46px rule — the Dec-6 PR's min-height:46px !important beats the
  // global 44px !important floor, so two #expenseSubmit rules would fight;
  // the Record stays full-width at the user-spec'd 46px.
  assert.match(styles, /#expenseSubmit\{width:100%;min-height:46px !important\}/); // G42d0 probe: demoting loses to the flagged 44px floor, flag stays
  assert.match(styles, /#expenseCancel\{width:100%\}/);
  assert.match(styles, /#expenseForm\{padding-bottom:var\(--space-6\)\}/);
  // G13u5 clip3: the label row also gains overflow-wrap:anywhere so a
  // long unbroken word cannot clip the row; layout declarations kept.
  assert.match(styles, /\.expense-date-label-row\{display:flex;align-items:center;justify-content:space-between;gap:var\(--space-2\);overflow-wrap:anywhere\}/);
  // Scoped by id, not by a compound selector on the QC chips container
  // class: the backdated-payment-helper test slices styles.css from the
  // first occurrence of that container selector, so a compound selector
  // would move that anchor to the top of the file and break its
  // no-new-hex assertion.
  assert.match(styles, /#expenseDateChips\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\);margin-top:0\}/);
});

test('expense form polish: picker triggers mirror the Field Work Orders triggers', () => {
  const styles = read('styles.css');

  assert.match(styles, /\.expense-picker-trigger\{[^}]*min-height:44px;[^}]*padding:var\(--space-2\) var\(--space-3\);[^}]*border-radius:var\(--radius-xs\);/);
  assert.match(styles, /\.expense-picker-trigger-label\{[^}]*white-space:nowrap;[^}]*text-overflow:ellipsis;?\}/);
  assert.match(styles, /\[data-theme="dark"\] \.expense-picker-trigger\{[^}]*background:rgb\(25 46 39\);/); // G42am: same value, modern rgb spelling
});

// ---------------------------------------------------------------------------
// FAB: hidden on the whole Expenses screen.
// ---------------------------------------------------------------------------
test('expense form polish: FAB hides on the Expenses screen', async () => {
  const navJs = read('nav.js');

  assert.match(navJs, /const isExpensesScreen = String\(screen \|\| ''\)\.toLowerCase\(\) === 'expenses';/);
  // Home Budget rebase (onto the #1696 merge): the Home Budget flag joined
  // the same toggle between Inbox and Expenses — both screens suppress the
  // FAB, and the order follows the const declarations.
  // Standalone Wada section (2026-12-08, prep D7): the Wada flag joins the
  // same toggle between Inbox and Home Budget — the Wada screen suppresses
  // the FAB too, and the order follows the const declarations.
  // Dedicated Installations section (Phase 11, D4): the Installations
  // flag joins the same toggle after Wada — the Installations screen
  // suppresses the FAB too, and the order follows the const declarations.
  assert.match(navJs, /is-suppressed', isMoreOpen \|\| hasOpenDialog \|\| isTransactionsScreen \|\| isPaymentsInboxScreen \|\| isWadaScreen \|\| isInstallationsScreen \|\| isHomeBudgetScreen \|\| isExpensesScreen\)/);

  // Behaviour: the speed dial suppresses on 'expenses' and not elsewhere.
  const speedDial = mockElement('mobileSpeedDial');
  const container = mockElement('mobileBottomNav');
  container.querySelectorAll = () => [];
  const doc = {
    getElementById: (id) => (id === 'mobileSpeedDial' ? speedDial : null),
    querySelector: (selector) => {
      if (selector === '.mobile-bottom-nav') return container;
      return null;
    },
    querySelectorAll: () => [],
  };
  const prevDocument = globalThis.document;
  globalThis.document = doc;
  try {
    const { syncMobileBottomNav } = await import('../nav.js');
    syncMobileBottomNav('expenses');
    assert.equal(speedDial.classList.contains('is-suppressed'), true);
    syncMobileBottomNav('customers');
    assert.equal(speedDial.classList.contains('is-suppressed'), false);
    syncMobileBottomNav('transactions');
    assert.equal(speedDial.classList.contains('is-suppressed'), true);
  } finally {
    globalThis.document = prevDocument;
  }
});
