// Field Work Orders & Service Dispatch — 4 fixes (2026-12-06).
//
// D1 footer becomes one row (+ New Ticket flex:1 primary, 💬 Dispatch flex:1,
// 📋 Copy 40px icon-only) — the old 3×44px stack was 160px tall and covered
// the first ticket card at scroll-top 0. D2 intro shrinks to a 12px muted
// single line. D3 the three filter selects open the light bottom-sheet
// picker instead of Android's dark native popup (status full-width above,
// sector + priority side-by-side). D4 KPI pills get 3px ::before colour bars
// reusing the value colours (tokens only — Open-red vs Urgent-crimson are
// both reds by the spec's own colours, disclosed in the PR body).
//
// The picker module (bottom-sheet-picker.js, the 16th item) does not exist
// on this tree yet, so the wiring resolves it with a lazy dynamic import at
// click time + a native-select fallback; the unit tests drive it through the
// injected `openPicker` seam and through the fallback path. No bare parity
// digits anywhere in this file (plan591 G5a sweep rule): the picker titles
// are plain strings, so parity is unchanged by this item.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(repoRoot, name), 'utf8');

// ---------------------------------------------------------------------------
// Mock DOM (mirrors the route test's pattern): plain objects with the
// listeners / dataset / classList surface setupFieldWorkOrderSheet touches.
// Selects keep value <-> selectedIndex in sync and re-parse innerHTML option
// lists, the way the real DOM does when updateUi() rebuilds the sector list.
// ---------------------------------------------------------------------------
function mockElement(id) {
  const el = {
    id,
    hidden: false,
    value: '',
    textContent: '',
    innerHTML: '',
    className: '',
    dataset: {},
    style: {},
    _listeners: {},
    _focused: false,
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() { return false; },
    },
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    dispatchEvent(evt) {
      const fns = this._listeners[evt.type] || [];
      fns.forEach((fn) => fn(evt));
      return true;
    },
    click() { this.dispatchEvent({ type: 'click' }); },
    setAttribute() {},
    getAttribute() { return null; },
    focus() { this._focused = true; },
    showModal() {},
    close() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
  return el;
}

function mockSelect(id, optionPairs, initialValue) {
  const el = mockElement(id);
  let _value = initialValue;
  let _innerHTML = '';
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
  Object.defineProperty(el, 'innerHTML', {
    get() { return _innerHTML; },
    set(html) {
      _innerHTML = html;
      const parsed = [...String(html).matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)]
        .map((m) => ({ value: m[1], textContent: m[2] }));
      if (parsed.length) {
        const prev = _value;
        el.options = parsed;
        const i = parsed.findIndex((o) => o.value === prev);
        el.selectedIndex = i >= 0 ? i : 0;
        _value = parsed[el.selectedIndex].value;
      }
    },
    configurable: true,
  });
  return el;
}

function buildMockDocument() {
  const elements = {};
  const register = (el) => { elements[el.id] = el; return el; };

  register(mockElement('fieldWorkOrderModal'));
  register(mockElement('fieldWorkOrderCloseBtn'));
  // Mirror the shipped markup's filter options + defaults. The selects
  // start hidden (value stores) — the triggers are the visible controls.
  const sectorFilter = register(mockSelect('woSectorFilter', [['All', 'All Sectors']], 'All'));
  sectorFilter.hidden = true;
  const statusFilter = register(mockSelect('woStatusFilter', [
    ['all', 'All Statuses'],
    ['open', 'Open'],
    ['in_progress', 'In Progress'],
    ['urgent', 'Urgent & Active (Open + In Progress)'],
    ['resolved', 'Resolved'],
  ], 'urgent'));
  statusFilter.hidden = true;
  const priorityFilter = register(mockSelect('woPriorityFilter', [
    ['all', 'All Priorities'],
    ['urgent', 'Urgent'],
    ['high', 'High'],
    ['normal', 'Normal'],
    ['low', 'Low'],
  ], 'all'));
  priorityFilter.hidden = true;
  register(mockElement('woSectorTrigger'));
  register(mockElement('woSectorTriggerLabel'));
  register(mockElement('woStatusTrigger'));
  register(mockElement('woStatusTriggerLabel'));
  register(mockElement('woPriorityTrigger'));
  register(mockElement('woPriorityTriggerLabel'));
  register(mockElement('woSearchInput'));
  register(mockElement('woNewTicketPanel'));
  register(mockElement('woFormCustomer'));
  register(mockElement('woFormCategory'));
  register(mockElement('woFormPriority'));
  register(mockElement('woFormAssignee'));
  register(mockElement('woFormDue'));
  register(mockElement('woFormDescription'));
  register(mockElement('woFormSubmit'));
  register(mockElement('woFormCancel'));
  register(mockElement('fieldWorkOrderList'));
  register(mockElement('woEmptyState'));
  register(mockElement('woMetricOpen'));
  register(mockElement('woMetricInProgress'));
  register(mockElement('woMetricUrgent'));
  register(mockElement('woMetricResolved'));
  register(mockElement('woToggleNewBtn'));
  register(mockElement('copyWorkOrderManifestBtn'));
  register(mockElement('shareWorkOrderWhatsappBtn'));

  const doc = {
    getElementById: (id) => elements[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => mockElement(`created-${tag}`),
  };
  return { doc, elements };
}

async function setupSheet({ openPicker } = {}) {
  const { doc, elements } = buildMockDocument();
  const prevDocument = globalThis.document;
  globalThis.document = doc;
  const { setupFieldWorkOrderSheet } = await import('../nav.js');
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const controller = setupFieldWorkOrderSheet({
    getState: () => ({ customers: [] }),
    storage,
    onToast: () => {},
    ...(openPicker ? { openPicker } : {}),
  });
  return {
    controller,
    elements,
    restore: () => { globalThis.document = prevDocument; },
  };
}

// ---------------------------------------------------------------------------
// Markup pins (D1–D3, D6).
// ---------------------------------------------------------------------------
test('field work orders: footer is one row with shortened labels, copy is icon-only', () => {
  const indexHtml = read('index.html');

  assert.match(indexHtml, /id="woToggleNewBtn" class="primary-button" type="button">\+ New Ticket</);
  assert.match(indexHtml, /id="copyWorkOrderManifestBtn" class="secondary-button" type="button" aria-label="Copy Manifest">📋</);
  assert.match(indexHtml, /id="shareWorkOrderWhatsappBtn" class="secondary-button" type="button">💬 Dispatch</);
  // The old labels must be gone from THIS modal — scoped to the work-order
  // dialog, because "Copy Manifest" (route sheet :16513, the 36th item's
  // button) and "WhatsApp Dispatch" (route sheet, reminder modal, dispute
  // button and others) still legitimately appear elsewhere in the file.
  const modalStart = indexHtml.indexOf('<dialog id="fieldWorkOrderModal"');
  const modalEnd = indexHtml.indexOf('</dialog>', modalStart);
  assert.ok(modalStart >= 0 && modalEnd > modalStart, 'work-order dialog found');
  const modalHtml = indexHtml.slice(modalStart, modalEnd);
  assert.doesNotMatch(modalHtml, /New Field Ticket/);
  assert.doesNotMatch(modalHtml, /Copy Manifest</);
  assert.doesNotMatch(modalHtml, /WhatsApp Dispatch/);
});

test('field work orders: search placeholder is the short fitting version', () => {
  const indexHtml = read('index.html');

  assert.match(indexHtml, /placeholder="Search ticket #, customer, area\.\.\."/);
  assert.doesNotMatch(indexHtml, /Search ticket #, customer, area, issue\.\.\./);
});

test('field work orders: three picker triggers replace the native selects (D3/D3a)', () => {
  const indexHtml = read('index.html');

  for (const [trigger, label, select] of [
    ['woSectorTrigger', 'woSectorTriggerLabel', 'woSectorFilter'],
    ['woStatusTrigger', 'woStatusTriggerLabel', 'woStatusFilter'],
    ['woPriorityTrigger', 'woPriorityTriggerLabel', 'woPriorityFilter'],
  ]) {
    assert.match(indexHtml, new RegExp(`id="${trigger}" class="work-order-picker-trigger" type="button" aria-haspopup="dialog" aria-controls="bottomSheetPicker"`));
    assert.match(indexHtml, new RegExp(`id="${label}" class="work-order-picker-trigger-label"`));
    assert.match(indexHtml, new RegExp(`id="${select}" class="work-order-select" hidden>`));
    assert.match(indexHtml, new RegExp(`<label for="${trigger}">`));
    assert.doesNotMatch(indexHtml, new RegExp(`<label for="${select}">`));
  }
  assert.match(indexHtml, /id="woSectorTriggerLabel" class="work-order-picker-trigger-label">All Sectors</);
  assert.match(indexHtml, /id="woStatusTriggerLabel" class="work-order-picker-trigger-label">Urgent &amp; Active \(Open \+ In Progress\)</);
  assert.match(indexHtml, /id="woPriorityTriggerLabel" class="work-order-picker-trigger-label">All Priorities</);
});

test('field work orders: close button is untouched (D6 — the sweep owns it)', () => {
  const indexHtml = read('index.html');

  assert.match(indexHtml, /id="fieldWorkOrderCloseBtn" class="close-button"/);
});

// ---------------------------------------------------------------------------
// CSS pins (D1, D2, D3, D4).
// ---------------------------------------------------------------------------
test('field work orders: footer row beats the sticky wrap rule, copy is 40px wide', () => {
  const navCss = read('nav.css');

  assert.match(navCss, /#fieldWorkOrderModal \.work-order-modal-actions \{[^}]*flex-direction: row !important;[^}]*flex-wrap: nowrap !important;/);
  const copyRule = navCss.match(/#fieldWorkOrderModal \.work-order-modal-actions #copyWorkOrderManifestBtn \{[^}]*\}/);
  assert.ok(copyRule, 'copy button rule exists');
  assert.match(copyRule[0], /flex: 0 0 40px;/);
  assert.match(copyRule[0], /width: 40px;/);
  // 40px is the WIDTH — the 44px floor still sets the height, so the rule
  // must not carry its own min-height defeater (R6c stays at two defeaters).
  assert.doesNotMatch(copyRule[0], /min-height/);
});

test('field work orders: intro is an id-scoped 12px single line (D2)', () => {
  const navCss = read('nav.css');

  assert.match(navCss, /#fieldWorkOrderModal \.section-intro \{[^}]*font-size: 12px;[^}]*line-height: 1\.5;[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis;/);
  assert.doesNotMatch(navCss, /(^|\n)\.section-intro \{/);
});

test('field work orders: filter toolbar is status full-width, sector + priority side-by-side (D3)', () => {
  const navCss = read('nav.css');

  assert.match(navCss, /#fieldWorkOrderModal \.work-order-controls-toolbar \.work-order-filter-group:nth-child\(2\) \{[^}]*flex: 1 1 100%;/);
  assert.match(navCss, /#fieldWorkOrderModal \.work-order-controls-toolbar \.work-order-filter-group:nth-child\(1\),\s*\n\s*#fieldWorkOrderModal \.work-order-controls-toolbar \.work-order-filter-group:nth-child\(3\) \{[^}]*flex: 1 1 0;/);
  assert.match(navCss, /#fieldWorkOrderModal \.work-order-controls-toolbar \.work-order-search-group \{[^}]*flex: 1 1 100%;/);
  // The DOM order is sector/status/priority/search, so `order` puts status
  // first — without it the full-width status between sector and priority
  // would break the 2-col row into four stacked rows.
  assert.match(navCss, /#fieldWorkOrderModal \.work-order-controls-toolbar \.work-order-filter-group:nth-child\(2\) \{[^}]*order: 1;/);
  assert.match(navCss, /#fieldWorkOrderModal \.work-order-controls-toolbar \.work-order-filter-group:nth-child\(1\) \{[^}]*order: 2;/);
  assert.match(navCss, /#fieldWorkOrderModal \.work-order-controls-toolbar \.work-order-filter-group:nth-child\(3\) \{[^}]*order: 3;/);
  assert.match(navCss, /#fieldWorkOrderModal \.work-order-controls-toolbar \.work-order-search-group \{[^}]*order: 4;/);
});

test('field work orders: KPI pills get 3px ::before bars in the token colours (D4)', () => {
  const navCss = read('nav.css');

  assert.match(navCss, /\.work-order-metric-pill \{[^}]*position: relative;[^}]*overflow: hidden;/);
  assert.match(navCss, /\.work-order-metric-pill::before \{[^}]*height: 3px;/);
  assert.match(navCss, /\.work-order-metric-pill:nth-child\(1\)::before \{ background: var\(--ds-danger\); \}/);
  assert.match(navCss, /\.work-order-metric-pill:nth-child\(2\)::before \{ background: var\(--qc-amber-strong-text\); \}/);
  assert.match(navCss, /\.work-order-metric-pill:nth-child\(3\)::before \{ background: var\(--ds-danger-strong\); \}/);
  assert.match(navCss, /\.work-order-metric-pill:nth-child\(4\)::before \{ background: var\(--color-emerald-dark\); \}/);
});

test('field work orders: picker trigger mirrors the select box at 44px (D5)', () => {
  const navCss = read('nav.css');

  assert.match(navCss, /\.work-order-picker-trigger \{[^}]*min-height: 44px;[^}]*padding: 8px 12px;[^}]*border-radius: 8px;/);
  assert.match(navCss, /\.work-order-picker-trigger-label \{[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis;/);
  assert.match(navCss, /\[data-theme="dark"\] \.work-order-picker-trigger \{[^}]*background: #192e27;/);
});

// ---------------------------------------------------------------------------
// Behaviour: picker wiring (D5) through the injected seam + the fallback.
// ---------------------------------------------------------------------------
test('field work orders: trigger opens the picker with live options; the pick writes back', async () => {
  const calls = [];
  const { elements, restore } = await setupSheet({
    openPicker: (config) => { calls.push(config); },
  });
  try {
    // Initial labels mirror the selects at setup.
    assert.equal(elements.woSectorTriggerLabel.textContent, 'All Sectors');
    assert.equal(elements.woStatusTriggerLabel.textContent, 'Urgent & Active (Open + In Progress)');
    assert.equal(elements.woPriorityTriggerLabel.textContent, 'All Priorities');

    // Status trigger → picker with the live status options, current value.
    elements.woStatusTrigger.click();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].title, 'Select Status');
    assert.deepEqual(calls[0].options, [
      { value: 'all', label: 'All Statuses' },
      { value: 'open', label: 'Open' },
      { value: 'in_progress', label: 'In Progress' },
      { value: 'urgent', label: 'Urgent & Active (Open + In Progress)' },
      { value: 'resolved', label: 'Resolved' },
    ]);
    assert.equal(calls[0].value, 'urgent');

    // Picking 'open' writes the hidden select + dispatches change, so
    // updateUi() runs and the trigger label follows.
    calls[0].onSelect('open');
    assert.equal(elements.woStatusFilter.value, 'open');
    assert.equal(elements.woStatusTriggerLabel.textContent, 'Open');
    assert.equal(elements.woMetricOpen.textContent, '0');

    // The sector rebuild inside that updateUi() keeps the 'All Sectors'
    // label (not the raw 'All' value) — trigger, picker row and manifest agree.
    assert.equal(elements.woSectorFilter.options[0].textContent, 'All Sectors');
    assert.equal(elements.woSectorTriggerLabel.textContent, 'All Sectors');

    // Sector + priority triggers pass their own titles and live options.
    elements.woSectorTrigger.click();
    assert.equal(calls[1].title, 'Select Sector');
    assert.deepEqual(calls[1].options, [{ value: 'All', label: 'All Sectors' }]);
    elements.woPriorityTrigger.click();
    assert.equal(calls[2].title, 'Select Priority');
    assert.deepEqual(calls[2].options, [
      { value: 'all', label: 'All Priorities' },
      { value: 'urgent', label: 'Urgent' },
      { value: 'high', label: 'High' },
      { value: 'normal', label: 'Normal' },
      { value: 'low', label: 'Low' },
    ]);

    // A native change also flows through updateUi() into the trigger label.
    elements.woPriorityFilter.value = 'high';
    elements.woPriorityFilter.dispatchEvent(new Event('change'));
    assert.equal(elements.woPriorityTriggerLabel.textContent, 'High');
  } finally {
    restore();
  }
});

test('field work orders: without the picker module the trigger falls back to the native select', async () => {
  const { elements, restore } = await setupSheet();
  try {
    // The select starts hidden (value store); the trigger is visible.
    assert.equal(elements.woPriorityFilter.hidden, true);
    assert.equal(elements.woPriorityTrigger.hidden, false);
    elements.woPriorityTrigger.click();
    // The lazy dynamic import rejects (module not on this tree yet); the
    // fallback unhides the native select and focuses it.
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(elements.woPriorityFilter.hidden, false);
    assert.equal(elements.woPriorityTrigger.hidden, true);
    assert.equal(elements.woPriorityFilter._focused, true);
    // The other triggers are untouched.
    assert.equal(elements.woSectorTrigger.hidden, false);
    assert.equal(elements.woStatusTrigger.hidden, false);
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------------------
// Build-graph pin (D5 follow-up, 2026-12-06): the picker module path is a
// VARIABLE, never a literal dynamic-import specifier.
// ---------------------------------------------------------------------------
test('field work orders: picker module path is a variable import, never a literal specifier', () => {
  const navJs = read('nav.js');

  // The constant holds the path; the import goes through it.
  assert.match(navJs, /const workOrderPickerModule = '\.\/bottom-sheet-picker\.js';/);
  assert.match(navJs, /await import\(workOrderPickerModule\)/);
  // NEGATIVE: a literal import of the picker path makes the build's
  // runtime-graph walker treat the not-yet-merged module as a hard
  // dependency and fail the build + every wiring / manifest / bundle test
  // that walks the graph (24 gate failures, 2026-12-06).
  assert.doesNotMatch(navJs, /import\('\.\/bottom-sheet-picker\.js'\)/);
  assert.doesNotMatch(navJs, /import\("\.\/bottom-sheet-picker\.js"\)/);
});
