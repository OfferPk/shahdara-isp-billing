// Add Customer data/plan JS batch (2026-12-18): customer-plan.js guards.
// Pattern-fake data only; no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePlan, applyCustomerPlan, parsePlanFee, setupCustomerPlan, setupInlineBillEdit } from '../customer-plan.js';

const ref = new Date('2026-12-18T00:00:00Z');
const fakeCustomer = (over = {}) => ({
  id: 'fake-1', customerNumber: 901, name: 'Pattern Fake 01', phone: '03000000001',
  monthlySellingAmount: null, packageSpeed: '', connectionDate: null, bills: [], packageHistory: [], ...over
});

test('plan fee reads Urdu/Arabic digits and grouped thousands', () => {
  assert.equal(normalizePlan({ fee: '۱۵۰۰' }).fee, 1500);
  assert.equal(normalizePlan({ fee: '١٥٠٠' }).fee, 1500);
  assert.equal(normalizePlan({ fee: '1,500' }).fee, 1500);
  assert.equal(normalizePlan({ fee: '1 500' }).fee, 1500);
  assert.equal(normalizePlan({ fee: '۱٬۵۰۰' }).fee, 1500);
  assert.equal(parsePlanFee(''), null);
  assert.ok(Number.isNaN(parsePlanFee('abc')));
  assert.throws(() => normalizePlan({ fee: '-۱۵۰۰' }), /greater than zero/);
});

test('plan connection date is guarded before save; package id trims/case-folds', () => {
  assert.throws(() => normalizePlan({ fee: '1500', connectionDate: '2026-13-45' }), /valid connection date/);
  assert.throws(() => normalizePlan({ fee: '1500', connectionDate: '2026-02-30' }), /valid connection date/);
  assert.throws(() => normalizePlan({ connectionDate: 'abc' }), /valid connection date/);
  assert.equal(normalizePlan({ connectionDate: ' 2026-12-01 ' }).connectionDate, '2026-12-01');
  assert.deepEqual(normalizePlan({ packageId: ' 5MBPS-150GB ' }),
    { packageLabel: '5Mbps / 150GB', fee: 1500, connectionDate: null });
  // Future (scheduled) connection stays allowed.
  assert.equal(normalizePlan({ fee: '1500', connectionDate: '2027-01-15' }).connectionDate, '2027-01-15');
});

test('plan fee is whole paisa; rounds-to-zero is refused', () => {
  assert.equal(normalizePlan({ fee: '1500.505' }).fee, 1500.51);
  assert.throws(() => normalizePlan({ fee: '0.001' }), /greater than zero/);
});

test('applyCustomerPlan guards direct callers and is idempotent', () => {
  const state = { customers: [fakeCustomer()] };
  const applied = applyCustomerPlan(state, 'fake-1',
    { packageLabel: '5Mbps / 150GB', fee: '۱٬۵۰۰', connectionDate: ' 2026-12-01 ' }, ref);
  assert.equal(applied.nextState.customers[0].monthlySellingAmount, 1500);
  assert.equal(applied.nextState.customers[0].connectionDate, '2026-12-01');
  assert.equal(Number(applied.billed.dueAmount), 1500);

  const again = applyCustomerPlan(applied.nextState, 'fake-1',
    { packageLabel: '5Mbps / 150GB', fee: 1500, connectionDate: '2026-12-01' }, ref);
  assert.equal(again.alreadyApplied, true);
  assert.equal(again.nextState, applied.nextState, 'second apply returns same state');
  assert.equal(again.nextState.customers[0].packageHistory.length, 1, 'no duplicate history');

  const labelled = { customers: [fakeCustomer({ packageSpeed: '5Mbps / 150GB', monthlySellingAmount: 1500 })] };
  const wiped = applyCustomerPlan(labelled, 'fake-1', { packageLabel: ' ', fee: null, connectionDate: null }, ref);
  assert.equal(wiped.nextState, labelled, 'whitespace label is a no-op, never a wipe');
  assert.throws(() => applyCustomerPlan(state, 'fake-1', { fee: 0 }, ref), /greater than zero/);
  assert.throws(() => applyCustomerPlan(state, 'fake-1', { fee: 1500, connectionDate: 'junk' }, ref), /valid connection date/);
});

// ---- fake DOM for setupCustomerPlan / setupInlineBillEdit ----
class El {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.id = ''; this.value = ''; this.className = '';
    this.dataset = {}; this.attributes = {}; this.listeners = {}; this.childrenBySelector = {};
    this.textContent = ''; this.hidden = false; this.focused = false; this.defaultValue = '';
  }
  setAttribute(k, v) { this.attributes[k] = v; }
  removeAttribute(k) { delete this.attributes[k]; }
  getAttribute(k) { return this.attributes[k]; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  dispatch(type, event = {}) {
    const ev = { preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...event };
    for (const fn of this.listeners[type] ?? []) fn(ev);
    return ev;
  }
  querySelector(sel) { return this.childrenBySelector[sel] ?? null; }
  querySelectorAll(sel) { return this.childrenBySelector[sel] ?? []; }
  dispatchEvent() { return true; }
  focus() { this.focused = true; }
  select() {}
  closest() { return this.closestEl ?? null; }
  insertBefore() {}
  appendChild() {}
}

function planDom() {
  const timers = [];
  const toasts = [];
  const events = [];
  let state = { customers: [] };
  let commits = 0;
  const ctl = {
    getState: () => state,
    commitState: next => { state = next; commits += 1; },
    open: () => {}
  };
  const form = new El('form');
  const fields = new El('div');
  const errorBox = new El('p'); errorBox.hidden = true;
  const nameInput = new El('input'); nameInput.value = 'Pattern Fake 01';
  const continueBtn = new El('button');
  const pkgSel = new El('select');
  Object.defineProperty(pkgSel, 'selectedOptions', {
    get: () => [pkgSel.value === '5mbps-150gb' ? { dataset: { price: '1500' } } : { dataset: {} }]
  });
  const feeInput = new El('input');
  const dateInput = new El('input');
  const hint = new El('p');
  const speedInput = new El('input');
  const sellInput = new El('input');
  const speedLabel = new El('label');
  speedLabel.parentNode = { insertBefore() {} };
  speedInput.closestEl = speedLabel;
  const pickerSel = new El('select');

  const byId = {
    addCustomerForm: form, newCustomerFields: fields, addCustomerError: errorBox,
    newCustomerName: nameInput, continueNewCustomerAnyway: continueBtn,
    packageSpeedInput: speedInput, monthlySellingAmountInput: sellInput
  };
  const docListeners = {};
  const doc = {
    getElementById: id => byId[id] ?? null,
    createElement: tag => {
      const el = new El(tag);
      el.childrenBySelector = {
        '#newCustomerPackage': pkgSel, '#newCustomerFee': feeInput,
        '#newCustomerConnectionDate': dateInput, '#newCustomerPlanHint': hint,
        select: pickerSel
      };
      return el;
    },
    addEventListener: (type, fn) => { (docListeners[type] ??= []).push(fn); },
    dispatchEvent: ev => { events.push(ev); return true; }
  };
  const win = {
    setTimeout: fn => { timers.push(fn); return timers.length; },
    toast: (msg, opts) => toasts.push({ msg, opts }),
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    Event: class { constructor(type, init) { this.type = type; this.bubbles = init?.bubbles; } }
  };
  const flush = () => { while (timers.length) timers.shift()(); };
  setupCustomerPlan({ win, doc, getController: () => ctl });
  return {
    form, pkgSel, feeInput, dateInput, hint, errorBox, continueBtn, nameInput,
    speedInput, sellInput, pickerSel, toasts, events, flush, docListeners,
    get state() { return state; }, set state(v) { state = v; },
    get commits() { return commits; }
  };
}

test('hint promises what save does; clearing package clears only the auto fee', () => {
  const d = planDom();
  d.pkgSel.value = '5mbps-150gb';
  d.pkgSel.dispatch('change');
  assert.equal(d.feeInput.value, '1500');
  d.feeInput.value = '';
  d.feeInput.dispatch('input');
  assert.match(d.hint.textContent, /1,500/, 'package price still billed, hint says so');
  assert.equal(d.hint.dataset.state, 'billed');
  d.feeInput.value = '-5';
  d.feeInput.dispatch('input');
  assert.equal(d.hint.dataset.state, 'error', 'invalid typed fee is not "no fee"');

  const d2 = planDom();
  d2.pkgSel.value = '5mbps-150gb'; d2.pkgSel.dispatch('change');
  d2.pkgSel.value = ''; d2.pkgSel.dispatch('change');
  assert.equal(d2.feeInput.value, '', 'auto fee cleared with package');
  d2.feeInput.value = '1350'; d2.feeInput.dispatch('input');
  d2.pkgSel.value = '5mbps-150gb'; d2.pkgSel.dispatch('change');
  d2.feeInput.value = '1350'; d2.feeInput.dispatch('input');
  d2.pkgSel.value = ''; d2.pkgSel.dispatch('change');
  assert.equal(d2.feeInput.value, '1350', 'hand-typed fee kept');
});

test('invalid plan blocks submit and continue-anyway, focuses the right field, clears on fix', () => {
  const d = planDom();
  d.feeInput.value = '1500';
  d.dateInput.value = '2026-02-30';
  const ev = d.form.dispatch('submit');
  assert.equal(ev.defaultPrevented, true);
  assert.equal(d.dateInput.focused, true, 'date error focuses date field');
  assert.equal(d.dateInput.attributes['aria-invalid'], 'true');
  assert.equal(d.errorBox.hidden, false);
  d.dateInput.value = '2026-12-01';
  d.dateInput.dispatch('input');
  assert.equal(d.dateInput.attributes['aria-invalid'], undefined);
  assert.equal(d.errorBox.hidden, true, 'plan error cleared on correction');

  const d2 = planDom();
  d2.feeInput.value = '0';
  const click = d2.continueBtn.dispatch('click');
  assert.equal(click.defaultPrevented, true, 'continue-anyway cannot silently drop the plan');
  assert.equal(click.stopped, true);
  assert.equal(d2.feeInput.focused, true);
});

test('double save watch applies once; plan lands on the typed name among many', () => {
  const d = planDom();
  d.pkgSel.value = '5mbps-150gb'; d.pkgSel.dispatch('change');
  d.form.dispatch('submit');
  d.form.dispatch('submit');
  d.state = { customers: [fakeCustomer()] };
  d.flush();
  assert.equal(d.commits, 1, 'one commit for double submit');
  assert.equal(d.toasts.length, 1, 'one toast');
  assert.equal(d.events.filter(e => e.type === 'customer-plan:applied').length, 1);
  assert.equal(d.state.customers[0].monthlySellingAmount, 1500);

  const d2 = planDom();
  d2.feeInput.value = '1500';
  d2.form.dispatch('submit');
  d2.state = { customers: [fakeCustomer({ id: 'stranger', name: 'Someone Else' }), fakeCustomer()] };
  d2.flush();
  assert.equal(d2.state.customers[0].monthlySellingAmount, null, 'stranger untouched');
  assert.equal(d2.state.customers[1].monthlySellingAmount, 1500, 'typed name receives plan');

  const d3 = planDom();
  d3.feeInput.value = '1500';
  d3.form.dispatch('submit');
  d3.state = { customers: [fakeCustomer({ id: 'a', name: 'Alpha' }), fakeCustomer({ id: 'b', name: 'Beta' })] };
  d3.flush();
  assert.equal(d3.commits, 0, 'ambiguous add applies to nobody');
  assert.equal(d3.toasts.length, 1, 'operator is told');
});

test('untouched default connection date rolls to today; picked date kept', () => {
  const d = planDom();
  const pktToday = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);
  d.dateInput.value = '2020-01-01';
  d.dateInput.defaultValue = '2020-01-01';
  for (const fn of d.docListeners['add-customer:opened'] ?? []) fn();
  d.flush();
  assert.equal(d.dateInput.value, pktToday);
  d.dateInput.value = '2020-06-01';
  for (const fn of d.docListeners['add-customer:opened'] ?? []) fn();
  d.flush();
  assert.equal(d.dateInput.value, '2020-06-01', 'custom/draft date kept');
});

test('profile picker clear removes only picker-filled values', () => {
  const d = planDom();
  d.pickerSel.value = '5mbps-150gb';
  d.pickerSel.dispatch('change');
  assert.equal(d.speedInput.value, '5Mbps / 150GB');
  assert.equal(d.sellInput.value, '1500');
  d.pickerSel.value = '';
  d.pickerSel.dispatch('change');
  assert.equal(d.speedInput.value, '');
  assert.equal(d.sellInput.value, '');
  d.pickerSel.value = '5mbps-150gb';
  d.pickerSel.dispatch('change');
  d.sellInput.value = '1350';
  d.pickerSel.value = '';
  d.pickerSel.dispatch('change');
  assert.equal(d.sellInput.value, '1350', 'hand-edited amount kept');
});

function inlineDom() {
  const toasts = [];
  let state = { customers: [
    fakeCustomer({ id: 42, customerNumber: 42 }),
    fakeCustomer({ id: 'fake-2', customerNumber: 43, name: 'Pattern Fake 02' })
  ] };
  let commits = 0;
  const ctl = { getState: () => state, commitState: next => { state = next; commits += 1; } };
  const dialog = new El('dialog');
  dialog.open = false;
  dialog.close = () => { dialog.open = false; };
  dialog.showModal = () => { if (dialog.open) throw new Error('already open'); dialog.open = true; };
  const form = new El('form');
  const feeInput = new El('input');
  const pkgSelect = new El('select');
  Object.defineProperty(pkgSelect, 'selectedOptions', {
    get: () => [pkgSelect.value === '5mbps-150gb' ? { dataset: { price: '1500' } } : { dataset: {} }]
  });
  const errorBox = new El('p'); errorBox.hidden = true;
  dialog.childrenBySelector = {
    '#inlineBillEditForm': form, '#inlineBillFeeInput': feeInput,
    '#inlineBillPackageSelect': pkgSelect, '#inlineBillEditEyebrow': new El('p'),
    '#inlineBillEditTitle': new El('h2'), '#inlineBillCustomerInfo': new El('p'),
    '#inlineBillError': errorBox, '#inlineBillSaveBtn': new El('button'),
    '[data-close-dialog]': [], '.inline-bill-quick-picks [data-fee]': []
  };
  const doc = {
    getElementById: id => (id === 'inlineBillEditDialog' ? dialog : null),
    createElement: tag => new El(tag),
    body: { appendChild() {} },
    addEventListener: () => {},
    querySelector: () => null
  };
  const win = { setTimeout: fn => fn(), toast: (msg, opts) => toasts.push({ msg, opts }) };
  const first = setupInlineBillEdit({ win, doc, getController: () => ctl });
  const second = setupInlineBillEdit({ win, doc, getController: () => ctl });
  return {
    dialog, form, feeInput, pkgSelect, errorBox, toasts, first, second,
    get state() { return state; }, set state(v) { state = v; },
    get commits() { return commits; }
  };
}

test('inline bill edit: numeric id, already-open, Urdu fee, aria, double submit, scoped undo', () => {
  const d = inlineDom();
  assert.equal((d.form.listeners.submit ?? []).length, 1, 'setup twice wires once');
  d.first.open('42');
  assert.equal(d.dialog.open, true, 'string dataset id opens numeric stored id');
  d.first.open('42');
  assert.equal(d.dialog.open, true, 'second open does not throw');

  d.feeInput.value = '0';
  d.form.dispatch('submit');
  assert.equal(d.errorBox.hidden, false);
  assert.equal(d.feeInput.attributes['aria-invalid'], 'true');
  d.feeInput.value = '۱٬۵۰۰';
  d.feeInput.dispatch('input');
  assert.equal(d.feeInput.attributes['aria-invalid'], undefined, 'aria cleared on correction');
  d.form.dispatch('submit');
  d.form.dispatch('submit');
  assert.equal(d.commits, 1, 'double submit commits once');
  assert.equal(d.state.customers[0].monthlySellingAmount, 1500, 'Urdu grouped fee applied');

  // Another edit lands while the Undo toast is up; undo must keep it.
  d.state = { ...d.state, customers: d.state.customers.map(c =>
    c.id === 'fake-2' ? { ...c, monthlySellingAmount: 2000 } : c) };
  d.toasts[0].opts.onAction();
  assert.equal(d.state.customers[0].monthlySellingAmount, null, 'this customer restored');
  assert.equal(d.state.customers[1].monthlySellingAmount, 2000, 'intervening edit kept');
});
