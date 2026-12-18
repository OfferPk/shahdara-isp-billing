// Slot D Add Customer form JS batch (2026-12-18).
// Lane: form-validation.js + duplicate-detection.js only (the Add
// Customer form files no open PR was touching). Pattern-fake data
// only; no customer data in this file. Message wording is pinned
// unchanged on purpose: the Urdu form ride maps these exact English
// strings to translation keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validatePakistanPhone,
  validateCustomerCnic,
  validatePakistanCnic,
  formatCnicDisplay,
  validatePositiveAmount,
  validateCustomerName,
  saveFormDraft,
  loadFormDraft,
  hasFormDraft,
  wireFormDraftAutosave
} from '../form-validation.js';
import { findPossibleDuplicateCustomers } from '../duplicate-detection.js';

test('phone typed with Urdu/Arabic digits validates like ASCII digits', () => {
  const urdu = validatePakistanPhone('۰۳۰۰ ۰۰۰۰۰۰۱');
  assert.equal(urdu.valid, true);
  assert.equal(urdu.type, 'pk-local');
  assert.match(urdu.message, /\+923000000001/);
  const arabic = validatePakistanPhone('٠٣٠٠ ٠٠٠٠٠٠١');
  assert.equal(arabic.valid, true);
  assert.equal(arabic.type, 'pk-local');
  const intl = validatePakistanPhone('+۹۲ ۳۰۰ ۰۰۰۰۰۰۱');
  assert.equal(intl.valid, true);
  assert.equal(intl.type, 'pk-international');
});

test('a Pakistani mobile with an extra digit is invalid, not generic-valid', () => {
  for (const value of ['+92 30000000011', '0092 30000000011', '030000000011']) {
    const res = validatePakistanPhone(value);
    assert.equal(res.valid, false, value);
    assert.equal(res.message, 'Invalid phone length (expected 10 to 15 digits).');
  }
  // A landline-shaped international number stays generic-valid.
  assert.equal(validatePakistanPhone('+92 2100000001').valid, true);
});

test('92 plus nine national digits is an incomplete mobile, with the tip', () => {
  const res = validatePakistanPhone('92 300000001');
  assert.equal(res.valid, false);
  assert.equal(res.tip, true);
  assert.equal(res.message, 'Incomplete Pakistani number (9/10 national digits).');
  assert.equal(validatePakistanPhone('923000000001').valid, true);
});

test('phone validation never throws on a non-string value', () => {
  assert.equal(validatePakistanPhone(3000000001).valid, true);
  assert.equal(validatePakistanPhone(null).empty, true);
  assert.equal(validatePakistanPhone(undefined).empty, true);
});

test('CNIC typed with Urdu digits validates, formats and displays', () => {
  const res = validateCustomerCnic('۱۱۱۱۱-۱۱۱۱۱۱۱-۱');
  assert.equal(res.valid, true);
  assert.equal(res.formatted, '11111-1111111-1');
  assert.equal(validatePakistanCnic('۱۱۱۱۱-۱۱۱۱۱۱۱-۱').valid, true);
  assert.equal(formatCnicDisplay('۱۱۱۱۱۱۱۱۱۱۱۱۱'), '11111-1111111-1');
});

test('amount must be a plain finite decimal; blank space is empty', () => {
  assert.equal(validatePositiveAmount('Infinity').valid, false);
  assert.equal(validatePositiveAmount('1e999').valid, false);
  assert.equal(validatePositiveAmount('0x10').valid, false);
  assert.equal(validatePositiveAmount(Infinity).valid, false);
  assert.equal(validatePositiveAmount('   ', { required: true }).valid, false);
  assert.equal(validatePositiveAmount('   ', { required: false }).value, null);
  assert.equal(validatePositiveAmount(' 1500 ').value, 1500);
  assert.equal(validatePositiveAmount('۱۵۰۰').value, 1500);
});

test('punctuation alone is not a customer name', () => {
  assert.equal(validateCustomerName('..').valid, false);
  assert.equal(validateCustomerName('A.').valid, false);
  assert.equal(validateCustomerName('Pattern Fake Customer 01').valid, true);
  assert.equal(validateCustomerName('ٹیسٹ کسٹمر').valid, true);
});

const saved = (overrides = {}) => ({
  id: 'fixture-1', customerNumber: 101, name: 'Fixture Customer',
  phone: '', address: '', mohalla: '', zone: '', ...overrides
});

test('duplicate matcher sees the Urdu name on both sides', () => {
  const bySavedUrdu = findPossibleDuplicateCustomers(
    [saved({ name: 'Other Name', nameUrdu: 'ٹیسٹ کسٹمر' })],
    { name: 'ٹیسٹ کسٹمر' });
  assert.equal(bySavedUrdu.length, 1);
  assert.ok(bySavedUrdu[0].reasons.some(r => r.field === 'name' && r.type === 'exact'));
  const byDraftUrdu = findPossibleDuplicateCustomers(
    [saved({ name: 'Other Name', nameUrdu: 'ٹیسٹ کسٹمر' })],
    { name: 'Different Name', nameUrdu: 'ٹیسٹ کسٹمر' });
  assert.equal(byDraftUrdu.length, 1);
});

test('duplicate mohalla context reads the legacy area alias', () => {
  const result = findPossibleDuplicateCustomers(
    [saved({ mohalla: '', area: 'Test Mohalla 1' })],
    { name: 'Fixture Customer', mohalla: 'Test Mohalla 1' });
  assert.equal(result.length, 1);
  assert.ok(result[0].reasons.some(r => r.field === 'mohalla' && r.type === 'context'));
});

test('partial address match needs whole words, not a digit prefix', () => {
  assert.equal(findPossibleDuplicateCustomers(
    [saved({ name: 'Other Name', address: 'Pattern Street 10, Test Town' })],
    { name: 'New Person', address: 'Pattern Street 1' }).length, 0);
  assert.equal(findPossibleDuplicateCustomers(
    [saved({ name: 'Other Name', address: 'Flat 8, Pattern Market, Test Town' })],
    { name: 'New Person', address: 'Pattern Market' }).length, 1);
});

test('duplicate exclude-id compares across string/number, sort is NaN-safe', () => {
  assert.equal(findPossibleDuplicateCustomers(
    [saved({ id: 101 })], { customerId: '101', name: 'Fixture Customer' }).length, 0);
  const sorted = findPossibleDuplicateCustomers([
    saved({ id: 'fixture-a', customerNumber: 'A9' }),
    saved({ id: 'fixture-b', customerNumber: 102 })
  ], { name: 'Fixture Customer' });
  assert.deepEqual(sorted.map(m => m.customer.id), ['fixture-a', 'fixture-b']);
});

function fakeStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

test('corrupt or non-object draft is dropped, unchecked box is not content', () => {
  const storage = fakeStorage();
  storage.setItem('shahdara_draft_f', '123');
  assert.equal(loadFormDraft('f', storage), null);
  assert.equal(storage.getItem('shahdara_draft_f'), null);
  assert.equal(saveFormDraft('f', { agree: false }, storage), false);
  assert.equal(hasFormDraft('f', storage), false);
  assert.equal(saveFormDraft('f', { agree: true }, storage), true);
});

function fakeSelect(name, values) {
  const el = {
    name, type: 'select-one', options: values.map(value => ({ value })),
    dispatched: [],
    dispatchEvent(event) { this.dispatched.push(event.type); return true; }
  };
  let current = '';
  Object.defineProperty(el, 'value', {
    get: () => current,
    set: v => { current = el.options.some(o => o.value === v) ? v : ''; }
  });
  return el;
}

test('draft restore preserves a select value whose options are not loaded yet', () => {
  const storage = fakeStorage();
  saveFormDraft('addCustomerForm', { referredBy: 'fixture-9' }, storage);
  const referred = fakeSelect('referredBy', ['']);
  const form = { id: 'addCustomerForm', elements: [referred], addEventListener: () => {} };
  const ctl = wireFormDraftAutosave(form, 'addCustomerForm', { storage });
  assert.equal(ctl.restore(), true);
  assert.equal(referred.value, 'fixture-9');
});

test('draft restore announces restored fields so dependent hints refresh', () => {
  const storage = fakeStorage();
  saveFormDraft('addCustomerForm', { name: 'Pattern Fake Customer 01', packageId: 'pkg-1' }, storage);
  const events = [];
  const nameEl = {
    name: 'name', type: 'text', value: '',
    dispatchEvent(event) { events.push(`name:${event.type}`); return true; }
  };
  const packageEl = fakeSelect('packageId', ['', 'pkg-1']);
  const form = { id: 'addCustomerForm', elements: [nameEl, packageEl], addEventListener: () => {} };
  const ctl = wireFormDraftAutosave(form, 'addCustomerForm', { storage });
  assert.equal(ctl.restore(), true);
  assert.equal(nameEl.value, 'Pattern Fake Customer 01');
  assert.equal(packageEl.value, 'pkg-1');
  assert.deepEqual(events, ['name:input', 'name:change']);
  assert.deepEqual(packageEl.dispatched, ['input', 'change']);
});

test('draft restore skips object values instead of printing them', () => {
  const storage = fakeStorage();
  storage.setItem('shahdara_draft_addCustomerForm', JSON.stringify({ name: { x: 1 } }));
  const nameEl = { name: 'name', type: 'text', value: '' };
  const form = { id: 'addCustomerForm', elements: [nameEl], addEventListener: () => {} };
  const ctl = wireFormDraftAutosave(form, 'addCustomerForm', { storage });
  assert.equal(ctl.restore(), false);
  assert.equal(nameEl.value, '');
});

test('clearing a draft cancels the pending debounced save', async () => {
  const storage = fakeStorage();
  const nameEl = { name: 'name', type: 'text', value: 'Pattern Fake Customer 01' };
  const listeners = {};
  const form = {
    id: 'addCustomerForm', elements: [nameEl],
    addEventListener: (type, fn) => { listeners[type] = fn; }
  };
  const ctl = wireFormDraftAutosave(form, 'addCustomerForm', { storage });
  listeners.input();
  ctl.clear();
  assert.equal(ctl.getDraft(), null);
  await new Promise(resolve => setTimeout(resolve, 350));
  assert.equal(ctl.getDraft(), null, 'discarded draft must not resurrect');
});
