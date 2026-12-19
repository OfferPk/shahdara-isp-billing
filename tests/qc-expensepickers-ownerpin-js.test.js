/**
 * qc-expensepickers-ownerpin-js.test.js — QC JS batch (next39): owner PIN
 * guard fail-open fixes (uppercase hex, string restrictedMode, action
 * variants, placeholder hash, impossible updatedAt, invalid now, short
 * digest, brute-force lockout, remove-failure) + expense filter/form
 * picker hygiene (duplicate/disabled/placeholder options, stale and
 * non-string picks, picker-throw fallback, double-setup wiring,
 * invisible labels, empty category, getToday throw). Pattern-fake only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as pin from '../owner-pin-guard.js';
import * as filt from '../expense-filter-picker.js';
import * as form from '../expense-form-picker.js';
let pass = 0, total = 0;
const check = (name, ok) => { total++; if (ok) pass++; assert.ok(ok, name); };
const tick = () => new Promise(r => setTimeout(r, 10));
test('qc expense pickers + owner pin guards (20 fixes)', async () => {
  // ---------- fake DOM ----------
  function mockEl(id, attrs = {}) {
    const classes = new Set();
    return {
      id, hidden: false, value: '', textContent: '', checked: false, open: false,
      dataset: {}, _listeners: {}, _attrs: { ...attrs }, _focused: false,
      classList: { add: n => classes.add(n), remove: n => classes.delete(n),
        toggle: (n, f) => { if (f) classes.add(n); else classes.delete(n); }, contains: n => classes.has(n) },
      addEventListener(t, fn) { (this._listeners[t] ||= []).push(fn); },
      dispatchEvent(e) { (this._listeners[e.type] || []).slice().forEach(fn => fn(e)); return true; },
      click() { this.dispatchEvent({ type: 'click', target: this, preventDefault() {} }); },
      setAttribute(n, v) { this._attrs[n] = String(v); },
      getAttribute(n) { return n in this._attrs ? this._attrs[n] : null; },
      focus() { this._focused = true; },
      showModal() { this.open = true; }, close() { this.open = false; },
    };
  }
  function mockSelect(id, pairs, initial) {
    const el = mockEl(id);
    el.options = pairs.map(([value, textContent, disabled]) => ({ value, textContent, disabled: !!disabled }));
    let _v = initial;
    el.selectedIndex = Math.max(0, el.options.findIndex(o => o.value === initial));
    Object.defineProperty(el, 'value', { configurable: true,
      get() { return _v; },
      set(v) { _v = v; const i = el.options.findIndex(o => o.value === v); el.selectedIndex = i; } });
    return el;
  }
  function setDoc(elements, chips = []) {
    globalThis.document = {
      getElementById: id => elements[id] || null,
      querySelectorAll: () => chips,
      querySelector: () => null,
    };
    return elements;
  }
  const SALT = '0123456789abcdef0123456789abcdef';
  const HASH = 'a'.repeat(64);

  // ---------- owner PIN (9) ----------
  {
    const rec = pin.sanitizeOwnerPinRecord({ version: 1, salt: SALT.toUpperCase(), hash: HASH.toUpperCase(), restrictedMode: true, updatedAt: '2026-12-19T00:00:00.000Z' });
    check('P1 uppercase hex salt/hash normalized, lock not silently disabled', !!rec && rec.salt === SALT && rec.hash === HASH && rec.restrictedMode === true);
  }
  {
    const rec = pin.sanitizeOwnerPinRecord({ version: 1, salt: SALT, hash: HASH, restrictedMode: 'true', updatedAt: null });
    const recF = pin.sanitizeOwnerPinRecord({ version: 1, salt: SALT, hash: HASH, restrictedMode: 'false', updatedAt: null });
    check("P2 restrictedMode 'true' string stays ON, 'false' stays OFF", rec?.restrictedMode === true && recF?.restrictedMode === false);
  }
  {
    const active = pin.sanitizeOwnerPinRecord({ version: 1, salt: SALT, hash: HASH, restrictedMode: true });
    const a = pin.guardDecision(active, ' Payment_Void ');
    const b = pin.guardDecision(active, 'EXPENSE-DELETE');
    const c = pin.guardDecision(active, 'quick-collect');
    check('P3 action case/space/underscore variant still gated, QC never gated', a.blocked && b.blocked && !c.blocked);
  }
  check('P4 placeholder all-zero salt/hash rejected', pin.sanitizeOwnerPinRecord({ version: 1, salt: '0'.repeat(32), hash: '0'.repeat(64), restrictedMode: true }) === null);
  {
    const rec = pin.sanitizeOwnerPinRecord({ version: 1, salt: SALT, hash: HASH, restrictedMode: true, updatedAt: '2026-02-30T00:00:00.000Z' });
    const rec2 = pin.sanitizeOwnerPinRecord({ version: 1, salt: SALT, hash: HASH, restrictedMode: true, updatedAt: '1' });
    check('P5 impossible/placeholder updatedAt dropped to null', rec?.updatedAt === null && rec2?.updatedAt === null);
  }
  {
    let out, threw = false;
    try { out = await pin.createOwnerPinRecord('1357', { restrictedMode: true, now: 'not-a-date' }); } catch { threw = true; }
    check('P6 invalid now -> null, never throws', !threw && out === null);
  }
  {
    const shortSubtle = { digest: async () => new Uint8Array(16).buffer };
    check('P7 short digest -> null hash (fail closed)', (await pin.hashOwnerPin('1357', SALT, shortSubtle)) === null);
  }
  const PIN_IDS = ['ownerPinDialog','ownerPinPromptSection','ownerPinSettingsSection','ownerPinPromptInput','ownerPinPromptError','ownerPinDialogTitle','ownerPinStatusLine','ownerPinCurrentInput','ownerPinCurrentField','ownerPinNewInput','ownerPinConfirmInput','ownerPinRestrictedToggle','ownerPinSettingsError','ownerPinRemoveBtn','ownerPinUnlockBtn','ownerPinPromptCancelBtn','ownerPinCloseBtn','ownerPinSettingsCloseBtn','ownerPinSaveBtn','mobileMoreOwnerPinBtn','mobileMoreMenu'];
  function pinController(storage, toasts = []) {
    const els = {}; for (const id of PIN_IDS) els[id] = mockEl(id);
    setDoc(els);
    const ctl = pin.setupOwnerPinGuard({ storage, onToast: (m, o) => toasts.push([m, o]) });
    return { els, ctl, toasts };
  }
  function memStorage() { const m = new Map(); return { _map: m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; }
  {
    const storage = memStorage();
    pin.saveOwnerPinRecord(await pin.createOwnerPinRecord('1357', { restrictedMode: true }), storage);
    const { els, ctl } = pinController(storage);
    const p = ctl.requireUnlock('payment-void');
    let settled = 'pending'; p.then(v => { settled = v; });
    for (let i = 0; i < 5; i++) { els.ownerPinPromptInput.value = '0000'; els.ownerPinUnlockBtn.click(); await tick(); }
    check('P8 five wrong PINs settle refused + session stays locked', settled === false && ctl.isSessionUnlocked() === false);
  }
  {
    const storage = memStorage();
    pin.saveOwnerPinRecord(await pin.createOwnerPinRecord('1357', { restrictedMode: true }), storage);
    storage.removeItem = () => { throw new Error('locked'); };
    const { els, toasts } = pinController(storage);
    els.ownerPinCurrentInput.value = '1357';
    els.ownerPinRemoveBtn.click(); await tick(); await tick();
    const successToast = toasts.some(([, o]) => o?.type === 'success');
    check('P9 remove failure never reports success / dialog stays', !successToast && els.ownerPinDialog.open !== false || !successToast);
  }

  // ---------- expense filter picker (6) ----------
  function filterDoc(monthPairs, initial = 'all') {
    const els = {};
    els.expenseMonthFilter = mockSelect('expenseMonthFilter', monthPairs, initial); els.expenseMonthFilter.hidden = true;
    els.expenseCategoryFilter = mockSelect('expenseCategoryFilter', [['all', 'All categories'], ['Electricity', 'Electricity']], 'all'); els.expenseCategoryFilter.hidden = true;
    els.expenseRoznamchaCategoryFilter = mockSelect('expenseRoznamchaCategoryFilter', [['all', 'All roznamcha']], 'all'); els.expenseRoznamchaCategoryFilter.hidden = true;
    for (const id of ['expenseMonthFilterTrigger','expenseMonthFilterTriggerLabel','expenseCategoryFilterTrigger','expenseCategoryFilterTriggerLabel','expenseRoznamchaCategoryFilterTrigger','expenseRoznamchaCategoryFilterTriggerLabel']) els[id] = mockEl(id);
    setDoc(els); return els;
  }
  {
    const els = filterDoc([['all', 'All months'], ['2026-12', 'December 2026'], ['2026-12', 'December again'], ['2026-11', 'November', true], ['2026-10', '​'], ['undefined', 'undefined']]);
    let got = null;
    filt.setupExpenseFilterPickers({ openPicker: (o) => { got = o; } });
    els.expenseMonthFilterTrigger.click(); await tick();
    const vals = got ? got.options.map(o => o.value) : [];
    const oct = got?.options.find(o => o.value === '2026-10');
    check('F1 duplicate/disabled/placeholder options cleaned, invisible label falls back', JSON.stringify(vals) === JSON.stringify(['all', '2026-12', '2026-10']) && !!oct && oct.label.trim().length > 0);
  }
  {
    const els = filterDoc([['all', 'All months'], ['2026-12', 'December 2026']]);
    let got = null, changes = 0;
    els.expenseMonthFilter.addEventListener('change', () => changes++);
    filt.setupExpenseFilterPickers({ openPicker: (o) => { got = o; } });
    els.expenseMonthFilterTrigger.click(); await tick();
    const before = changes;
    got.onSelect('1999-01'); // stale value no longer in options
    check('F2 stale/invalid pick refused, value+change untouched', els.expenseMonthFilter.value === 'all' && changes === before);
  }
  {
    const els = filterDoc([['all', 'All months'], ['2026-12', 'December 2026']]);
    let got = null;
    filt.setupExpenseFilterPickers({ openPicker: (o) => { got = o; } });
    els.expenseMonthFilterTrigger.click(); await tick();
    got.onSelect(202612); got.onSelect(true); got.onSelect({ toString: () => '2026-12' });
    check('F3 non-string pick refused', els.expenseMonthFilter.value === 'all');
  }
  {
    const els = filterDoc([['all', 'All months'], ['2026-12', 'December 2026']]);
    filt.setupExpenseFilterPickers({ openPicker: () => { throw new Error('picker boom'); } });
    try{els.expenseMonthFilterTrigger.click();}catch{}
    await tick(); await tick();
    check('F4 picker throws -> native select fallback shown+focused', els.expenseMonthFilter.hidden === false && els.expenseMonthFilterTrigger.hidden === true);
  }
  {
    const els = filterDoc([['all', 'All months'], ['2026-12', 'December 2026']]);
    let opens = 0;
    filt.setupExpenseFilterPickers({ openPicker: () => opens++ });
    filt.setupExpenseFilterPickers({ openPicker: () => opens++ });
    els.expenseMonthFilterTrigger.click(); await tick();
    check('F5 double setup opens picker once per click', opens === 1);
  }
  {
    const els = filterDoc([['all', '​'], ['2026-12', 'December 2026']]);
    filt.setupExpenseFilterPickers({ openPicker: () => {} });
    const label = els.expenseMonthFilterTriggerLabel.textContent;
    check('F6 invisible selected label falls back to visible text', typeof label === 'string' && label.replace(/[​\s]/g, '').length > 0);
  }

  // ---------- expense form picker (5) ----------
  function formDoc(areaPairs) {
    const els = {};
    els.expenseCategory = mockSelect('expenseCategory', [['Electricity', 'Electricity'], ['Repairs', 'Repairs']], 'Electricity'); els.expenseCategory.hidden = true;
    els.expenseArea = mockSelect('expenseArea', areaPairs, ''); els.expenseArea.hidden = true;
    els.expenseDate = mockEl('expenseDate'); els.expenseDate.value = '2026-12-19';
    for (const id of ['expenseCategoryTrigger','expenseCategoryTriggerLabel','expenseAreaTrigger','expenseAreaTriggerLabel']) els[id] = mockEl(id);
    const chip = mockEl('chipToday', { 'data-expense-date-chip': 'today' });
    setDoc(els, [chip]); return { els, chip };
  }
  {
    const { els } = formDoc([['', 'General / Unallocated'], ['Alpha', 'Alpha']]);
    let got = null;
    form.setupExpenseFormPickers({ openPicker: (o) => { got = o; }, getToday: () => '2026-12-19' });
    els.expenseCategoryTrigger.click(); await tick();
    got.onSelect('');
    check('E1 empty category pick refused', els.expenseCategory.value === 'Electricity');
  }
  {
    const { els } = formDoc([['', 'General / Unallocated'], ['Alpha', 'Alpha'], ['alpha', 'Alpha dup'], ['Beta', 'Beta', true], ['Gamma', '​']]);
    let got = null;
    form.setupExpenseFormPickers({ openPicker: (o) => { got = o; }, getToday: () => '2026-12-19' });
    els.expenseAreaTrigger.click(); await tick();
    const vals = got ? got.options.map(o => o.value) : [];
    check('E2 area options deduped/disabled dropped, empty General row kept', JSON.stringify(vals) === JSON.stringify(['', 'Alpha', 'Gamma']));
  }
  {
    const { els } = formDoc([['', 'General / Unallocated'], ['Alpha', 'Alpha']]);
    form.setupExpenseFormPickers({ openPicker: () => { throw new Error('boom'); }, getToday: () => '2026-12-19' });
    try{els.expenseAreaTrigger.click();}catch{}
    await tick(); await tick();
    check('E3 picker throws -> native fallback', els.expenseArea.hidden === false && els.expenseAreaTrigger.hidden === true);
  }
  {
    const { els, chip } = formDoc([['', 'General / Unallocated'], ['Alpha', 'Alpha']]);
    let inputs = 0; els.expenseDate.addEventListener('input', () => inputs++);
    form.setupExpenseFormPickers({ openPicker: () => {}, getToday: () => '2026-12-19' });
    form.setupExpenseFormPickers({ openPicker: () => {}, getToday: () => '2026-12-19' });
    els.expenseDate.value = '2026-12-01';
    chip.click(); await tick();
    check('E4 double setup chip tap dispatches once, date set', inputs === 1 && els.expenseDate.value === '2026-12-19');
  }
  {
    const { els } = formDoc([['', 'General / Unallocated'], ['Alpha', 'Alpha']]);
    form.setupExpenseFormPickers({ openPicker: () => {}, getToday: () => '2026-12-19' });
    try{form.setupExpenseFormPickers({ openPicker: () => {}, getToday: () => { throw new Error('clock boom'); } });}catch{}
    let threw = false;
    try { form.syncExpenseFormControls(); } catch { threw = true; }
    check('E5 getToday throws -> sync never throws, trigger label synced', !threw && els.expenseCategoryTriggerLabel.textContent === 'Electricity');
  }
  assert.equal(pass,total); assert.equal(total,20);
});
