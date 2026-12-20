import test from 'node:test';
import assert from 'node:assert/strict';
import {
  safeBadgeCount, ensureMoreNavBadge, setupMoreMenuSearch, filterMoreMenuFeatures,
  getMobileNavTabForScreen, syncMobileBottomNav, updateNavigationBadges
} from '../nav.js';
import {
  promoteDashboardPrimaryQuickActions, setupDashboardCollapsedSections,
  setupDashboardQuickActions, countDashboardQuickTiles
} from '../dashboard.js';

// Zero-deletion performance slot B (2026-12-20): bottom nav 5 with exact
// badges, dashboard 6 daily quick actions first, More search across the
// feature groups with an unchanged census, heavy sections collapsed
// until first open. Dummy fixture only; no customer data.

// Minimal fake DOM for probe/pin tests (dummy only, no app data).
class El {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null;
    this.dataset = {}; this.hidden = false; this.open = false; this.id = '';
    this._text = ''; this._attrs = {}; this._listeners = {}; this.value = '';
    const classes = new Set();
    this._classes = classes;
    this.classList = {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: c => classes.has(c),
      toggle: (c, force) => { const on = force === undefined ? !classes.has(c) : !!force; on ? classes.add(c) : classes.delete(c); return on; },
    };
  }
  set className(v) { this._classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => this._classes.add(c)); }
  get className() { return [...this._classes].join(' '); }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  setAttribute(k, v) { this._attrs[k] = String(v); if (k === 'id') this.id = String(v); }
  getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; }
  removeAttribute(k) { delete this._attrs[k]; }
  appendChild(child) {
    if (child.parentNode) child.parentNode.children = child.parentNode.children.filter(c => c !== child);
    child.parentNode = this; this.children.push(child); return child;
  }
  insertBefore(child, ref) {
    if (child.parentNode) child.parentNode.children = child.parentNode.children.filter(c => c !== child);
    child.parentNode = this;
    const i = ref ? this.children.indexOf(ref) : -1;
    if (i < 0) this.children.push(child); else this.children.splice(i, 0, child);
    return child;
  }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(c => c !== this); this.parentNode = null; }
  addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); }
  dispatch(type, event = {}) { (this._listeners[type] || []).forEach(fn => fn({ target: this, preventDefault() {}, ...event })); }
  click() { this.dispatch('click'); }
  closest(sel) { let n = this; while (n) { if (matches(n, sel)) return n; n = n.parentNode; } return null; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const out = [];
    const walk = n => { for (const c of n.children) { if (matches(c, sel)) out.push(c); walk(c); } };
    walk(this); return out;
  }
}
function matches(el, sel) {
  sel = String(sel).trim();
  if (sel.startsWith('#')) return el.id === sel.slice(1);
  if (sel.startsWith('.')) return el._classes.has(sel.slice(1));
  const m = /^\[([a-z-]+)(?:="([^"]*)")?\]$/.exec(sel);
  if (m) {
    const v = el.getAttribute(m[1]);
    return m[2] === undefined ? v !== null : v === m[2];
  }
  const tagClass = /^([a-z]+)\.([a-z-]+)$/.exec(sel);
  if (tagClass) return el.tagName === tagClass[1].toUpperCase() && el._classes.has(tagClass[2]);
  return el.tagName === sel.toUpperCase();
}
class Doc extends El {
  constructor() { super('#document'); }
  createElement(tag) { return new El(tag); }
  getElementById(id) { return this.querySelectorAll('#' + id)[0] || null; }
}
function el(doc, tag, { id = '', cls = '', text = '', attrs = {}, hidden = false } = {}, parent = null) {
  const e = doc.createElement(tag);
  if (id) { e.id = id; e.setAttribute('id', id); }
  if (cls) e.className = cls;
  if (text) e._text = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.hidden = hidden;
  if (parent) parent.appendChild(e);
  return e;
}

function buildDoc() {
  const doc = new Doc();
  const bar = el(doc, 'nav', { cls: 'mobile-bottom-nav' }, doc);
  for (const t of ['home', 'customers', 'collection', 'dues', 'more']) {
    const b = el(doc, 'button', { attrs: { 'data-mobile-nav': t } }, bar);
    el(doc, 'span', { cls: 'bottom-nav-label', text: t }, b);
    if (t === 'customers' || t === 'collection') {
      el(doc, 'span', { cls: 'bottom-nav-badge', text: '0', hidden: true, attrs: { 'data-nav-badge': t } }, b);
      b.classList.add('has-badge');
    }
  }
  const menu = el(doc, 'div', { id: 'mobileMoreMenu', cls: 'mobile-more-menu', hidden: true }, doc);
  el(doc, 'div', { cls: 'more-menu-header', text: 'More Features' }, menu);
  const groups = [['Billing', ['customers', 'backup', 'easypaisa']], ['Home', ['homeBudget']], ['Settings', ['shortcuts', 'field-tools']]];
  for (const [g, items] of groups) {
    el(doc, 'div', { cls: 'more-menu-section-label', text: g }, menu);
    for (const a of items) {
      const b = el(doc, 'button', { text: a, attrs: { 'data-mobile-more': a } }, menu);
      if (a === 'easypaisa') el(doc, 'span', { cls: 'more-menu-badge', text: '0', hidden: true, attrs: { 'data-nav-badge': 'easypaisa' } }, b);
    }
  }
  const field = el(doc, 'details', { id: 'moreMenuFieldToolsDetails' }, doc);
  el(doc, 'summary', { text: 'Field tools' }, field);
  el(doc, 'button', { text: 'otdr-trace', attrs: { 'data-mobile-more': 'otdr-trace' } }, field);
  const primary = el(doc, 'div', { id: 'homePrimaryActions', cls: 'home-primary-actions' }, doc);
  el(doc, 'button', { cls: 'home-primary-btn quick-action-tile', text: 'Quick Collect', attrs: { 'data-shortcut': 'quick-collect' } }, primary);
  el(doc, 'button', { id: 'quickActionAddCustomer', cls: 'home-primary-btn quick-action-tile', text: 'Add customer' }, primary);
  el(doc, 'button', { id: 'homeActionDuesList', cls: 'home-primary-btn quick-action-tile', text: 'Dues list' }, primary);
  el(doc, 'button', { id: 'quickActionInstallationDashboard', cls: 'home-primary-btn quick-action-tile', text: 'Installation' }, primary);
  const ops = el(doc, 'details', { id: 'moreMenuOpsToolsDetails' }, doc);
  const sum = el(doc, 'summary', {}, ops);
  el(doc, 'span', { text: 'Operations & Intelligence Tools (15 tools)' }, sum);
  const region = el(doc, 'div', { id: 'dashboardSecondaryRegion' }, ops);
  const quick = el(doc, 'div', { cls: 'dashboard-quick-actions' }, region);
  el(doc, 'button', { id: 'quickActionRecordExpense', cls: 'quick-action-tile', text: 'Record expense' }, quick);
  el(doc, 'button', { id: 'quickActionAnalytics', cls: 'quick-action-tile', text: 'Analytics' }, quick);
  for (const id of ['homeChartsCollapsible', 'homeProviderCostDetails']) {
    const d = el(doc, 'details', { id }, doc);
    el(doc, 'summary', { text: id }, d);
    el(doc, 'section', { text: 'dummy section body' }, d);
  }
  return doc;
}
function withDoc(doc, fn) {
  const prev = globalThis.document;
  globalThis.document = doc;
  try { return fn(); } finally { globalThis.document = prev; }
}

test('1 badge count: NaN and Infinity never paint', () => {
  assert.equal(safeBadgeCount(NaN), 0);
  assert.equal(safeBadgeCount(Infinity), 0);
  assert.equal(safeBadgeCount(undefined), 0);
  assert.equal(safeBadgeCount(null), 0);
});
test('2 badge count: negative, float and exact large counts', () => {
  assert.equal(safeBadgeCount(-3), 0);
  assert.equal(safeBadgeCount(4.9), 4);
  assert.equal(safeBadgeCount(1000), 1000);
});
test('3 More badge is created and shows the exact aggregate', () => {
  const doc = buildDoc();
  withDoc(doc, () => {
    const r = updateNavigationBadges({ customers: [] },
      { offlineQueueCount: NaN, conflictsCount: -2, opticalAlertCount: 2.7, otdrAlertCount: 1 });
    const more = doc.querySelector('[data-nav-badge="more"]');
    assert.ok(more);
    assert.equal(more.textContent, '3');
    assert.equal(more.hidden, false);
    assert.equal(r.moreCount, 3);
  });
});
test('4 More badge creation is idempotent', () => {
  const doc = buildDoc();
  assert.equal(ensureMoreNavBadge(doc), true);
  assert.equal(ensureMoreNavBadge(doc), true);
  assert.equal(doc.querySelectorAll('[data-nav-badge="more"]').length, 1);
});
test('5 Easypaisa badge only moves on an explicit caller count', () => {
  const doc = buildDoc();
  withDoc(doc, () => {
    updateNavigationBadges({ customers: [] }, {});
    assert.equal(doc.querySelector('[data-nav-badge="easypaisa"]').hidden, true);
    const r = updateNavigationBadges({ customers: [] }, { easypaisaCount: 3 });
    assert.equal(doc.querySelector('[data-nav-badge="easypaisa"]').textContent, '3');
    assert.equal(r.easypaisaCount, 3);
  });
});
test('6 damaged records never crash badge counting', () => {
  const doc = buildDoc();
  withDoc(doc, () => {
    const r = updateNavigationBadges(
      { customers: [null, { id: 'c1', customerNumber: 1, name: 'Dummy One', archived: false, bills: [null, { month: '2026-12', dueAmount: 500, status: 'pending' }] }] },
      { workOrdersCount: 'x', pendingActionsCount: -1 });
    assert.equal(r.overdueCount, 1);
    assert.equal(r.pendingActionsCount, 0);
  });
});
test('7 collect deep link selects the Collection tab', () => {
  assert.equal(getMobileNavTabForScreen('', '#/collect/cust-1'), 'collection');
  assert.equal(getMobileNavTabForScreen('', '#/bulk-collect'), 'collection');
});
test('8 customers deep link and More screens select their tabs', () => {
  assert.equal(getMobileNavTabForScreen('', '#/customers/cust-1'), 'customers');
  assert.equal(getMobileNavTabForScreen('installations'), 'more');
  assert.equal(getMobileNavTabForScreen('homeBudget'), 'more');
  assert.equal(getMobileNavTabForScreen('reports'), 'dues'); // Load/Nav 2026-12-21: Dues tab
  assert.equal(getMobileNavTabForScreen('home'), 'home');
});
test('9 sync mirrors aria-current and is-active on the 5 tabs', () => {
  const doc = buildDoc();
  withDoc(doc, () => {
    assert.equal(syncMobileBottomNav('customers', ''), 'customers');
    const btns = doc.querySelectorAll('[data-mobile-nav]');
    assert.equal(btns.length, 5);
    const active = btns.filter(b => b.getAttribute('aria-current') === 'page');
    assert.equal(active.length, 1);
    assert.equal(active[0].getAttribute('data-mobile-nav'), 'customers');
    assert.equal(active[0].classList.contains('is-active'), true);
  });
});
test('10 More search input is created once and Escape clears it', () => {
  const doc = buildDoc();
  assert.equal(setupMoreMenuSearch(doc), true);
  assert.equal(setupMoreMenuSearch(doc), false);
  const input = doc.getElementById('moreMenuSearchInput');
  assert.ok(input);
  input.value = 'backup';
  input.dispatch('input');
  assert.equal(doc.querySelectorAll('[data-mobile-more]').filter(b => !b.hidden).length, 1);
  input.dispatch('keydown', { key: 'Escape' });
  assert.equal(input.value, '');
  assert.equal(doc.querySelectorAll('[data-mobile-more]').filter(b => !b.hidden).length,
    doc.querySelectorAll('[data-mobile-more]').length);
});
test('11 group filter hides only empty groups, census unchanged', () => {
  const doc = buildDoc();
  setupMoreMenuSearch(doc);
  const total = doc.querySelectorAll('[data-mobile-more]').length;
  const r = filterMoreMenuFeatures('backup', doc);
  assert.equal(r.visible, 1);
  assert.equal(r.total, total);
  assert.equal(doc.querySelectorAll('[data-mobile-more]').length, total);
  const labels = doc.querySelectorAll('.more-menu-section-label');
  assert.equal(labels[0].hidden, false);
  assert.equal(labels[1].hidden, true);
  assert.equal(labels[2].hidden, true);
});
test('12 field-tool search opens its details, clear closes it again', () => {
  const doc = buildDoc();
  setupMoreMenuSearch(doc);
  assert.equal(filterMoreMenuFeatures('otdr', doc).visible, 1);
  assert.equal(doc.getElementById('moreMenuFieldToolsDetails').open, true);
  filterMoreMenuFeatures('', doc);
  assert.equal(doc.getElementById('moreMenuFieldToolsDetails').open, false);
});
test('13 dashboard primary quick actions are the daily six in order', () => {
  const doc = buildDoc();
  promoteDashboardPrimaryQuickActions(doc);
  const tiles = doc.getElementById('homePrimaryActions').querySelectorAll('.quick-action-tile');
  assert.equal(tiles.length, 6);
  assert.equal(tiles[0].getAttribute('data-shortcut'), 'quick-collect');
  assert.deepEqual(tiles.slice(1).map(t => t.id), [
    'quickActionAddCustomer', 'homeActionDuesList', 'quickActionInstallationDashboard',
    'quickActionCustomers', 'quickActionRecordExpense'
  ]);
});
test('14 tile census: only the Customers tile is added, summary count honest', () => {
  const doc = buildDoc();
  const before = countDashboardQuickTiles(doc);
  const r = promoteDashboardPrimaryQuickActions(doc);
  assert.equal(r.after.total, before.total + 1);
  assert.equal(r.primaryCount, 6);
  assert.equal(r.secondaryCount, before.secondary - 1);
  assert.ok(doc.getElementById('moreMenuOpsToolsDetails').textContent.includes('(1 tools)'));
});
test('15 promote is idempotent and Customers tile uses the existing path', () => {
  const doc = buildDoc();
  withDoc(doc, () => {
    let navClicks = 0;
    doc.querySelector('[data-mobile-nav="customers"]').addEventListener('click', () => { navClicks += 1; });
    setupDashboardQuickActions({});
    setupDashboardQuickActions({});
    assert.equal(doc.getElementById('homePrimaryActions').querySelectorAll('.quick-action-tile').length, 6);
    doc.getElementById('quickActionCustomers').click();
    assert.equal(navClicks, 1);
  });
});
test('16 heavy sections boot collapsed with aria-expanded false', () => {
  const doc = buildDoc();
  doc.getElementById('homeChartsCollapsible').open = true;
  const wired = setupDashboardCollapsedSections(doc, { schedule: fn => fn(), noTimeout: true });
  assert.ok(wired.length >= 3);
  const charts = doc.getElementById('homeChartsCollapsible');
  assert.equal(charts.open, false);
  assert.equal(charts.querySelector('summary').getAttribute('aria-expanded'), 'false');
});
test('17 first open shows then clears loading state, reopen never sticks', () => {
  const doc = buildDoc();
  setupDashboardCollapsedSections(doc, { schedule: fn => fn(), noTimeout: true });
  const charts = doc.getElementById('homeChartsCollapsible');
  charts.open = true;
  charts.dispatch('toggle');
  assert.equal(charts.querySelector('summary').getAttribute('aria-expanded'), 'true');
  assert.equal(charts.getAttribute('aria-busy'), null);
  assert.equal(charts.querySelectorAll('[data-perf-section-spinner]').length, 0);
  charts.open = false;
  charts.dispatch('toggle');
  charts.open = true;
  charts.dispatch('toggle');
  assert.equal(charts.open, true);
  assert.equal(charts.getAttribute('aria-busy'), null);
});
