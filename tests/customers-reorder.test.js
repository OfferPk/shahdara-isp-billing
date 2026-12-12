// Customers tab reorder + toolbar alignment (user, 2026-12-06, "BIG WHALE"):
// NEW CUSTOMERS ("New customers by month") moves to the very top of the
// Customers tab, LOCAL LEDGER ("Customers") sits directly below it, and the
// Compact list + Filters & sort buttons share one aligned flex row.
//
// Decisions (parent-accepted D1–D6): D1 the panel lands at the top of
// #customerPane, after #pullToRefreshIndicator and before .pane-heading
// (first among the CONTENT sections; the collapsed Owner bar stays on top
// as a 1-line utility — the PR body states this plainly). D2 pure markup
// move of the single <section id="newCustomersPanel"> line (the render
// mounts by id, so no JS change is needed). D3 the toolbar switches to
// the spec's flex row (display: flex; gap: 8px; align-items: center;,
// same padding) — the user explicitly overrode the deliberate 2026-11-21
// 2-column grid design; the polish26 + C6 grid pins were updated with
// why-comments. D4 the Filters & sort jump moves into the bar WHENEVER
// it is found, not only at bar creation (closes the re-entry hole behind
// the stacked row on the user's phone). D5 320px flex-shrink wrap is
// accepted (labels may wrap; the row stays one row). D6 reorder +
// toolbar row only; Owner bar, filter panel, dashboard strip and month
// sheet untouched; no new i18n keys.
//
// The D4 guard is tested as real logic over the real module with the
// minimal-DOM-stub pattern from plan-b-app-shell.test.js (no jsdom in the
// repo). The rest is source-level, in the polish26 style. Synthetic data
// only — no real customer names, no realistic phone numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setupCustomerSection } from '../ui-feedback.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');

const html = read('index.html');
const uiFeedbackCss = read('ui-feedback.css');
const screenRouterJs = read('screen-router.js');
const screenRouterCss = read('screen-router.css');
const appJs = read('app.js');

// First top-level rule for a selector (polish26 pattern).
function baseRule(css, selector) {
  const flatCss = css.replace(/\s+/g, ' ');
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = flatCss.match(new RegExp(`${escaped}\\s*\\{[^}]*\\}`));
  assert.ok(m, `expected a base rule for ${selector}`);
  return m[0];
}
function decl(rule, prop) {
  const m = rule.match(new RegExp(`${prop}:\\s*([^;]+);`));
  assert.ok(m, `expected ${prop} in rule ${rule.slice(0, 80)}`);
  return m[1].trim();
}

// ---- Order: NEW CUSTOMERS first, LOCAL LEDGER below -------------------

test('reorder: NEW CUSTOMERS panel sits first, before the LOCAL LEDGER heading', () => {
  const panelAt = html.indexOf('id="newCustomersPanel"');
  const headingAt = html.indexOf('class="pane-heading"');
  const pullAt = html.indexOf('id="pullToRefreshIndicator"');
  assert.ok(panelAt > 0, 'expected #newCustomersPanel in index.html');
  assert.ok(pullAt > 0, 'expected #pullToRefreshIndicator in index.html');
  assert.ok(headingAt > 0, 'expected .pane-heading in index.html');
  // D1: below the collapsed Owner bar (first among the content sections),
  // immediately after the pull-to-refresh indicator, before the heading.
  assert.ok(pullAt < panelAt, 'panel must come after the pull-to-refresh indicator');
  assert.ok(panelAt < headingAt, 'panel must come before the LOCAL LEDGER heading');
  assert.ok(html.indexOf('id="customerPane"') < panelAt, 'panel must stay inside #customerPane');
});

test('reorder: panel is before the search box and the customer list', () => {
  const panelAt = html.indexOf('id="newCustomersPanel"');
  const searchAt = html.indexOf('class="customer-list-search"');
  const listAt = html.indexOf('id="customerList"');
  assert.ok(panelAt < searchAt, 'panel must come before the search box');
  assert.ok(panelAt < listAt, 'panel must come before the customer list');
});

test('reorder: the panel is one section element, not split or duplicated', () => {
  const hits = html.match(/id="newCustomersPanel"/g) || [];
  assert.equal(hits.length, 1, 'exactly one #newCustomersPanel in index.html');
});

// ---- Toolbar: one aligned flex row -------------------------------------

test('toolbar: Compact + Filters share one aligned flex row', () => {
  const rule = baseRule(uiFeedbackCss, '.cust-list-toolbar');
  assert.equal(decl(rule, 'display'), 'flex');
  assert.equal(decl(rule, 'gap'), 'var(--space-2)'); // G38a: 8px on the spacing token
  assert.equal(decl(rule, 'align-items'), 'center');
  assert.equal(decl(rule, 'padding'), '0 22px var(--space-2-5)'); // G38a: 10px on the spacing token
  assert.doesNotMatch(rule, /grid-template-columns/, 'no grid columns on the flex toolbar');
  // A wide label still cannot push the other off the row, and a stray
  // margin / align-self on the jump cannot offset the toggle in the
  // centered row: screen-router.css gives the jump `margin: 0 0 10px` +
  // `align-self: flex-start` at (0,2,1), which beats the plain toolbar
  // rules — the probe showed the toggle 5px below the jump (the jump's
  // 10px bottom margin inflates the flex line to 54px, and the 44px
  // toggle centres in it). So the jump's reset is pinned on the
  // body-scoped (0,3,1) rule that decisively beats it.
  assert.match(baseRule(uiFeedbackCss, '.cust-list-toolbar > *'), /min-width:\s*0/);
  const jumpReset = baseRule(uiFeedbackCss, 'body.sr-screen-mode .cust-list-toolbar .sr-filter-jump');
  assert.equal(decl(jumpReset, 'margin'), '0');
  assert.equal(decl(jumpReset, 'align-self'), 'center');
  // Same inset on small phones (the e2e toolbar spec's heading alignment).
  const small = uiFeedbackCss.match(/@media \(max-width: 620px\) \{[^}]*\.cust-list-toolbar \{[^}]*\}/);
  assert.ok(small, 'expected the ≤620px toolbar padding rule');
  assert.match(small[0], /padding-left:\s*17px/);
  assert.match(small[0], /padding-right:\s*17px/);
});

// ---- D4: the jump lands in the bar whenever it is found -----------------
//
// Minimal DOM stub (plan-b-app-shell.test.js pattern): only the surface
// setupCustomerSection touches. The list stays parentless on purpose so
// the Plan B empty-state sync returns early (covered by plan-b tests);
// the heading stays parentless so insertAdjacentElement records the bar
// placement without needing a full pane tree.

function makeDoc() {
  const byId = new Map();
  const doc = {
    _byId: byId,
    _jump: null,
    _heading: null,
    getElementById(id) { return byId.get(id) || null; },
    querySelector(sel) {
      if (sel === '#customerPane .pane-heading') return doc._heading;
      if (sel === '.sr-filter-jump[data-sr-filters="customers"]') return doc._jump;
      return null;
    },
    querySelectorAll() { return []; },
    createElement(tag) { return stubEl(tag, doc); },
  };
  const list = stubEl('ul', doc);
  list.id = 'customerList';
  const heading = stubEl('div', doc);
  heading.className = 'pane-heading';
  doc._heading = heading;
  return { doc, list, heading };
}

function stubEl(tag, doc) {
  const el = {
    tagName: tag.toUpperCase(),
    children: [],
    parentNode: null,
    parentElement: null,
    nextSibling: null,
    textContent: '',
    title: '',
    type: '',
    className: '',
    dataset: {},
    hidden: false,
    _listeners: {},
    _classes: new Set(),
    _id: '',
    get id() { return this._id; },
    set id(v) { this._id = v; if (v) doc._byId.set(v, this); },
    classList: {
      add: (c) => el._classes.add(c),
      remove: (c) => el._classes.delete(c),
      toggle: (c, force) => {
        if (force === true) el._classes.add(c);
        else if (force === false) el._classes.delete(c);
        else if (el._classes.has(c)) el._classes.delete(c);
        else el._classes.add(c);
        return el._classes.has(c);
      },
      contains: (c) => el._classes.has(c),
    },
    setAttribute(name, value) { this[`attr:${name}`] = String(value); },
    getAttribute(name) { return this[`attr:${name}`] ?? null; },
    addEventListener(type, fn) {
      (this._listeners[type] ||= []).push(fn);
    },
    click() { (this._listeners.click || []).forEach((fn) => fn()); },
    appendChild(child) {
      if (child.parentElement) {
        const at = child.parentElement.children.indexOf(child);
        if (at >= 0) child.parentElement.children.splice(at, 1);
      }
      child.parentNode = el;
      child.parentElement = el;
      el.children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (child.parentElement) {
        const at = child.parentElement.children.indexOf(child);
        if (at >= 0) child.parentElement.children.splice(at, 1);
      }
      child.parentNode = el;
      child.parentElement = el;
      const at = ref ? el.children.indexOf(ref) : -1;
      if (at >= 0) el.children.splice(at, 0, child);
      else el.children.push(child);
      return child;
    },
    insertAdjacentElement(position, other) {
      // Only 'beforebegin' / 'afterend' are used by the toolbar wiring.
      // With no parent (stub heading) the placement is recorded, not faked.
      if (position === 'beforebegin' && el.parentElement) {
        const at = el.parentElement.children.indexOf(el);
        el.parentElement.children.splice(at < 0 ? el.parentElement.children.length : at, 0, other);
        other.parentNode = el.parentElement;
        other.parentElement = el.parentElement;
      } else if (position === 'afterend' && el.parentElement) {
        const at = el.parentElement.children.indexOf(el);
        el.parentElement.children.splice(at < 0 ? el.parentElement.children.length : at + 1, 0, other);
        other.parentNode = el.parentElement;
        other.parentElement = el.parentElement;
      } else {
        other._placedBeside = el;
      }
      return other;
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    remove() {
      if (this.parentElement) {
        const at = this.parentElement.children.indexOf(this);
        if (at >= 0) this.parentElement.children.splice(at, 1);
      }
      this.parentNode = null;
      this.parentElement = null;
    },
  };
  return el;
}

function makeWin() {
  const store = new Map();
  return {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
    // No MutationObserver / addEventListener: both guarded paths are skipped.
  };
}

test('D4: a jump added between calls still lands in the bar on re-entry', () => {
  const { doc, list } = makeDoc();
  const win = makeWin();
  // First run: no jump exists yet — the bar is created with the toggle only.
  const first = setupCustomerSection(doc, win);
  assert.ok(first, 'setup must return the section handle');
  const bar = doc.getElementById('customerListToolbar');
  assert.ok(bar, 'expected the toolbar to be created');
  assert.equal(bar.children.length, 1, 'bar holds only the toggle before the jump appears');
  const toggle = doc.getElementById('customerDensityToggle');
  assert.ok(toggle, 'expected the density toggle to be created');
  assert.equal(bar.children[0], toggle, 'toggle lands in the bar');
  // The jump appears later (screen-router re-creates it, or a stale boot
  // order) — outside the bar, as on the user's phone.
  const filterPanel = stubEl('section', doc);
  const jump = stubEl('button', doc);
  jump.className = 'sr-filter-jump';
  jump.dataset.srFilters = 'customers';
  filterPanel.appendChild(jump);
  doc._jump = jump;
  assert.equal(jump.parentElement, filterPanel, 'jump starts outside the bar');
  // Re-entry: the toggle already exists, so the creation block is skipped —
  // the D4 guard must still move the jump in.
  setupCustomerSection(doc, win);
  assert.equal(jump.parentElement, bar, 'jump moves into the bar on re-entry');
  assert.ok(bar.children.includes(jump), 'bar holds the jump');
  assert.ok(bar.children.includes(toggle), 'bar still holds the toggle');
  assert.equal(bar.children.length, 2, 'no duplicate toggle or jump');
  assert.equal(doc.getElementById('customerDensityToggle'), toggle, 'same toggle, not a second one');
  assert.ok(!filterPanel.children.includes(jump), 'jump leaves its old parent');
  assert.ok(list.classList.contains('cust-compact'), 'list stays compact by default');
});

test('D4: calling setup again with the jump already in the bar changes nothing', () => {
  const { doc } = makeDoc();
  const win = makeWin();
  setupCustomerSection(doc, win);
  const bar = doc.getElementById('customerListToolbar');
  const jump = stubEl('button', doc);
  jump.className = 'sr-filter-jump';
  jump.dataset.srFilters = 'customers';
  bar.appendChild(jump);
  doc._jump = jump;
  setupCustomerSection(doc, win);
  assert.equal(bar.children.length, 2, 'still exactly toggle + jump');
  assert.equal(jump.parentElement, bar, 'jump stays in the bar');
});

test('behaviour: the density toggle still flips compact / detailed', () => {
  const { doc, list } = makeDoc();
  const win = makeWin();
  setupCustomerSection(doc, win);
  const toggle = doc.getElementById('customerDensityToggle');
  assert.ok(list.classList.contains('cust-compact'), 'compact by default');
  toggle.click();
  assert.ok(!list.classList.contains('cust-compact'), 'first click shows details');
  assert.equal(win.localStorage.getItem('shahdara_customer_density'), 'detailed');
  toggle.click();
  assert.ok(list.classList.contains('cust-compact'), 'second click returns to compact');
  assert.equal(win.localStorage.getItem('shahdara_customer_density'), 'compact');
});

// ---- Unchanged behaviour (source pins) ----------------------------------

test('behaviour: tapping the jump still scrolls to the filter panel', () => {
  // The jump is built by screen-router, untouched by this PR.
  assert.ok(screenRouterJs.includes("jump.dataset.srFilters = name"), 'jump still carries its screen key');
  assert.ok(screenRouterJs.includes("panel.scrollIntoView({ block: 'start', behavior: 'smooth' })"),
    'jump click still smooth-scrolls to the filter panel');
  assert.ok(screenRouterJs.includes('panel.parentNode.insertBefore(jump, panel)'),
    'jump still starts immediately before the filter panel');
});

test('behaviour: the filter panel still sits below the list in screen mode', () => {
  assert.match(screenRouterCss,
    /body\.sr-screen-mode\[data-screen="customers"\] #customerPane > \.sr-moved-filters \{ order: 1;/,
    'filter panel keeps its CSS order below the list');
});

test('behaviour: the panel still renders from the same state, mounted by id', () => {
  assert.ok(appJs.includes("$('#newCustomersPanel')"), 'render still mounts by #newCustomersPanel');
  assert.ok(appJs.includes('renderNewCustomersPanel()'), 'the panel renderer is unchanged');
});
