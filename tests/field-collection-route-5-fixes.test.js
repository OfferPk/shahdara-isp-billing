/**
 * field-collection-route-5-fixes.test.js — Field Collection Route modal:
 * 5 fixes (footer collapse + tabs + stop cards + filter row + PKR).
 *
 * Pins (prep §8):
 *  (1) the footer is one row with exactly 3 visible controls
 *      (WhatsApp flex:1, Handover, ⋯) and Print / Copy / Reset exist
 *      in the DOM at load with their ids intact;
 *  (2) the view toggle defaults to Stops and switching hides/shows
 *      the two groups (ids preserved);
 *  (3) the filter tabs are one horizontal scroll row (nowrap +
 *      overflow-x auto + scrollbar-width none + 96% fade mask);
 *  (4) the 7 outcome pills sit in one full-width container and the
 *      action row is a single flex row;
 *  (5) the contact <a> buttons are 36px with no underline;
 *  (6) no "Rs. " anywhere the modal renders or exports — PKR throughout;
 *  (7) the close button is untouched by this item (the 20th sweep owns it).
 *
 * Pattern-fake values only (FIELD ALI / BILAL AHMED, 0300-000000x) —
 * never the screenshots' live figures.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateFieldRouteManifestText, generateFieldRouteSlipHtml, setupFieldRouteSheet } from '../nav-collection-rounds.js';
import { fieldViewRouteOutcomeButtons } from '../field-view.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

function routeModalHtml() {
  const html = read('index.html');
  const start = html.indexOf('<dialog id="fieldRouteModal"');
  const end = html.indexOf('</dialog>', start);
  assert.ok(start !== -1 && end !== -1, 'fieldRouteModal exists');
  return html.slice(start, end);
}

function navCss() { return read('nav.css'); }

// --- (1) footer: one row, 3 visible controls, menu items in the DOM ---

test('route footer is one row: WhatsApp flex:1 + Handover + ⋯, Print/Copy/Reset in the menu with ids intact', () => {
  const modal = routeModalHtml();
  const footerStart = modal.indexOf('class="modal-form-actions route-modal-actions"');
  assert.ok(footerStart !== -1, 'route footer exists');
  // Exactly 3 visible controls in the footer row: the buttons before the
  // menu host (the menu's own buttons are inside #routeFooterMenu).
  const menuStart = modal.indexOf('id="routeFooterMenu"');
  assert.ok(menuStart !== -1, 'footer menu host exists');
  const footerButtons = [...modal.slice(footerStart, menuStart).matchAll(/<button[^>]*id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(footerButtons, ['shareRouteWhatsappBtn', 'openHandoverFromRouteBtn', 'routeFooterMenuBtn'], 'footer row holds exactly WhatsApp + Handover + ⋯');
  // Print / Copy / Reset live in the menu host with their ids intact, in the DOM at load.
  const menu = modal.slice(menuStart, modal.indexOf('</div>', menuStart));
  assert.ok(menu.includes('id="printRouteSlipBtn"'), 'Print stays in the DOM');
  assert.ok(menu.includes('id="copyRouteManifestBtn"'), 'Copy stays in the DOM');
  assert.ok(menu.includes('id="resetRouteProgressBtn"'), 'Reset stays in the DOM');
  assert.ok(menu.includes('role="menu"'), 'menu carries role=menu');
  assert.ok(modal.includes('aria-haspopup="menu"'), '⋯ button declares the menu');
  // The row rule: id-scoped, beats the sticky flex-wrap !important and the ≤640px column.
  const css = navCss();
  const footerRule = css.match(/#fieldRouteModal \.route-modal-actions \{[^}]*\}/s);
  assert.ok(footerRule, 'id-scoped footer row rule exists');
  assert.match(footerRule[0], /flex-direction: row;/, 'footer is a row');
  assert.match(footerRule[0], /flex-wrap: nowrap !important;/, 'footer defeats the sticky wrap !important');
  assert.match(css, /#fieldRouteModal #shareRouteWhatsappBtn \{[^}]*flex: 1 1 auto;/s, 'WhatsApp Dispatch is flex:1');
  assert.match(css, /#fieldRouteModal #routeFooterMenuBtn \{[^}]*flex: 0 0 var\(--btn-min-h\);/s, '⋯ is a fixed 44px (--btn-min-h) button');
});

// --- (2) view toggle defaults to Stops; (menu) functional, single setup ---

test('view toggle defaults to Stops and the ⋯ menu opens/closes (functional)', () => {
  const docHandlers = {};
  const classSet = (initial = []) => {
    const set = new Set(initial);
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      toggle: (c, force) => { if (force === undefined) { set.has(c) ? set.delete(c) : set.add(c); } else if (force) set.add(c); else set.delete(c); },
      contains: (c) => set.has(c),
      _set: set
    };
  };
  const attrs = (initial = {}) => {
    const map = { ...initial };
    return {
      get: (k) => (k in map ? map[k] : null),
      set: (k, v) => { map[k] = String(v); },
      _map: map
    };
  };
  const mockEl = (overrides = {}) => {
    const listeners = {};
    const el = {
      hidden: false,
      dataset: {},
      classList: classSet(),
      style: {},
      textContent: '',
      innerHTML: '',
      value: '',
      _attrs: attrs(),
      getAttribute: (k) => el._attrs.get(k),
      setAttribute: (k, v) => el._attrs.set(k, v),
      addEventListener: (evt, cb) => { listeners[evt] = cb; },
      focus: () => { el._focused = true; },
      _listeners: listeners,
      ...overrides
    };
    return el;
  };

  const stopsTab = mockEl();
  stopsTab._attrs = attrs({ 'data-route-view': 'stops', 'aria-selected': 'true' });
  stopsTab.classList = classSet(['route-view-tab', 'is-active']);
  const summaryTab = mockEl();
  summaryTab._attrs = attrs({ 'data-route-view': 'summary', 'aria-selected': 'false' });
  summaryTab.classList = classSet(['route-view-tab']);

  const stopsPanel = mockEl({ hidden: false });
  const summaryPanel = mockEl({ hidden: true });
  const menuBtn = mockEl();
  menuBtn._attrs = attrs({ 'aria-expanded': 'false' });
  const menu = mockEl({ hidden: true });

  const modal = mockEl();
  modal.querySelectorAll = (sel) => {
    if (sel === '[data-route-view]') return [stopsTab, summaryTab];
    return [];
  };
  modal.showModal = () => { modal.open = true; };
  modal.close = () => { modal.open = false; };

  const mockElements = {
    fieldRouteModal: modal,
    routeViewStops: stopsPanel,
    routeViewSummary: summaryPanel,
    routeFooterMenuBtn: menuBtn,
    routeFooterMenu: menu
  };
  const origDocument = globalThis.document;
  try {
    globalThis.document = {
      getElementById: (id) => mockElements[id] || null,
      querySelectorAll: () => [],
      createElement: (tag) => mockEl({ tagName: String(tag).toUpperCase() }),
      addEventListener: (evt, cb) => { docHandlers[evt] = cb; }
    };
    const mockStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    const controller = setupFieldRouteSheet({ state: { customers: [] }, storage: mockStorage });
    assert.ok(controller && typeof controller.open === 'function', 'setup returns a controller with open()');

    // Default view is Stops: the Summary panel starts hidden.
    assert.equal(summaryPanel.hidden, true, 'Summary starts hidden');
    assert.equal(stopsPanel.hidden, false, 'Stops starts visible');

    // Switch to Summary: panels flip, the tab takes is-active + aria-selected.
    assert.ok(summaryTab._listeners.click, 'Summary tab has a click handler');
    summaryTab._listeners.click();
    assert.equal(summaryPanel.hidden, false, 'Summary shows after its tab is tapped');
    assert.equal(stopsPanel.hidden, true, 'Stops hides after the Summary tab is tapped');
    assert.ok(summaryTab.classList.contains('is-active'), 'Summary tab is active');
    assert.equal(summaryTab.getAttribute('aria-selected'), 'true', 'Summary tab is aria-selected');
    assert.equal(stopsTab.getAttribute('aria-selected'), 'false', 'Stops tab is deselected');

    // Back to Stops.
    stopsTab._listeners.click();
    assert.equal(stopsPanel.hidden, false, 'Stops shows again');
    assert.equal(summaryPanel.hidden, true, 'Summary hides again');

    // Re-opening the sheet always lands on Stops (D2): a previous
    // visit to Summary does not stick across opens.
    summaryTab._listeners.click();
    assert.equal(summaryPanel.hidden, false, 'Summary shows before re-open');
    controller.open();
    assert.equal(stopsPanel.hidden, false, 're-open resets to Stops');
    assert.equal(summaryPanel.hidden, true, 're-open hides Summary');
    assert.ok(stopsTab.classList.contains('is-active'), 'Stops tab is active after re-open');

    // ⋯ menu: closed at load, toggles open, closes on Escape (focus back)
    // and on tap-outside, and on item tap.
    assert.equal(menu.hidden, true, 'menu starts hidden');
    assert.ok(menuBtn._listeners.click, '⋯ button has a click handler');
    menuBtn._listeners.click();
    assert.equal(menu.hidden, false, 'menu opens on ⋯ tap');
    assert.equal(menuBtn.getAttribute('aria-expanded'), 'true', '⋯ reports expanded');
    assert.ok(docHandlers.keydown, 'document Escape listener is bound');
    docHandlers.keydown({ key: 'Escape' });
    assert.equal(menu.hidden, true, 'Escape closes the menu');
    assert.equal(menuBtn._focused, true, 'Escape returns focus to ⋯');

    menuBtn._listeners.click();
    assert.equal(menu.hidden, false, 'menu re-opens');
    assert.ok(docHandlers.click, 'document tap-outside listener is bound');
    docHandlers.click({ target: { closest: () => null } });
    assert.equal(menu.hidden, true, 'tap-outside closes the menu');

    menuBtn._listeners.click();
    assert.equal(menu.hidden, false, 'menu opens a third time');
    assert.ok(menu._listeners.click, 'menu has an item-tap listener');
    menu._listeners.click({ target: { closest: (sel) => (sel === 'button' ? {} : null) } });
    assert.equal(menu.hidden, true, 'item tap closes the menu');
  } finally {
    globalThis.document = origDocument;
  }
});

// --- (3) filter tabs: one horizontal scroll row ---

test('filter tabs are one horizontal scroll row with the 96% fade mask', () => {
  const css = navCss();
  const tabsRule = css.match(/\.route-filter-tabs \{[^}]*\}/s);
  assert.ok(tabsRule, '.route-filter-tabs rule exists');
  assert.match(tabsRule[0], /flex-wrap: nowrap;/, 'tabs do not wrap');
  assert.match(tabsRule[0], /overflow-x: auto;/, 'tabs scroll horizontally');
  assert.match(tabsRule[0], /scrollbar-width: none;/, 'tabs hide the scrollbar');
  assert.match(tabsRule[0], /mask-image: linear-gradient\(to right, black 96%, transparent\);/, 'tabs carry the 96% fade mask (keyword black, not #000 — #000 would move the nav hex ratchet)');
  assert.match(css, /\.route-filter-tab \{[^}]*flex-shrink: 0;/s, 'tab pills do not shrink');
});

// --- (4) stop cards: pills in one full-width row, action row one flex row ---

test('stop card pills live in one full-width row and the action row is a single flex row', () => {
  const css = navCss();
  // The card is a column at all widths, so the pills row and the action
  // row are both full-width children.
  assert.match(css, /\.route-card \{[^}]*flex-direction: column;/s, 'card is a column');
  const pillsRule = css.match(/\.route-outcome-actions \{[^}]*\}/s);
  assert.ok(pillsRule, '.route-outcome-actions rule exists');
  assert.match(pillsRule[0], /display: flex;/, 'pills row is flex');
  assert.match(pillsRule[0], /flex-wrap: wrap;/, 'pills wrap inside their row');
  const actionRule = css.match(/\.route-action-buttons-row \{[^}]*\}/s);
  assert.ok(actionRule, '.route-action-buttons-row rule exists');
  assert.match(actionRule[0], /display: flex;/, 'action row is flex');
  // The template puts the pills row and the action row as siblings of
  // the left column (not inside a narrow .route-card-right).
  const js = read('nav-collection-rounds.js');
  assert.ok(!js.includes('route-card-right'), 'the card template no longer renders .route-card-right');
  assert.ok(js.includes('class="route-outcome-actions"'), 'pills row is in the template');
  assert.ok(js.includes('class="route-action-buttons-row"'), 'action row is in the template');
  // All 7 outcome buttons render with the data-set-outcome contract.
  const buttonsHtml = fieldViewRouteOutcomeButtons({ activeOutcome: 'pending', customerId: 'cust-001' });
  assert.equal((buttonsHtml.match(/data-set-outcome=/g) || []).length, 7, '7 outcome pills render');
  assert.ok(buttonsHtml.includes('data-customer-id="cust-001"'), 'pills carry the customer id');
});

// --- (5) contact buttons: 36px, no underline ---

test('contact links are 36px with no underline (anchors only)', () => {
  const css = navCss();
  const rule = css.match(/#fieldRouteModal \.route-card-contact-row a\.action-btn-sm \{[^}]*\}/s);
  assert.ok(rule, 'modal-scoped contact-link rule exists');
  assert.match(rule[0], /min-height: var\(--control-36\);/, 'contact links are 36px');
  assert.match(rule[0], /text-decoration: none;/, 'contact links are not underlined');
  assert.ok(!rule[0].includes('!important'), 'the 36px rule needs no !important (anchors are outside the button-only floor)');
});

// --- (6) PKR everywhere the modal renders or exports ---

test('no "Rs. " anywhere the modal renders or exports — PKR throughout', () => {
  const modal = routeModalHtml();
  assert.ok(!modal.includes('Rs. '), 'no Rs. in the modal markup');
  assert.ok(modal.includes('PKR 0'), 'static metric defaults are PKR 0');
  assert.ok(modal.includes('Set day target (PKR)'), 'day-target label is (PKR)');
  const js = read('nav-collection-rounds.js');
  assert.ok(!js.includes('Rs. '), 'no Rs. left in the route module');
  assert.ok(!read('field-day-flow.js').includes('Rs. '), 'the day-flow strip is PKR too');
  // Manifest + slip with pattern-fake data.
  const routeData = {
    date: '2026-12-06',
    selectedSector: 'Main Bazar',
    totalDue: 5500,
    totalStops: 2,
    collectedAmount: 2000,
    collectedStops: 1,
    pendingAmount: 3500,
    pendingStops: 1,
    completionRate: 50,
    stops: [
      { stopNumber: 1, isCollected: true, name: 'FIELD ALI', username: 'fieldali', totalDue: 2000, phone: '03000000001', address: 'House 1', sector: 'Main Bazar' },
      { stopNumber: 2, isCollected: false, name: 'BILAL AHMED', username: 'bilalahmed', totalDue: 3500, phone: '03000000002', address: 'House 2', sector: 'Main Bazar' }
    ]
  };
  const manifest = generateFieldRouteManifestText(routeData);
  assert.ok(!manifest.includes('Rs. '), 'no Rs. in the manifest');
  assert.ok(manifest.includes('Target Dues: PKR 5,500'), 'manifest target is PKR');
  assert.ok(manifest.includes('Due: PKR 3,500'), 'manifest stop due is PKR');
  const slip = generateFieldRouteSlipHtml(routeData);
  assert.ok(!slip.includes('Rs. '), 'no Rs. in the slip');
  assert.ok(slip.includes('PKR 5,500'), 'slip amounts are PKR');
});

// --- (7) close button — the 20th sweep owns it ---

// Global close-button sweep (2026-12-06, rebased 2026-12-10): the route
// close is the sweep's 34px soft-slate SVG X, not the ↩ glyph this test
// pinned before the sweep landed. Wiring (below) is unchanged.
test('the close button is the sweep SVG X (the 20th sweep owns it)', () => {
  const modal = routeModalHtml();
  assert.ok(modal.includes('<button id="fieldRouteCloseBtn" class="close-button" type="button" aria-label="Close field route sheet"><svg'), 'close button is the sweep SVG X');
  const js = read('nav-collection-rounds.js');
  assert.ok(js.includes("const closeBtn = document.getElementById('fieldRouteCloseBtn');"), 'close wiring is unchanged');
  assert.ok(!js.includes('fieldRouteCloseBtn') || !/fieldRouteCloseBtn.*(style|classList)/.test(js), 'no close styling change in this module');
});
