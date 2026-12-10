/**
 * expenses-filter-picker.test.js — Expenses 6-screens polish, D3 picker
 * wiring at rebase (2026-12-10).
 *
 * The month / category / roznamcha filter selects open the reusable
 * Light Emerald Bottom-Sheet Picker instead of Android's dark native
 * popup (variable dynamic import + injected `openPicker` seam +
 * native-select fallback — the picker module exists on this tree).
 * Options are re-read from the live select options at open time, never
 * cached; the "all" row stays a valid pick for every filter. No new
 * i18n keys, no new hex — the titles are plain strings, so parity is
 * unchanged by this wiring. No bare parity digits anywhere in this file
 * (plan591 G5a sweep rule).
 * Synthetic data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(repoRoot, name), 'utf8');

// ---------------------------------------------------------------------------
// Mock DOM (mirrors the expense-form-polish test's pattern): plain objects
// with the listeners / dataset / classList surface setupExpenseFilterPickers
// touches. Selects keep value <-> selectedIndex in sync, the way the real
// DOM does.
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

  // Mirror the shipped markup's options + defaults. The selects start
  // hidden (value stores) — the triggers are the visible controls.
  const monthSelect = register(mockSelect('expenseMonthFilter', [
    ['all', 'All months'],
    ['2026-12', 'December 2026'],
    ['2026-11', 'November 2026'],
  ], 'all'));
  monthSelect.hidden = true;
  const categorySelect = register(mockSelect('expenseCategoryFilter', [
    ['all', 'All categories'],
    ['Electricity', 'Electricity'],
    ['Repairs', 'Repairs'],
  ], 'all'));
  categorySelect.hidden = true;
  const roznamchaSelect = register(mockSelect('expenseRoznamchaCategoryFilter', [
    ['all', 'All roznamcha categories'],
    ['Test Category', 'Test Category'],
  ], 'all'));
  roznamchaSelect.hidden = true;
  register(mockElement('expenseMonthFilterTrigger'));
  register(mockElement('expenseMonthFilterTriggerLabel'));
  register(mockElement('expenseCategoryFilterTrigger'));
  register(mockElement('expenseCategoryFilterTriggerLabel'));
  register(mockElement('expenseRoznamchaCategoryFilterTrigger'));
  register(mockElement('expenseRoznamchaCategoryFilterTriggerLabel'));

  const doc = {
    getElementById: (id) => elements[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => mockElement(`created-${tag}`),
  };
  return { doc, elements };
}

async function setupFilters({ openPicker } = {}) {
  const { doc, elements } = buildMockDocument();
  const prevDocument = globalThis.document;
  globalThis.document = doc;
  const picker = await import('../expense-filter-picker.js');
  picker.setupExpenseFilterPickers({
    ...(openPicker ? { openPicker } : {}),
  });
  return { elements, restore: () => { globalThis.document = prevDocument; } };
}

// ---------------------------------------------------------------------------
// Markup pins.
// ---------------------------------------------------------------------------
test('expense filter picker: triggers replace the native filter selects in the markup', () => {
  const indexHtml = read('index.html');

  assert.match(indexHtml, /id="expenseMonthFilterTrigger" class="expense-picker-trigger" type="button" aria-haspopup="dialog" aria-controls="bottomSheetPicker"/);
  assert.match(indexHtml, /id="expenseMonthFilterTriggerLabel" class="expense-picker-trigger-label">All months</);
  assert.match(indexHtml, /id="expenseCategoryFilterTrigger" class="expense-picker-trigger" type="button" aria-haspopup="dialog" aria-controls="bottomSheetPicker"/);
  assert.match(indexHtml, /id="expenseCategoryFilterTriggerLabel" class="expense-picker-trigger-label">All categories</);
  assert.match(indexHtml, /id="expenseRoznamchaCategoryFilterTrigger" class="expense-picker-trigger" type="button" aria-haspopup="dialog" aria-controls="bottomSheetPicker"/);
  assert.match(indexHtml, /id="expenseRoznamchaCategoryFilterTriggerLabel" class="expense-picker-trigger-label">All roznamcha categories</);
  assert.match(indexHtml, /<select id="expenseMonthFilter" class="table-filter-select" aria-label="Filter by month" hidden>/);
  assert.match(indexHtml, /<select id="expenseCategoryFilter" class="table-filter-select" aria-label="Filter by expense category" hidden>/);
  assert.match(indexHtml, /<select id="expenseRoznamchaCategoryFilter" class="table-filter-select" aria-label="Filter by roznamcha category" data-i18n-aria-label="exp_roznamcha_category_label" hidden>/);
  assert.ok(indexHtml.includes('class="expense-picker-trigger-chevron"'), 'all three triggers carry the chevron');
});

// ---------------------------------------------------------------------------
// Behaviour: picker wiring through the injected seam + the fallback.
// ---------------------------------------------------------------------------
test('expense filter picker: trigger opens the picker with live options; the pick writes back', async () => {
  const calls = [];
  const { elements, restore } = await setupFilters({
    openPicker: (config) => { calls.push(config); },
  });
  try {
    // Initial labels mirror the selects at setup.
    assert.equal(elements.expenseMonthFilterTriggerLabel.textContent, 'All months');
    assert.equal(elements.expenseCategoryFilterTriggerLabel.textContent, 'All categories');
    assert.equal(elements.expenseRoznamchaCategoryFilterTriggerLabel.textContent, 'All roznamcha categories');

    // Month trigger → picker with the live month list, current value.
    elements.expenseMonthFilterTrigger.click();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].title, 'Month');
    assert.deepEqual(calls[0].options, [
      { value: 'all', label: 'All months' },
      { value: '2026-12', label: 'December 2026' },
      { value: '2026-11', label: 'November 2026' },
    ]);
    assert.equal(calls[0].value, 'all');

    // Picking a month writes the hidden select + dispatches change, so
    // the trigger label follows.
    calls[0].onSelect('2026-11');
    assert.equal(elements.expenseMonthFilter.value, '2026-11');
    assert.equal(elements.expenseMonthFilterTriggerLabel.textContent, 'November 2026');

    // Category trigger passes its own title and the live category
    // options — including the "all" row, a valid filter state.
    elements.expenseCategoryFilterTrigger.click();
    assert.equal(calls[1].title, 'Category');
    assert.deepEqual(calls[1].options, [
      { value: 'all', label: 'All categories' },
      { value: 'Electricity', label: 'Electricity' },
      { value: 'Repairs', label: 'Repairs' },
    ]);
    assert.equal(calls[1].value, 'all');
    calls[1].onSelect('Repairs');
    assert.equal(elements.expenseCategoryFilter.value, 'Repairs');
    assert.equal(elements.expenseCategoryFilterTriggerLabel.textContent, 'Repairs');

    // Roznamcha trigger passes its own title and the live roznamcha
    // options — including the "all" row, a valid filter state.
    elements.expenseRoznamchaCategoryFilterTrigger.click();
    assert.equal(calls[2].title, 'Roznamcha category');
    assert.deepEqual(calls[2].options, [
      { value: 'all', label: 'All roznamcha categories' },
      { value: 'Test Category', label: 'Test Category' },
    ]);
    assert.equal(calls[2].value, 'all');
    calls[2].onSelect('Test Category');
    assert.equal(elements.expenseRoznamchaCategoryFilter.value, 'Test Category');
    assert.equal(elements.expenseRoznamchaCategoryFilterTriggerLabel.textContent, 'Test Category');

    // A native change also flows into the trigger label.
    elements.expenseCategoryFilter.value = 'Electricity';
    elements.expenseCategoryFilter.dispatchEvent(new Event('change'));
    assert.equal(elements.expenseCategoryFilterTriggerLabel.textContent, 'Electricity');
  } finally {
    restore();
  }
});

test('expense filter picker: with the picker module present the trigger opens the picker (no fallback)', async () => {
  const { elements, restore } = await setupFilters();
  try {
    // The selects start hidden (value stores); the triggers are visible.
    assert.equal(elements.expenseMonthFilter.hidden, true);
    assert.equal(elements.expenseMonthFilterTrigger.hidden, false);
    elements.expenseMonthFilterTrigger.click();
    // Bottom-sheet picker (2026-12-06): the picker module now exists on
    // this tree, so the lazy dynamic import resolves and the real picker
    // opens — the fallback below only runs when the import rejects, so the
    // native select stays hidden and the trigger stays visible. (The mock
    // document has no picker sheet markup, so the real picker returns
    // immediately; the seam test above covers the pick write-through.)
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(elements.expenseMonthFilter.hidden, true);
    assert.equal(elements.expenseMonthFilterTrigger.hidden, false);
    // The other triggers are untouched.
    assert.equal(elements.expenseCategoryFilterTrigger.hidden, false);
    assert.equal(elements.expenseRoznamchaCategoryFilterTrigger.hidden, false);
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------------------
// Build-graph pin: the picker module path is a VARIABLE, never a literal
// dynamic-import specifier.
// ---------------------------------------------------------------------------
test('expense filter picker: picker module path is a variable import, never a literal specifier', () => {
  const pickerJs = read('expense-filter-picker.js');

  // The constant holds the path; the import goes through it.
  assert.match(pickerJs, /const expenseFilterPickerModule = '\.\/bottom-sheet-picker\.js';/);
  assert.match(pickerJs, /await import\(expenseFilterPickerModule\)/);
  // NEGATIVE: a literal import of the picker path makes the build's
  // runtime-graph walker treat the module as a hard dependency and fail
  // the build + every wiring / manifest / bundle test that walks the
  // graph (24 gate failures on the Field Work Orders item, 2026-12-06).
  assert.doesNotMatch(pickerJs, /import\('\.\/bottom-sheet-picker\.js'\)/);
  assert.doesNotMatch(pickerJs, /import\("\.\/bottom-sheet-picker\.js"\)/);
  assert.doesNotMatch(pickerJs, /from '\.\/bottom-sheet-picker\.js'/);
});

// ---------------------------------------------------------------------------
// app.js wiring: setup at load + label sync in renderExpenses.
// ---------------------------------------------------------------------------
test('expense filter picker: app.js wires the setup at load and syncs labels in renderExpenses', () => {
  const appJs = read('app.js');

  assert.ok(appJs.includes("import { setupExpenseFilterPickers, syncExpenseFilterTriggers } from './expense-filter-picker.js';"),
    'app.js imports the filter picker module');
  // Ordering: the filter setup runs right after the form-picker setup at
  // load, so the triggers exist before the first renderExpenses.
  const formSetupAt = appJs.indexOf('setupExpenseFormPickers({ getToday: getPakistanLocalDate });');
  const filterSetupAt = appJs.indexOf('setupExpenseFilterPickers();', formSetupAt);
  assert.ok(formSetupAt > 0 && filterSetupAt > formSetupAt, 'filter setup runs after the form-picker setup at load');
  // The label sync runs inside renderExpenses, after the roznamcha
  // rebuild (month + roznamcha options are rebuilt there).
  const renderStart = appJs.indexOf('function renderExpenses() {');
  const rozRebuildAt = appJs.indexOf("expenseRoznamchaCategoryFilter = expenseRoznamchaCategorySelect.value;", renderStart);
  const syncAt = appJs.indexOf('syncExpenseFilterTriggers();', rozRebuildAt);
  assert.ok(renderStart > 0 && rozRebuildAt > renderStart && syncAt > rozRebuildAt,
    'renderExpenses re-syncs the filter trigger labels after the roznamcha rebuild');
});
