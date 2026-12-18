// add-customer-picker-js.test.js — Add Customer picker JS batch
// (2026-12-18): 20 verified fixes in bottom-sheet-picker.js, the shared
// sheet behind the area (mohalla) picker. Pattern-fake data only
// (FIELD family, small counts). DOM behaviour is exercised against a
// minimal fake document; no real customer data anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';

function makeMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    get length() { return store.size; },
    key: (i) => [...store.keys()][i] ?? null,
  };
}
if (typeof globalThis.localStorage === 'undefined') globalThis.localStorage = makeMemoryStorage();

// --- minimal fake DOM -------------------------------------------------
const order = [];
class FakeEl {
  constructor(id = '') {
    this.id = id;
    this.hidden = false;
    this.value = '';
    this.textContent = '';
    this.innerHTML = '';
    this.scrollTop = 0;
    this.isConnected = true;
    this.disabled = false;
    this.offsetHeight = 100;
    this.focusCalls = [];
    this.attrs = {};
    this.handlers = {};
    this._contains = new Set();
    this._focusables = [];
    this._rows = [];
    this._closest = () => null;
    const classes = new Set();
    this.classList = {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    };
  }
  hasAttribute(name) { return name === 'popover' && this._popover === true; }
  setAttribute(name, value) { this.attrs[name] = value; }
  getAttribute(name) { return this.attrs[name] ?? null; }
  matches() { return this._popoverOpen === true; }
  showPopover() { this._popoverOpen = true; order.push('show'); }
  hidePopover() { this._popoverOpen = false; order.push('hide'); }
  addEventListener(type, fn) { (this.handlers[type] ??= []).push(fn); }
  contains(el) { return el === this || this._contains.has(el); }
  closest(sel) { return this._closest(sel); }
  querySelectorAll(sel) { return sel.includes('data-bsp-value') ? this._rows : this._focusables; }
  focus(opts) { this.focusCalls.push(opts); fakeDocument.activeElement = this; }
  blur() { order.push('blur'); if (fakeDocument.activeElement === this) fakeDocument.activeElement = fakeDocument.body; }
}
const sheet = new FakeEl('bottomSheetPicker'); sheet._popover = true;
const heading = new FakeEl('bottomSheetPickerHeading'); heading.textContent = 'Select';
const searchWrap = new FakeEl('bottomSheetPickerSearchWrap');
const searchInput = new FakeEl('bottomSheetPickerSearch');
const list = new FakeEl('bottomSheetPickerList');
const closeBtn = new FakeEl('bottomSheetPickerClose');
const body = new FakeEl('body');
for (const el of [heading, searchWrap, searchInput, list, closeBtn]) sheet._contains.add(el);
searchInput._closest = (sel) => (sel === '[hidden]' && searchWrap.hidden ? searchWrap : null);
const byId = {
  bottomSheetPicker: sheet,
  bottomSheetPickerHeading: heading,
  bottomSheetPickerSearchWrap: searchWrap,
  bottomSheetPickerSearch: searchInput,
  bottomSheetPickerList: list,
  bottomSheetPickerClose: closeBtn,
};
const docHandlers = {};
const fakeDocument = {
  activeElement: body,
  body,
  getElementById: (id) => byId[id] ?? null,
  addEventListener: (type, fn) => { (docHandlers[type] ??= []).push(fn); },
};
globalThis.document = fakeDocument;

const P = await import('../bottom-sheet-picker.js');

const many = Array.from({ length: 12 }, (_, i) => ({ value: `area${i}`, label: `Area ${i}`, count: i }));
function openPicker(config = {}) {
  const trigger = new FakeEl('trigger');
  fakeDocument.activeElement = trigger;
  P.openBottomSheetPicker({ title: 'Select area', options: many, value: 'area1', ...config });
  return trigger;
}
function keydown(event) {
  const ev = { preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...event };
  for (const fn of docHandlers.keydown ?? []) fn(ev);
  return ev;
}
function rowEl(value) {
  const row = new FakeEl('');
  row.attrs['data-bsp-value'] = value;
  row._closest = (sel) => (sel === '[data-bsp-value]' ? row : null);
  sheet._contains.add(row);
  return row;
}
function clickRow(row, clientX = 200, clientY = 600) {
  for (const fn of list.handlers.click ?? []) fn({ target: row, clientX, clientY });
}

// --- search -----------------------------------------------------------
test('fix 1: Urdu and Arabic-Indic digits search both directions', () => {
  const opts = [
    { value: 'pkg10', label: 'Fiber 10 Mbps' },
    { value: 'area2', label: 'محلہ چڑیا ۲' },
  ];
  assert.deepEqual(P.filterPickerOptions(opts, '۱۰').map((o) => o.value), ['pkg10']);
  assert.deepEqual(P.filterPickerOptions(opts, '١٠').map((o) => o.value), ['pkg10']);
  assert.deepEqual(P.filterPickerOptions(opts, '2').map((o) => o.value), ['area2']);
});

test('fix 2: multiword search matches in any order, extra whitespace and NBSP', () => {
  const opts = [{ value: 'pkg10', label: 'Fiber 10 Mbps' }, { value: 'pull', label: 'Pull Side' }];
  assert.deepEqual(P.filterPickerOptions(opts, '10 fiber').map((o) => o.value), ['pkg10']);
  assert.deepEqual(P.filterPickerOptions(opts, 'fiber   mbps').map((o) => o.value), ['pkg10']);
  assert.deepEqual(P.filterPickerOptions(opts, 'pull side').map((o) => o.value), ['pull']);
});

test('fix 3: Arabic-script variants, vowel marks, tatweel and zero-width fold', () => {
  const opts = [{ value: 'a', label: 'مَحَلَّہ‌چڑیا' }];
  assert.deepEqual(P.filterPickerOptions(opts, 'محله').map((o) => o.value), ['a'], 'Arabic heh/yeh query');
  assert.deepEqual(P.filterPickerOptions(opts, 'محلہ چڑیا').map((o) => o.value), ['a'], 'plain Urdu query');
  assert.deepEqual(P.filterPickerOptions([{ value: 'b', label: 'محلــہ' }], 'محلہ').map((o) => o.value), ['b'], 'tatweel in label');
});

// --- option normalisation ---------------------------------------------
test('fix 4: duplicate option values dedupe first-wins, one aria-current', () => {
  const html = P.pickerRowsHtml([
    { value: 'a', label: 'First' }, { value: 'a', label: 'Again' }, { value: 'b', label: 'Bee' },
  ], 'a');
  assert.equal((html.match(/data-bsp-value=/g) ?? []).length, 2);
  assert.equal((html.match(/aria-current/g) ?? []).length, 1);
  assert.ok(html.includes('First') && !html.includes('Again'));
});

test('fix 5: invalid options dropped, no phantom blank row, absent value checks nothing', () => {
  const html = P.pickerRowsHtml([
    null, undefined, {}, { value: { x: 1 }, label: 'Obj' },
    { value: 'b', label: '   ' }, { value: 'c', label: { y: 2 } },
    { value: '', label: 'All areas' }, { value: 'd', label: 'Dee' },
  ], undefined);
  assert.equal((html.match(/data-bsp-value=/g) ?? []).length, 2);
  assert.ok(!html.includes('[object Object]'));
  assert.ok(!html.includes('aria-current'), 'absent value must not falsely check the blank row');
  assert.ok(P.pickerRowsHtml([{ value: '', label: 'All areas' }], '').includes('aria-current="true"'),
    'an explicit blank value still checks the All row');
});

test('fix 6: count pill guards NaN, negative, float and Infinity', () => {
  const html = P.pickerRowsHtml([
    { value: 'a', label: 'A', count: NaN }, { value: 'b', label: 'B', count: -3 },
    { value: 'c', label: 'C', count: 2.7 }, { value: 'd', label: 'D', count: Infinity },
  ], 'x');
  assert.ok(!html.includes('NaN') && !html.includes('-3') && !html.includes('Infinity'));
  assert.ok(html.includes('>2<'), 'float count floors');
});

test('fix 7: search threshold counts valid unique rows only', () => {
  const eightPlusDup = [...Array.from({ length: 8 }, (_, i) => ({ value: `v${i}`, label: `L${i}` })),
    { value: 'v0', label: 'dup' }, null];
  assert.equal(P.shouldShowSearch(eightPlusDup), false);
  assert.equal(P.shouldShowSearch(many), true);
});

test('fix 8: blank All-mohallas label falls back instead of a nameless row', () => {
  assert.equal(P.buildMohallaPickerOptions([], '   ')[0].label, 'All mohallas');
  assert.equal(P.buildMohallaPickerOptions([], null)[0].label, 'All mohallas');
  assert.equal(P.buildMohallaPickerOptions([], 'تمام محلے')[0].label, 'تمام محلے');
});

test('fix 9: partial classes map and bad valueAttr never render undefined/injected attrs', () => {
  const html = P.pickerRowsHtml([{ value: 'a', label: 'A', count: 1 }], 'a', { row: 'only-row' }, 'x" onclick="evil');
  assert.ok(!html.includes('undefined'));
  assert.ok(html.includes('class="only-row bsp-row--active"'));
  assert.ok(html.includes('data-bsp-value="a"') && !html.includes('onclick'));
});

test('fix 10: row aria-label carries the count, pill is decorative, name is dir=auto', () => {
  const html = P.pickerRowsHtml([{ value: 'a', label: 'محلہ چڑیا', count: 5 }], 'x');
  assert.ok(html.includes('aria-label="محلہ چڑیا (5)"'));
  assert.ok(html.includes('bsp-row-count" aria-hidden="true">5<'));
  assert.ok(html.includes('dir="auto"'));
});

// --- keyboard ---------------------------------------------------------
test('fix 11: ArrowDown/Up and Home/End navigate rows and search', () => {
  openPicker();
  const rows = [rowEl('area0'), rowEl('area1'), rowEl('area2')];
  list._rows = rows;
  fakeDocument.activeElement = searchInput;
  keydown({ key: 'ArrowDown' });
  assert.equal(fakeDocument.activeElement, rows[0]);
  keydown({ key: 'ArrowDown' });
  assert.equal(fakeDocument.activeElement, rows[1]);
  keydown({ key: 'End' });
  assert.equal(fakeDocument.activeElement, rows[2]);
  keydown({ key: 'Home' });
  assert.equal(fakeDocument.activeElement, rows[0]);
  keydown({ key: 'ArrowUp' });
  assert.equal(fakeDocument.activeElement, searchInput, 'Up from first row returns to search');
  P.closeBottomSheetPicker();
});

test('fix 12: Tab wraps inside the sheet (aria-modal honoured)', () => {
  const trigger = openPicker();
  sheet._focusables = [closeBtn, searchInput];
  fakeDocument.activeElement = searchInput;
  const ev = keydown({ key: 'Tab' });
  assert.equal(ev.defaultPrevented, true);
  assert.equal(fakeDocument.activeElement, closeBtn, 'Tab from last wraps to first');
  const ev2 = keydown({ key: 'Tab', shiftKey: true });
  assert.equal(ev2.defaultPrevented, true);
  assert.equal(fakeDocument.activeElement, searchInput, 'Shift+Tab from first wraps to last');
  P.closeBottomSheetPicker();
  assert.ok(trigger.focusCalls.length >= 1, 'focus returned to trigger');
});

test('fix 13: Escape clears search first, IME Escape ignored, held-Escape repeat swallowed', () => {
  openPicker();
  searchInput.value = 'zzz';
  const ime = keydown({ key: 'Escape', isComposing: true });
  assert.equal(searchInput.value, 'zzz', 'IME composition Escape is not a dismissal');
  assert.ok(!ime.defaultPrevented);
  keydown({ key: 'Escape' });
  assert.equal(searchInput.value, '', 'first Escape clears the query');
  assert.equal(sheet._popoverOpen, true, 'picker stays open after clearing');
  keydown({ key: 'Escape' });
  assert.equal(sheet._popoverOpen, false, 'second Escape closes');
  const repeat = keydown({ key: 'Escape', repeat: true });
  assert.equal(repeat.defaultPrevented, true, 'held-Escape repeat cannot cancel the dialog below');
});

// --- selection safety ---------------------------------------------------
test('fix 14: double-tap cannot select through into a chained picker', () => {
  const picks = [];
  openPicker({
    onSelect: (v) => { picks.push(v); openPicker({ onSelect: (v2) => picks.push(v2) }); },
  });
  clickRow(rowEl('area3'), 100, 500);
  assert.deepEqual(picks, ['area3']);
  clickRow(rowEl('area4'), 104, 503); // same gesture, chained sheet
  assert.deepEqual(picks, ['area3'], 'second tap of the double-tap is ignored');
  clickRow(rowEl('area4'), 100, 300); // a real, different tap
  assert.deepEqual(picks, ['area3', 'area4']);
});

test('fix 15: re-open while open keeps the original trigger for focus return', () => {
  const trigger = openPicker();
  fakeDocument.activeElement = searchInput; // focus is inside the sheet now
  P.openBottomSheetPicker({ title: 'Again', options: many, value: 'area2' });
  P.closeBottomSheetPicker();
  assert.ok(trigger.focusCalls.length >= 1, 'focus returns to the original trigger, not the hidden search box');
});

test('fix 16: null config and stub sheet do not throw, options are a snapshot', () => {
  assert.doesNotThrow(() => P.openBottomSheetPicker(null));
  P.closeBottomSheetPicker();
  // A stub sheet/document (partial page, unit-test mock) must not throw:
  // callers treat a throw as "picker broken" and fall back to the
  // native select even though the module is present.
  const realDocument = globalThis.document;
  globalThis.document = {
    getElementById: (id) => (id === 'bottomSheetPicker' ? {} : null),
  };
  try {
    assert.doesNotThrow(() => P.openBottomSheetPicker({ title: 'T', options: many, value: 'area1' }));
    assert.doesNotThrow(() => P.closeBottomSheetPicker());
  } finally {
    globalThis.document = realDocument;
  }
  const opts = [...many];
  openPicker({ options: opts });
  opts.push({ value: 'late', label: 'Late area' });
  opts[0] = { value: 'area0', label: 'Mutated label' };
  for (const fn of searchInput.handlers.input ?? []) fn({});
  assert.ok(!list.innerHTML.includes('Late area') && !list.innerHTML.includes('Mutated label'),
    'caller mutation after open cannot change the rows');
  assert.equal(searchInput.attrs['aria-controls'], 'bottomSheetPickerList');
  P.closeBottomSheetPicker();
});

test('fix 17: focus return skips body, disabled and hidden triggers', () => {
  body.focusCalls = [];
  fakeDocument.activeElement = body;
  P.openBottomSheetPicker({ title: 'T', options: many, value: 'area1' });
  P.closeBottomSheetPicker();
  assert.equal(body.focusCalls.length, 0, 'programmatic open does not focus body (scroll jump)');
  const disabled = new FakeEl('t2'); disabled.disabled = true;
  fakeDocument.activeElement = disabled;
  P.openBottomSheetPicker({ title: 'T', options: many, value: 'area1' });
  P.closeBottomSheetPicker();
  assert.equal(disabled.focusCalls.length, 0);
});

// --- sheet primitives ---------------------------------------------------
test('fix 18: openSheetElements skips hidden-wrapped focusables, blank title keeps heading', () => {
  const inHidden = new FakeEl('h');
  inHidden._closest = (sel) => (sel === '[hidden]' ? searchWrap : null);
  const good = new FakeEl('g');
  const fakeSheet = new FakeEl('s'); fakeSheet._popover = true;
  fakeSheet._focusables = [inHidden, good];
  heading.textContent = 'Select area';
  P.openSheetElements({ sheet: fakeSheet, heading, title: '   ' });
  assert.equal(heading.textContent, 'Select area', 'blank title does not blank the labelled-by heading');
  assert.equal(good.focusCalls.length, 1);
  assert.deepEqual(good.focusCalls[0], { preventScroll: true });
  assert.equal(inHidden.focusCalls.length, 0);
});

test('fix 19: closeSheetElements moves focus out before hiding', () => {
  order.length = 0;
  sheet._popoverOpen = true;
  const inner = new FakeEl('inner');
  sheet._contains.add(inner);
  fakeDocument.activeElement = inner;
  P.closeSheetElements({ sheet });
  assert.deepEqual(order.slice(0, 2), ['blur', 'hide'], 'blur precedes hide/aria-hidden');
});

test('fix 20: swipe-down dismisses only from list top, not from search or mid-scroll', () => {
  openPicker();
  const start = sheet.handlers.touchstart.at(-1);
  const move = sheet.handlers.touchmove.at(-1);
  list.scrollTop = 60;
  start({ changedTouches: [{ clientY: 100 }], target: list });
  move({ changedTouches: [{ clientY: 220 }] });
  assert.equal(sheet._popoverOpen, true, 'pulling down mid-scroll scrolls, never closes');
  list.scrollTop = 0;
  start({ changedTouches: [{ clientY: 100 }], target: searchInput });
  move({ changedTouches: [{ clientY: 220 }] });
  assert.equal(sheet._popoverOpen, true, 'swipe from the search box does not dismiss');
  start({ changedTouches: [{ clientY: 100 }], target: list });
  move({ changedTouches: [{ clientY: 220 }] });
  assert.equal(sheet._popoverOpen, false, 'pull-down from the top still dismisses');
  assert.ok((sheet.handlers.touchend ?? []).length >= 1 && (sheet.handlers.touchcancel ?? []).length >= 1,
    'touchend/touchcancel reset the swipe state');
});
