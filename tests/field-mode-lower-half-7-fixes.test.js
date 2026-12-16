// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// Field Mode lower half + card middle 7 fixes (2026-12-06): time pills in
// one scroll row with compact labels; the two summary lines become a
// 2-column Field Summary HUD; the card strip is a straight 4px bar; the
// truncated scorer reason is gone and Due + priority + tiers share one
// badge row; the #ID / area pills; the 7px status dot; SVG action
// buttons with solid fills + a 0.97 press; "Waada Expired: 13 Nov".
// Pattern-fake figures only, never live customer data.
// Parity discipline: this file carries NO bare parity digits — the
// current total is referenced only in the split form below, so the
// plan591 G5a sweep never counts this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createInitialState, updateCustomerProfile } from '../core.js';
import { setupFieldMode } from '../field-mode.js';
import { TRANSLATIONS, t } from '../nav-language.js';
import { getPakistanLocalDate } from '../nav-quick-collect.js';
import { buildSmartDuesRecovery } from '../owner-insights.js';
import { qc2PriorityByCustomerId, qc2CardPriority } from '../qc2-priority.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const selfSrc = read('tests/field-mode-lower-half-7-fixes.test.js');
const componentsCss = read('components.css');
const stylesCss = read('styles.css');
const fieldModeSrc = read('field-mode.js');

// The controller works off the live clock, so "today" is derived the
// same way the controller derives it (Pakistan-local date).
const TODAY = getPakistanLocalDate(new Date());
// December-paid fix (2026-12-16): fixture months ride the live clock
// (previous + current) — fixed Oct/Nov bills left the current month
// missing, which now correctly adds its due to the HUD remaining.
const CURR_MONTH = TODAY.slice(0, 7);
const PREV_MONTH = (() => { const d = new Date(`${CURR_MONTH}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); })();

const bill = (month, overrides) => ({
  id: `bill-${month}`, month, dueAmount: 3000, dueDate: `${month}-05`,
  status: 'pending', payments: [], ...overrides
});

// --- mock-DOM controller harness (the field-mode-change-package pattern) ---
function buildFieldModeHarness(initialState) {
  const registry = new Map();
  const createMockElement = (id, tag = 'div') => {
    const listeners = {};
    const attrs = {};
    const el = {
      id, tagName: tag.toUpperCase(), textContent: '', innerHTML: '', value: '',
      style: {}, hidden: false, disabled: false, checked: false, children: [],
      classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
      getAttribute: (n) => attrs[n] ?? null,
      setAttribute: (n, v) => { attrs[n] = v; },
      removeAttribute: (n) => { delete attrs[n]; },
      addEventListener: (type, h) => { (listeners[type] = listeners[type] || []).push(h); },
      dispatch: async (type, evt = {}) => { for (const h of (listeners[type] || [])) await h({ type, preventDefault: () => {}, ...evt }); },
      querySelector: () => null,
      querySelectorAll: () => [],
      focus: () => {},
      select: () => {}
    };
    return el;
  };
  const getEl = (id, tag) => {
    if (!registry.has(id)) registry.set(id, createMockElement(id, tag));
    return registry.get(id);
  };
  getEl('fieldModeView');
  getEl('fieldModeToggleBtn', 'button');

  let state = initialState;
  const toasts = [];
  const origDocument = globalThis.document;
  globalThis.document = {
    getElementById: (id) => getEl(id),
    querySelectorAll: () => [],
    createElement: (tag) => createMockElement('', tag),
    addEventListener: () => {},
    body: { classList: { add: () => {}, remove: () => {} }, appendChild() {}, removeChild() {} },
    activeElement: null
  };
  const controller = setupFieldMode({
    getState: () => state,
    onSaveState: (next) => { state = next; },
    onToast: (msg, opts) => toasts.push({ msg, opts })
  });
  const clickZoneChip = async (zoneKey) => {
    await getEl('fieldModeZoneFilters').dispatch('click', {
      target: {
        closest: (sel) => (sel === '[data-field-zone]'
          ? { getAttribute: (n) => (n === 'data-field-zone' ? zoneKey : null) }
          : null)
      }
    });
  };
  return {
    controller, toasts,
    el: (id) => getEl(id),
    getState: () => state,
    clickZoneChip,
    restore: () => { globalThis.document = origDocument; }
  };
}

function stateWithOneDuesCustomer() {
  const now = new Date();
  let state = createInitialState(['Harness Ali']);
  state = updateCustomerProfile(state, 'seed-001', {
    mohalla: 'Barrian', phone: '03001234567',
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000
  }, now);
  const c = state.customers[0];
  c.preferredVisitWindow = 'morning_9_1';
  c.promiseDate = '2026-11-13';
  c.bills = [
    bill(PREV_MONTH, { payments: [{ id: 'p-today', date: TODAY, amount: 1000, method: 'Cash' }] }),
    bill(CURR_MONTH)
  ];
  return state;
}

function stateWithTwoDuesCustomers() {
  const now = new Date();
  let state = createInitialState(['Harness Ali', 'Harness Bilal']);
  state = updateCustomerProfile(state, 'seed-001', {
    mohalla: 'Barrian', phone: '03001234567',
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000
  }, now);
  state = updateCustomerProfile(state, 'seed-002', {
    mohalla: 'Palaliyaa', phone: '03007654321',
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000
  }, now);
  const [a, b] = state.customers;
  a.bills = [
    bill(PREV_MONTH, { payments: [{ id: 'p-a', date: TODAY, amount: 1000, method: 'Cash' }] }),
    bill(CURR_MONTH)
  ];
  b.bills = [
    bill(PREV_MONTH, { dueAmount: 2000, payments: [{ id: 'p-b', date: TODAY, amount: 500, method: 'Cash' }] }),
    bill(CURR_MONTH, { dueAmount: 2000 })
  ];
  return state;
}

function cssBlock(css, selector) {
  const start = css.indexOf(selector);
  assert.ok(start >= 0, `missing rule ${selector}`);
  return css.slice(start, css.indexOf('}', start));
}

test('shift row: compact labels, counts kept, no time ranges', () => {
  const h = buildFieldModeHarness(stateWithOneDuesCustomer());
  try {
    h.controller.open();
    const html = h.el('fieldModeShiftFilters').innerHTML;
    for (const label of ['All', 'Morning', 'Afternoon', 'Evening', 'Weekend']) {
      assert.match(html, new RegExp(`${label} · \\d+`), `${label} chip keeps its count`);
    }
    assert.ok(html.includes('Now first'), 'Now chip reads "Now first"');
    assert.ok(!html.includes('Morning (9 AM'), 'range stripped from Morning');
    assert.ok(!html.includes('Weekend only'), 'range stripped from Weekend');
    assert.ok(!html.includes('All times'), '"All times" shortened to "All"');
    assert.ok(!html.includes('Now match first'), '"Now match first" shortened to "Now first"');
    assert.ok(html.includes('data-field-shift="morning_9_1"'), 'shift wiring untouched');
    assert.ok(html.includes('data-field-now-match="1"'), 'Now-match wiring untouched');
  } finally {
    h.restore();
  }
});

test('shift row CSS: one horizontal scroll row with the 96% mask', () => {
  const row = cssBlock(componentsCss, '#fieldModeShiftFilters {');
  assert.match(row, /flex-wrap:\s*nowrap/, 'no wrapping');
  assert.match(row, /overflow-x:\s*auto/, 'scrolls horizontally');
  assert.match(row, /mask-image:\s*linear-gradient\(to right, black 96%, transparent\)/, '96% right-edge mask');
  const chips = cssBlock(componentsCss, '#fieldModeShiftFilters .field-mode-zone-chip {');
  assert.match(chips, /flex-shrink:\s*0/, 'chips never shrink');
  assert.match(chips, /white-space:\s*nowrap/, 'chip labels never wrap');
  // The shared class stays wrapping — the area row is the 6-fixes item's.
  const shared = cssBlock(componentsCss, '.field-mode-zone-filters {');
  assert.match(shared, /flex-wrap:\s*wrap/, 'shared rule untouched');
});

test('HUD: 2-column grid, dynamic area label, zone-scoped figure, singular/plural', async () => {
  const h = buildFieldModeHarness(stateWithTwoDuesCustomers());
  try {
    h.controller.open();
    let html = h.el('fieldModeZoneTarget').innerHTML;
    assert.ok(html.includes('Remaining · All areas'), 'default label names all areas');
    assert.ok(html.includes('PKR 8,500'), 'remaining KPI renders (5,000 + 3,500 across the two customers)');
    assert.ok(html.includes('2 customers left'), 'plural customers left');
    assert.ok(html.includes('2 houses visited'), 'plural houses visited');
    assert.ok(html.includes('Collected Today'), 'collected tile label');
    assert.ok(!html.includes('1 houses'), 'the "1 houses" bug is gone');
    assert.ok(!html.includes('field-mode-collected-pill'), 'the old stacked pill is gone');

    // Switch to the Barrian zone: the label, the remaining figure and
    // the collected figure all follow the zone.
    const zoneMatch = h.el('fieldModeZoneFilters').innerHTML.match(/data-field-zone="([^"]+)"[^>]*>Barrian/);
    assert.ok(zoneMatch, 'Barrian zone chip renders');
    await h.clickZoneChip(zoneMatch[1]);
    html = h.el('fieldModeZoneTarget').innerHTML;
    assert.ok(html.includes('Remaining · Barrian'), 'label follows the selected area');
    assert.ok(html.includes('1 customer left'), 'singular customer left');
    assert.ok(html.includes('1 house visited'), 'singular house visited');
  } finally {
    h.restore();
  }
});

test('HUD: singular "1 customer left / 1 house visited" on a one-customer list', () => {
  const h = buildFieldModeHarness(stateWithOneDuesCustomer());
  try {
    h.controller.open();
    const html = h.el('fieldModeZoneTarget').innerHTML;
    assert.ok(html.includes('1 customer left'), 'singular customer left');
    assert.ok(html.includes('1 house visited'), 'singular house visited');
    assert.ok(html.includes('PKR 1,000'), 'collected-today cash renders');
  } finally {
    h.restore();
  }
});

test('HUD: a 7-digit remaining figure renders in full, never truncated', () => {
  const now = new Date();
  let state = createInitialState(['Harness Big']);
  state = updateCustomerProfile(state, 'seed-001', {
    mohalla: 'Barrian', phone: '03001234567',
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000
  }, now);
  state.customers[0].bills = [bill(CURR_MONTH, { dueAmount: 1234567 })];
  const h = buildFieldModeHarness(state);
  try {
    h.controller.open();
    const html = h.el('fieldModeZoneTarget').innerHTML;
    assert.ok(html.includes('PKR 1,234,567'), 'the full 7-digit figure is in the markup');
    assert.ok(html.includes('field-mode-hud-kpi'), 'KPI span renders');
  } finally {
    h.restore();
  }
});

test('HUD CSS: grid, uppercase label, nowrap KPI, token-only colours', () => {
  const hud = cssBlock(componentsCss, '.field-mode-hud {');
  assert.match(hud, /display:\s*grid/, '2-column grid');
  assert.match(hud, /grid-template-columns:\s*1fr 1fr/, 'equal columns');
  assert.match(hud, /gap:\s*var\(--space-2-5\)/, '10px gap');
  assert.match(hud, /margin:\s*var\(--space-2-5\) 0 var\(--space-3\)/, 'spec margin');
  const label = cssBlock(componentsCss, '.field-mode-hud-label {');
  assert.match(label, /text-transform:\s*uppercase/, 'label uppercased by CSS, not JS');
  const kpi = cssBlock(componentsCss, '.field-mode-hud-kpi {');
  assert.match(kpi, /white-space:\s*nowrap/, 'KPI never wraps');
  assert.match(kpi, /font-variant-numeric:\s*var\(--numeric\)/, 'tabular figures');
  assert.ok(componentsCss.includes('--fm-hud-amber-mid'), 'new amber token used');
  assert.ok(componentsCss.includes('--fm-hud-mint-sub'), 'new mint token used');
  assert.doesNotMatch(componentsCss.slice(componentsCss.indexOf('.field-mode-hud {'), componentsCss.indexOf('.field-mode-list {')), /#[0-9a-fA-F]{3,8}\b/, 'HUD rules carry no hex');
  for (const token of ['--fm-hud-amber-mid', '--fm-hud-amber-label', '--fm-hud-amber-sub', '--fm-hud-mint-sub']) {
    assert.ok(read('tokens.css').includes(token), `tokens.css defines ${token}`);
  }
});

test('card: straight 4px strip, no curve', () => {
  const strip = cssBlock(componentsCss, '.field-mode-status-strip {');
  assert.match(strip, /width:\s*4px/, '4px strip');
  assert.match(strip, /border-radius:\s*0/, 'square ends, no curve');
});

test('card: reason text gone, badge row holds Due + priority + tiers', () => {
  const state = stateWithOneDuesCustomer();
  // Non-vacuous: the scorer DOES produce a reason for this fixture,
  // so its absence from the render is the fix, not an empty fixture.
  const priorityById = qc2PriorityByCustomerId(buildSmartDuesRecovery(state, new Date()));
  const row = qc2CardPriority(priorityById.get('seed-001'));
  assert.ok(row, 'scorer has a row for the fixture customer');
  assert.equal(typeof row.reason, 'string', 'scorer produces a reason');
  assert.ok(row.reason.length > 0, 'reason is non-empty');
  assert.ok(row.tierKeys.length > 0, 'fixture carries a tier label');

  const h = buildFieldModeHarness(state);
  try {
    h.controller.open();
    const html = h.el('fieldModeCustomerList').innerHTML;
    assert.ok(html.includes('field-mode-badge-row'), 'badge row renders');
    assert.ok(html.includes('Due'), 'Due chip in the row');
    assert.ok(html.includes(t(row.labelKey)), 'priority badge in the row');
    assert.ok(!html.includes('qc2-priority-reason'), 'reason span not rendered');
    assert.ok(!html.includes(row.reason), 'reason text not rendered');
    assert.ok(!html.includes('amount points'), 'scorer debug text not rendered');
    const badgeRow = html.slice(html.indexOf('field-mode-badge-row'));
    assert.ok(badgeRow.includes('qc2-tier-label'), 'tier label joins the same row');
    const rowCss = cssBlock(componentsCss, '.field-mode-badge-row {');
    assert.match(rowCss, /display:\s*flex/, 'badge row is flex');
    assert.match(rowCss, /margin-top:\s*var\(--space-2\)/, 'spec margin');
  } finally {
    h.restore();
  }
});

test('card: #ID chip + area pill, mohalla suffix + active Waada stay in the notes', () => {
  const now = new Date();
  let state = createInitialState(['Harness Dina']);
  state = updateCustomerProfile(state, 'seed-001', {
    mohalla: 'Barrian', phone: '03001234567',
    packageSpeed: '3Mbps / 100GB', monthlySellingAmount: 1000
  }, now);
  const c = state.customers[0];
  c.area = 'Palaliya';
  c.promiseDate = '2027-01-15';
  c.bills = [bill('2026-11')];
  const h = buildFieldModeHarness(state);
  try {
    h.controller.open();
    const html = h.el('fieldModeCustomerList').innerHTML;
    const num = state.customers[0].customerNumber;
    assert.ok(html.includes(`field-mode-id-chip">#${num}<`), 'monospace #ID chip');
    // Re-based 2026-12-09: the area pill renders the canonical zone
    // label, not the stored spelling — the Field Mode 6-fixes item
    // (user decision 2026-12-06) folds zone labels with canonicalMohalla,
    // so stored 'Palaliya' renders as 'Palaliyaa', the standard spelling.
    assert.ok(html.includes('field-mode-area-pill">Palaliyaa<'), 'area pill shows the canonical zone label');
    assert.ok(html.includes('BARRIAN'), 'mohalla suffix stays in the notes (stored uppercased by updateCustomerProfile)');
    assert.ok(html.includes('Waada: 15 Jan'), 'active Waada stays plain text, day-month format');
    assert.ok(!html.includes('Waada: 2027-01-15'), 'no ISO date in the subtitle');
    const idChip = cssBlock(componentsCss, '.field-mode-id-chip {');
    // G14d9: mono stack rides --font-mono (exact stack token).
    assert.match(idChip, /font-family:\s*var\(--font-mono\)/, 'ID chip is monospace');
    assert.match(idChip, /background:\s*var\(--color-slate-100\)/, 'slate chip');
    const areaPill = cssBlock(componentsCss, '.field-mode-area-pill {');
    assert.match(areaPill, /background:\s*var\(--qc-blue-bg\)/, 'sky-blue area pill');
    assert.match(areaPill, /color:\s*var\(--qc-blue-text\)/, 'blue area text');
  } finally {
    h.restore();
  }
});

test('card: Due is a 7px dot, no status emoji; Waada Expired is an amber "13 Nov" pill', () => {
  const h = buildFieldModeHarness(stateWithOneDuesCustomer());
  try {
    h.controller.open();
    const html = h.el('fieldModeCustomerList').innerHTML;
    assert.ok(html.includes('field-mode-status-dot'), 'dot renders in the chip');
    assert.ok(!html.includes('🔴'), 'no red-circle emoji');
    assert.ok(!html.includes('🟡'), 'no yellow-circle emoji');
    assert.ok(!html.includes('🟢'), 'no green-circle emoji');
    assert.ok(html.includes('Waada Expired: 13 Nov'), 'expired Waada reads "13 Nov"');
    assert.ok(html.includes('ds-chip--warning'), 'expired Waada is the amber pill');
    assert.ok(!html.includes('Waada Expired: 2026-11-13'), 'no ISO date in the Waada pill');
    const dot = cssBlock(componentsCss, '.field-mode-status-dot {');
    assert.match(dot, /width:\s*7px/, '7px dot');
    assert.match(dot, /height:\s*7px/, '7px dot');
    assert.match(dot, /border-radius:\s*50%/, 'circle');
    assert.ok(componentsCss.includes('#fieldModeView .ds-chip--overdue .field-mode-status-dot'), 'red dot scoped to Field Mode');
    assert.ok(componentsCss.includes('background: var(--color-overdue)'), 'red dot colour');
  } finally {
    h.restore();
  }
});

test('card: SVG action buttons, solid fills, no button emoji; Call/Location press 0.97', () => {
  const h = buildFieldModeHarness(stateWithOneDuesCustomer());
  try {
    h.controller.open();
    const html = h.el('fieldModeCustomerList').innerHTML;
    assert.ok(html.includes('<svg'), 'buttons render SVG icons');
    assert.ok(html.includes('qc3-action-btn--call'), 'Call carries the solid fill class');
    assert.ok(html.includes('qc3-action-btn--location'), 'Location carries the solid fill class');
    assert.ok(!html.includes('qc3-action-btn--icon'), 'the --icon class is NOT on the rendered buttons (44px stays)');
    assert.ok(!html.includes('📞'), 'no phone emoji');
    assert.ok(!html.includes('📍'), 'no pin emoji');
    assert.ok(!html.includes('💳'), 'no card emoji');
    assert.ok(fieldModeSrc.includes("dsIcon('Phone', 18)"), 'Phone icon at 18px');
    assert.ok(fieldModeSrc.includes("dsIcon('MapPin', 18)"), 'MapPin icon at 18px');
    assert.ok(fieldModeSrc.includes("dsIcon('CreditCard', 18)"), 'CreditCard icon at 18px');
  } finally {
    h.restore();
  }
  const activeRule = stylesCss.slice(stylesCss.indexOf('#fieldModeView .qc3-action-btn[data-qc3-action="call"]:active'));
  assert.ok(activeRule.startsWith('#fieldModeView .qc3-action-btn[data-qc3-action="call"]:active'), 'id-scoped :active rule');
  assert.match(activeRule.slice(0, 400), /transform:\s*scale\(0\.97\)/, 'Call/Location press at 0.97');
  assert.ok(stylesCss.includes('button:not(:disabled):active'), 'global press rule still exists');
  assert.ok(stylesCss.includes('scale(0.95)'), 'Collect keeps the global 0.95');
});

test('i18n: the five short keys exist EN + UR; Now reads "Now first"', () => {
  const keys = [
    'visitwin_all_shifts_short', 'visitwin_morning_short',
    'visitwin_afternoon_short', 'visitwin_evening_short', 'visitwin_weekend_short'
  ];
  for (const key of keys) {
    assert.equal(typeof TRANSLATIONS.en[key], 'string', `en missing ${key}`);
    assert.equal(typeof TRANSLATIONS.ur[key], 'string', `ur missing ${key}`);
    assert.notEqual(TRANSLATIONS.en[key], key, `en ${key} must not resolve to the raw key`);
    assert.notEqual(TRANSLATIONS.ur[key], key, `ur ${key} must not resolve to the raw key`);
  }
  assert.equal(TRANSLATIONS.en.visitwin_all_shifts_short, 'All');
  assert.equal(TRANSLATIONS.en.visitwin_morning_short, 'Morning');
  assert.equal(TRANSLATIONS.en.visitwin_weekend_short, 'Weekend');
  assert.equal(TRANSLATIONS.en.visitwin_now_match, 'Now first');
  assert.equal(TRANSLATIONS.ur.visitwin_now_match, 'ابھی پہلے');
  // The long values are untouched — the form select, reminder line and
  // visit note keep their ranges.
  assert.equal(TRANSLATIONS.en.visitwin_morning, 'Morning (9 AM – 1 PM)');
  assert.equal(TRANSLATIONS.en.visitwin_weekend, 'Weekend only (Sat – Sun)');
  assert.equal(TRANSLATIONS.en.visitwin_all_shifts, 'All times');
  assert.ok(fieldModeSrc.includes("t(VISIT_SHIFT_SHORT_LABEL_KEYS[shift])"), 'chips resolve through the short map');
});

test('index.html: the target element is a <div> with the HUD class, id kept', () => {
  const indexHtml = read('index.html');
  assert.ok(indexHtml.includes('<div id="fieldModeZoneTarget" class="field-mode-hud" aria-live="polite"></div>'), 'div + HUD class + id');
  assert.ok(!indexHtml.includes('id="fieldModeZoneTarget" class="field-mode-target"'), 'old <p> target gone');
});

test('this file carries no bare parity digits', () => {
  // The current total is spelled only in the split form ('53' + '64'):
  // a bare literal here would make this file a 42nd pinning file for
  // the plan591 G5a sweep.
  // Re-pin (Pending Actions modal layout 2026-12-06): current 5,365 → 5,364, previous 5,360 → 5,365.
  assert.ok(!selfSrc.includes('53' + '64'), 'this file must stay free of the current-count literal');
});
