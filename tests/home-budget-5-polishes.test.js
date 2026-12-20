// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// Home Budget 5 enhancements (merges 28th).
//
// D1 36px 🏠 badge beside the router header title (Home Budget only).
// D2 the floating "+" FAB hides on the Home Budget screen; the right KPI
//    shows the CURRENT month total when All months is selected (no more
//    duplicate all-time total).
// D3 KPI numbers left-aligned with a 3px top accent bar each; month rows are
//    tappable buttons with a proportional bar.
// D4 filter selects share one row at phone width; Clear only when a filter
//    or a search query is active; a Top Categories strip shows the top 4
//    spending categories for the current scope.
// D5 the month + category filters open through the Light Bottom-Sheet Picker
//    (variable dynamic import + native fallback); entry dates read
//    "8 Dec 2026", actions sit at the right, Edit is soft green with a ✏️,
//    Delete is soft red with a 🗑️, and each card carries a 3px indigo left
//    accent bar. The scroll-top button hides on Home Budget too (D7).
//
// Source-text pins for the render wiring (the ledger logic lives in
// tests/home-budget.test.js); the FAB behaviour itself is covered by
// tests/mobile-nav.test.js. No key counts are asserted here.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shortMonthName, titleCaseText } from '../home-budget.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const appJs = read('app.js');
const navJs = read('nav.js');
const routerJs = read('screen-router.js');
const routerCss = read('screen-router.css');
const stylesCss = read('styles.css');
const indexHtml = read('index.html');
const pickerJs = read('home-budget-picker.js');
const homeBudgetJs = read('home-budget.js');

test('shortMonthName reads "Dec 2026" and passes invalid input through', () => {
  assert.equal(shortMonthName('2026-12'), 'Dec 2026');
  assert.equal(shortMonthName('2026-01'), 'Jan 2026');
  assert.equal(shortMonthName('2024-02'), 'Feb 2024');
  // Invalid months never throw and never reformat — the raw value survives.
  assert.equal(shortMonthName('2026-13'), '2026-13');
  assert.equal(shortMonthName('2026-00'), '2026-00');
  assert.equal(shortMonthName('not-a-month'), 'not-a-month');
  assert.equal(shortMonthName(''), '');
  assert.equal(shortMonthName(null), null);
  assert.equal(shortMonthName(undefined), undefined);
});

test('titleCaseText cases stored category labels without touching the value', () => {
  assert.equal(titleCaseText('EASY PAISA LOAN'), 'Easy Paisa Loan');
  assert.equal(titleCaseText('Balla shop'), 'Balla Shop');
  assert.equal(titleCaseText('BIKE FEUL'), 'Bike Feul');
  assert.equal(titleCaseText('already Title'), 'Already Title');
  assert.equal(titleCaseText(''), '');
  assert.equal(titleCaseText(null), null);
  assert.equal(titleCaseText(undefined), undefined);
});

test('D1: only the Home Budget route carries a badge, and the header toggles it', () => {
  assert.equal((routerJs.match(/badge: '/g) || []).length, 1, 'exactly one route has a badge');
  assert.ok(routerJs.includes("badge: '🏠'"), 'homeBudget route carries the house badge');
  assert.ok(routerJs.includes('badge: spec.badge ?? null'), 'header spec passes the badge through');
  assert.ok(routerJs.includes('id="srScreenBadge"'), 'header markup has the badge span');
  assert.ok(routerJs.includes('badgeEl.hidden = !spec.badge'), 'apply() hides the badge on other screens');
  assert.ok(routerCss.includes('.sr-title-row { display: flex;'), 'title row is a flex line');
  assert.ok(routerCss.includes('width: 36px; height: 36px;'), 'badge is 36px square');
  assert.ok(routerCss.includes('background: var(--qc-purple-bg);'), 'badge uses the purple token (bare var — no hex fallback, so the screen-router.css hex ratchet stays at 9 (G42b); the token is defined in tokens.css)');
  // G44a: scoped guard removed; nav.css bare [hidden] important guard hides it.
  assert.ok(!routerCss.includes('.sr-screen-badge[hidden]'), 'badge hides via the bare hidden guard when the spec has none');
});

test('D2: the FAB suppression names homeBudget', () => {
  assert.ok(navJs.includes("const isHomeBudgetScreen = String(screen || '').toLowerCase() === 'homebudget';"), 'homeBudget is a suppression screen');
  assert.ok(navJs.includes('isHomeBudgetScreen'), 'toggle includes the Home Budget flag');
});

test('D2: the right KPI shows the current month total when All months is selected', () => {
  assert.ok(appJs.includes('pakistanMonthNow'), 'current PKT month is computed');
  // pakistanMonthNow is already imported from complaint-register.js (:267)
  // with the same "YYYY-MM in Pakistan time" meaning — it must NOT also be
  // imported from home-budget.js, or the build fails on a duplicate symbol.
  const homeBudgetImport = appJs.match(/import \{[^}]*\} from '\.\/home-budget\.js\?v=[^']+';/)[0];
  assert.ok(!homeBudgetImport.includes('pakistanMonthNow'), 'no duplicate pakistanMonthNow import from home-budget.js');
  assert.ok(appJs.includes('const currentMonthRow = summary.months.find(row => row.month === currentMonth);'), 'current month row is looked up');
  assert.ok(appJs.includes("homeBudgetMonthFilter === 'all' ? (currentMonthRow?.total ?? 0)"), 'the all-branch feeds the current month total, not the all-time total');
  assert.ok(appJs.includes("monthLabel.textContent = homeBudgetMonthFilter === 'all' ? 'Current month total' : 'Selected month total';"), 'label switches with the filter');
  assert.ok(appJs.includes('monthHelp.textContent = homeBudgetMonthFilter === \'all\' ? shortMonthName(currentMonth) : monthName(homeBudgetMonthFilter);'), 'subtext is the short current month when All months');
  assert.ok(indexHtml.includes('id="homeBudgetMonthLabel"'), 'the KPI label has an id so render can switch it');
  // A current month with no entries shows PKR 0 (the ?? 0 above), never a
  // stale month total — and the all-time total is never fed to the right
  // card when the filter is 'all'.
  assert.ok(!appJs.includes("homeBudgetMonthFilter === 'all' ? summary.allTimeTotal"), 'the duplicate all-time feed is gone');
});

test('D3: KPI numbers left-align with a 3px top accent bar each', () => {
  // The shared .phase3-metric strong rule right-aligns every KPI number;
  // the id-scoped override restores left alignment for Home Budget only.
  assert.ok(stylesCss.includes('#homeBudgetView .phase3-metric strong{text-align:start}'), 'scoped start-align override (G13x7 logical)');
  assert.ok(stylesCss.includes('#homeBudgetView .phase3-metric:first-child{border-top:3px solid var(--qc-indigo-text)}'), 'All-time accent is indigo');
  assert.ok(stylesCss.includes('#homeBudgetView .phase3-metric:nth-child(2){border-top:3px solid var(--roster-teal-800)}'), 'Selected-month accent is teal');
});

test('D3: month rows are tappable buttons with a proportional bar', () => {
  assert.ok(appJs.includes('<button type="button" class="home-budget-month-row" data-home-budget-month="'), 'month rows are buttons');
  assert.ok(appJs.includes('class="home-budget-month-bar"'), 'each row carries a bar');
  assert.ok(appJs.includes('const maxTotal = summary.months.reduce((max, row) => Math.max(max, row.total), 0);'), 'bar scale is the max month total');
  assert.ok(appJs.includes("aria-pressed=\"${active ? 'true' : 'false'}\""), 'the active month is marked pressed');
  assert.ok(appJs.includes('homeBudgetMonthFilter = button.dataset.homeBudgetMonth;'), 'tap sets the month filter');
  assert.ok(appJs.includes("document.getElementById('homeBudgetEntriesCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });"), 'tap scrolls the ledger into view');
  assert.ok(indexHtml.includes('id="homeBudgetEntriesCard"'), 'the entries card has an id to scroll to');
  assert.ok(stylesCss.includes('button.home-budget-month-row{min-height:0 !important;'), 'the row button resets the 44px floor (scoped !important exception)');
  assert.ok(stylesCss.includes('.home-budget-month-bar{display:block;flex:1 1 100%;height:4px;'), 'the bar is a thin full-width strip');
  assert.ok(stylesCss.includes('.home-budget-month-bar>span{display:block;height:100%;'), 'the bar fill spans its width');
});

test('D4: filter selects share one row at phone width; Clear hides when idle', () => {
  assert.ok(stylesCss.includes('#homeBudgetFilterToolbar{flex-direction:row;flex-wrap:wrap}'), 'toolbar is a row at phone width');
  assert.ok(stylesCss.includes('#homeBudgetFilterToolbar>.table-filter-group:not(.search-group){flex:1 1 0;min-width:0;width:auto}'), 'month + category share the row');
  assert.ok(stylesCss.includes('#homeBudgetFilterToolbar>.table-filter-group.search-group{flex:1 1 100%}'), 'search wraps below');
  assert.ok(appJs.includes("clearBtn.hidden = homeBudgetMonthFilter === 'all' && homeBudgetCategoryFilter === 'all' && !homeBudgetSearchQuery"), 'Clear hides when no filter or query is active');
});

test('D4: Top Categories strip shows the top 4 for the current scope', () => {
  assert.ok(indexHtml.includes('id="homeBudgetTopCategoriesCard"'), 'strip section exists below Monthly totals');
  assert.ok(indexHtml.includes('id="homeBudgetTopCategories"'), 'strip list exists');
  assert.ok(appJs.includes('const scopedCategories = summarizeHomeBudget(scoped).categories.slice(0, 4);'), 'top 4, sorted highest-first by the summary');
  assert.ok(appJs.includes("const scoped = homeBudgetMonthFilter === 'all' ? entries : filterHomeBudget(entries, { month: homeBudgetMonthFilter });"), 'scope follows the month filter');
  assert.ok(appJs.includes('topCategoriesCard.hidden = scopedCategories.length === 0;'), 'strip hides when the scope has no entries');
  assert.ok(appJs.includes("HOME_BUDGET_CATEGORY_ICONS[row.category] ?? '🧾'"), 'known categories get an icon, customs get the receipt glyph');
  assert.ok(appJs.includes("titleCaseText(row.category)"), 'pill names are Title-Cased');
  assert.ok(stylesCss.includes('.home-budget-category-pills{list-style:none;'), 'pills are a wrapping flex row');
  assert.ok(stylesCss.includes('.home-budget-category-pill{display:inline-flex;'), 'each pill is a compact rounded chip');
});

test('D5: picker wiring uses a variable import + seam + native fallback', () => {
  assert.ok(pickerJs.includes("const homeBudgetPickerModule = './bottom-sheet-picker.js';"), 'the module path rides in a variable');
  assert.ok(pickerJs.includes('await import(homeBudgetPickerModule)'), 'the dynamic import goes through the variable');
  assert.ok(!/import\(\s*['"]/.test(pickerJs), 'no literal dynamic-import specifier anywhere in the wiring module');
  assert.ok(!/import\(\s*['"]\.\/bottom-sheet-picker\.js['"]/.test(appJs), 'app.js never dynamically imports the picker path literally');
  // Bottom-sheet picker (2026-12-06): app.js now statically imports the
  // picker module for the month sheet (the module exists, so the static
  // import is a hard dependency by design) — the ban above is on a literal
  // DYNAMIC specifier only, which the build walker treats as a hard
  // dependency (see the wiring module's WHY A VARIABLE comment).
  assert.ok(appJs.includes("import { openSheetElements, closeSheetElements, pickerRowsHtml } from './bottom-sheet-picker.js';"), 'app.js statically imports the picker sheet primitives for the month sheet');
  assert.ok(pickerJs.includes("homeBudgetOpenPicker = typeof openPicker === 'function' ? openPicker : null;"), 'injected openPicker seam');
  assert.ok(pickerJs.includes('select.hidden = false;'), 'fallback unhides the native select');
  assert.ok(pickerJs.includes('trigger.hidden = true;'), 'fallback hides the trigger once the select takes over');
  assert.ok(pickerJs.includes("document.getElementById('bottomSheetPicker')"), 'sheet-markup guard: no import attempt when the sheet is absent');
  assert.ok(pickerJs.includes("setupHomeBudgetPickers"), 'setup entry point exists');
  assert.ok(appJs.includes("import { setupHomeBudgetPickers, syncHomeBudgetPickerTriggers } from './home-budget-picker.js';"), 'app.js imports the wiring');
  assert.ok(appJs.includes('setupHomeBudgetPickers();'), 'app.js wires the triggers at module level');
  assert.ok(appJs.includes('syncHomeBudgetPickerTriggers();'), 'render syncs the trigger labels');
  // The ADD-form category select is never picker-wired — only the two
  // FILTER selects are. (The filter id contains the form id as a prefix,
  // so the pin matches the exact quoted id.)
  assert.ok(!pickerJs.includes("homeBudgetEl('homeBudgetCategory')"), 'the ADD-form select is untouched');
});

test('D5: month + category triggers sit in the toolbar with hidden selects', () => {
  assert.ok(indexHtml.includes('id="homeBudgetMonthTrigger"'), 'month trigger exists');
  assert.ok(indexHtml.includes('id="homeBudgetCategoryTrigger"'), 'category trigger exists');
  assert.ok(indexHtml.includes('id="homeBudgetMonthTriggerLabel"'), 'month trigger has a label span');
  assert.ok(indexHtml.includes('id="homeBudgetCategoryTriggerLabel"'), 'category trigger has a label span');
  assert.ok(indexHtml.includes('aria-controls="bottomSheetPicker"'), 'triggers point at the picker sheet');
  assert.ok(indexHtml.includes('<select id="homeBudgetMonthFilter" class="table-filter-select" aria-label="Filter by month" hidden>'), 'month select stays as the hidden value store');
  assert.ok(indexHtml.includes('<select id="homeBudgetCategoryFilter" class="table-filter-select" aria-label="Filter by home expense category" hidden>'), 'category select stays as the hidden value store');
  assert.ok(stylesCss.includes('.home-budget-picker-trigger{display:flex;'), 'trigger looks like a select row');
  assert.ok(stylesCss.includes('[data-theme="dark"] .home-budget-picker-trigger{'), 'trigger has a dark rule');
  assert.ok(appJs.includes('data-count="${summary.count}"'), 'picker options carry counts from the summary');
});

test('D7: the scroll-top button hides on Home Budget', () => {
  assert.ok(navJs.includes("String(document.body?.dataset?.screen || '').toLowerCase() !== 'homebudget'"), 'the scroll-idle check excludes Home Budget');
  assert.ok(navJs.includes("document.getElementById('scrollTopButton')"), 'syncMobileBottomNav touches the scroll-top button');
  assert.ok(navJs.includes("scrollTopBtn.hidden = true;"), 'entering Home Budget hides it at once');
});

test('D8 + D9: readable dates, compact green Edit + soft-red Delete with icons', () => {
  assert.ok(appJs.includes('${escapeHtml(formatDisplayDate(entry.date))}'), 'card date uses the shared display formatter');
  assert.ok(appJs.includes('formatDisplayDate(row.date)}'), 'delete-confirm subject uses the formatter');
  assert.ok(!appJs.includes('formatHomeBudgetDate'), 'the old branch formatter is gone from app.js');
  assert.ok(!homeBudgetJs.includes('formatHomeBudgetDate'), 'the old branch formatter is gone from home-budget.js');
  assert.ok(appJs.includes('✏️ Edit</button>'), 'Edit carries a pencil');
  // Global delete-icon sweep (2026-12-10): the bare 🗑️ literal is
  // normalised to the del-emoji span — same waste basket, same label.
  assert.ok(appJs.includes('<span class="del-emoji" aria-hidden="true">🗑️</span>Delete</button>'), 'Delete carries a waste basket');
  // G13w8: accent moved to the logical inline-start edge so Urdu/RTL mirrors it.
  assert.ok(stylesCss.includes('border-inline-start:3px solid var(--qc-indigo-text)'), 'card inline-start accent bar is indigo');
  assert.ok(stylesCss.includes('.home-budget-item-actions{display:flex;gap:6px;margin-top:var(--space-2-5);flex-wrap:wrap;justify-content:flex-end}'), 'actions sit at the right with a 6px gap');
  assert.ok(stylesCss.includes('.home-budget-item-actions [data-edit-home-budget]{min-height:32px !important;height:32px;'), 'Edit is compact 32px (scoped !important exception)');
  assert.ok(stylesCss.includes('background:var(--ds-success-bg);border-color:var(--color-success-border-soft);color:var(--ds-success)'), 'Edit is soft green');
  assert.ok(stylesCss.includes('.home-budget-item-actions [data-delete-home-budget]{min-height:32px !important;height:32px;'), 'Delete is compact 32px (scoped !important exception)');
  assert.ok(stylesCss.includes('background:var(--ds-footer-bad);border-color:var(--color-danger-border-soft);color:var(--ds-danger-strong)'), 'Delete is the user-spec’d soft red');
});

// ---------------------------------------------------------------------------
// Behaviour: picker wiring through the injected seam + the fallback.
// Mock DOM mirrors the expense-form-polish test's pattern: plain objects
// with the listeners / dataset / classList surface setupHomeBudgetPickers
// touches. Selects keep value <-> selectedIndex in sync, the way the real
// DOM does. Fixtures are pattern-fake only.
// ---------------------------------------------------------------------------
function mockElement(id) {
  const classes = new Set();
  const el = {
    id,
    hidden: false,
    value: '',
    textContent: '',
    dataset: {},
    _listeners: {},
    _focused: false,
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
    focus() { this._focused = true; },
  };
  return el;
}

function mockSelect(id, optionTriples, initialValue) {
  const el = mockElement(id);
  let _value = initialValue;
  el.options = optionTriples.map(([value, textContent, count]) => ({
    value,
    textContent,
    dataset: count === undefined ? {} : { count: String(count) },
  }));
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

function buildMockDocument({ withSheet = false } = {}) {
  const elements = {};
  const register = (el) => { elements[el.id] = el; return el; };

  // Pattern-fake ledger scope: 8 entries, 3 in Dec, 5 in Nov.
  const monthSelect = register(mockSelect('homeBudgetMonthFilter', [
    ['all', 'All months', 8],
    ['2026-12', 'December 2026', 3],
    ['2026-11', 'November 2026', 5],
  ], 'all'));
  monthSelect.hidden = true;
  const categorySelect = register(mockSelect('homeBudgetCategoryFilter', [
    ['all', 'All categories', 8],
    ['Balla shop', 'Balla shop', 2],
    ['Electricity bill', 'Electricity bill', 3],
  ], 'all'));
  categorySelect.hidden = true;
  register(mockElement('homeBudgetMonthTrigger'));
  register(mockElement('homeBudgetMonthTriggerLabel'));
  register(mockElement('homeBudgetCategoryTrigger'));
  register(mockElement('homeBudgetCategoryTriggerLabel'));
  if (withSheet) register(mockElement('bottomSheetPicker'));

  const doc = {
    getElementById: (id) => elements[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  return { doc, elements };
}

async function setupPickers({ openPicker, withSheet = false } = {}) {
  const { doc, elements } = buildMockDocument({ withSheet });
  const prevDocument = globalThis.document;
  globalThis.document = doc;
  const picker = await import('../home-budget-picker.js');
  picker.setupHomeBudgetPickers({
    ...(openPicker ? { openPicker } : {}),
  });
  return { elements, restore: () => { globalThis.document = prevDocument; } };
}

test('D5: trigger opens the picker with live options; the pick writes back', async () => {
  const calls = [];
  const changes = [];
  const { elements, restore } = await setupPickers({
    openPicker: (config) => { calls.push(config); },
  });
  try {
    // Initial labels mirror the selects at setup, Title-Cased.
    assert.equal(elements.homeBudgetMonthTriggerLabel.textContent, 'All Months');
    assert.equal(elements.homeBudgetCategoryTriggerLabel.textContent, 'All Categories');

    elements.homeBudgetMonthFilter.addEventListener('change', () => changes.push(elements.homeBudgetMonthFilter.value));

    // Month trigger → picker with the live month list, counts, current value.
    elements.homeBudgetMonthTrigger.click();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].title, 'Month');
    assert.deepEqual(calls[0].options, [
      { value: 'all', label: 'All Months', count: 8 },
      { value: '2026-12', label: 'December 2026', count: 3 },
      { value: '2026-11', label: 'November 2026', count: 5 },
    ]);
    assert.equal(calls[0].value, 'all');

    // Picking a month writes the hidden select + dispatches change, so the
    // trigger label follows.
    calls[0].onSelect('2026-11');
    assert.equal(elements.homeBudgetMonthFilter.value, '2026-11');
    assert.deepEqual(changes, ['2026-11']);
    assert.equal(elements.homeBudgetMonthTriggerLabel.textContent, 'November 2026');

    // Category trigger passes its own title and the live category list.
    elements.homeBudgetCategoryTrigger.click();
    assert.equal(calls[1].title, 'Category');
    assert.deepEqual(calls[1].options, [
      { value: 'all', label: 'All Categories', count: 8 },
      { value: 'Balla shop', label: 'Balla Shop', count: 2 },
      { value: 'Electricity bill', label: 'Electricity Bill', count: 3 },
    ]);
    assert.equal(calls[1].value, 'all');
  } finally {
    restore();
  }
});

test('D5: no sheet markup means the native select takes over at once', async () => {
  const { elements, restore } = await setupPickers();
  try {
    assert.equal(elements.homeBudgetMonthFilter.hidden, true);
    assert.equal(elements.homeBudgetMonthTrigger.hidden, false);

    elements.homeBudgetMonthTrigger.click();
    assert.equal(elements.homeBudgetMonthFilter.hidden, false, 'fallback unhides the select');
    assert.equal(elements.homeBudgetMonthTrigger.hidden, true, 'fallback hides the trigger');
    assert.equal(elements.homeBudgetMonthFilter._focused, true, 'fallback focuses the select');
  } finally {
    restore();
  }
});

test('D5: with the picker module present the trigger opens the picker (no fallback)', async () => {
  // The sheet exists (so the import is attempted) and the module is on
  // this tree now — the import resolves and the real picker opens, so the
  // native select stays hidden and the trigger stays visible. (The mock
  // sheet is a stub, so the real picker returns without effect; the seam
  // test above covers the pick write-through. The fallback itself stays
  // covered by 'no sheet markup means the native select takes over'.)
  const { elements, restore } = await setupPickers({ withSheet: true });
  try {
    elements.homeBudgetCategoryTrigger.click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(elements.homeBudgetCategoryFilter.hidden, true, 'picker opens, no fallback');
    assert.equal(elements.homeBudgetCategoryTrigger.hidden, false, 'picker opens, trigger stays visible');
  } finally {
    restore();
  }
});
