// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// bottom-sheet-picker.test.js — Reusable Light Custom Bottom-Sheet Picker
// (2026-12-06). Fixture figures are pattern-fake only (FIELD ALI/BILAL/CHAND
// family, small counts). No parity total is named in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(repo, p), 'utf8');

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

const {
  PICKER_SEARCH_THRESHOLD,
  shouldShowSearch,
  filterPickerOptions,
  pickerRowsHtml,
  PICKER_ROW_CLASSES,
  buildMohallaPickerOptions,
} = await import('../bottom-sheet-picker.js');
const { TRANSLATIONS } = await import('../nav-language.js');

const fakeCustomers = [
  { id: 'c1', name: 'FIELD ALI', mohalla: 'CHARYAA' },
  { id: 'c2', name: 'FIELD BILAL', mohalla: 'CHARYAA' },
  { id: 'c3', name: 'FIELD CHAND', mohalla: 'KISHTI' },
  { id: 'c4', name: 'FIELD DOST', mohalla: 'CHARYAA', archived: true },
  { id: 'c5', name: 'FIELD EHSAN', mohalla: '' },
];

test('picker: the search threshold is 8 (Mohalla 17 shows it, Method 10 shows it)', () => {
  assert.equal(PICKER_SEARCH_THRESHOLD, 8, 'threshold constant');
  const eight = Array.from({ length: 8 }, (_, i) => ({ value: `v${i}`, label: `Option ${i}` }));
  const nine = [...eight, { value: 'v8', label: 'Option 8' }];
  assert.equal(shouldShowSearch(eight), false, '8 options: no search');
  assert.equal(shouldShowSearch(nine), true, '9 options: search shows');
  assert.equal(shouldShowSearch(buildMohallaPickerOptions(fakeCustomers)), true, '17 mohalla options: search shows');
});

test('picker: rows carry the month-row shape (name + count pill + check, aria-current on the active row)', () => {
  const html = pickerRowsHtml([
    { value: 'CHARYAA', label: 'Charyaa', count: 2 },
    { value: 'KISHTII', label: 'Kishtii', count: 0 },
  ], 'CHARYAA');
  assert.ok(html.includes(`class="${PICKER_ROW_CLASSES.row} ${PICKER_ROW_CLASSES.active}"`), 'active row carries the active class');
  assert.ok(html.includes('aria-current="true"'), 'active row is aria-current');
  assert.ok(html.includes('>2<'), 'count pill shows 2');
  assert.ok(html.includes('>0<'), 'a zero count still shows its pill');
  assert.ok(!html.includes('KISHTII" aria-current'), 'the inactive row is not aria-current');
  assert.ok(html.includes('data-bsp-value="KISHTII"'), 'rows carry the value attribute');
  const escaped = pickerRowsHtml([{ value: 'A&B', label: 'A<B', count: 1 }], '');
  assert.ok(escaped.includes('A&amp;B') && escaped.includes('A&lt;B'), 'values and labels are escaped');
});

test('picker: the mohalla list is a left join onto the fixed numbered list (zeros stay, archived and no-mohalla handled)', () => {
  const options = buildMohallaPickerOptions(fakeCustomers);
  assert.equal(options.length, 17, 'All + 16 mohallas');
  const byValue = new Map(options.map((o) => [o.value, o]));
  assert.equal(byValue.get('').count, 4, 'All = every non-archived customer, including one with no mohalla set');
  assert.equal(byValue.get('CHARYAA').count, 2, 'archived customers are excluded');
  assert.equal(byValue.get('KISHTII').count, 1, 'KISHTI folds into KISHTII (canonical fold)');
  assert.equal(byValue.get('CHAMYAAA').count, 0, 'CHAMYAAA stays 0 — it never folds into CHARYAA');
  assert.equal(byValue.get('CHARYAA').label, 'Charyaa', 'labels are Title Case, not ALL CAPS');
  assert.ok(options.every((o) => typeof o.count === 'number'), 'every row carries a count');
});

test('picker: search filters case-insensitively on the label', () => {
  const options = buildMohallaPickerOptions(fakeCustomers);
  assert.deepEqual(filterPickerOptions(options, 'kis').map((o) => o.value), ['KISHTII'], "'kis' matches only Kishtii");
  assert.deepEqual(filterPickerOptions(options, 'KIS').map((o) => o.value), ['KISHTII'], 'match is case-insensitive');
  assert.equal(filterPickerOptions(options, '').length, 17, 'empty query returns every option');
  assert.equal(filterPickerOptions(options, 'zzz').length, 0, 'no match returns no rows');
});

test('picker: the one new i18n key exists in both languages', () => {
  assert.equal(TRANSLATIONS.en.picker_select_mohalla, 'Select Mohalla', 'EN value');
  assert.equal(TRANSLATIONS.ur.picker_select_mohalla, 'محلہ منتخب کریں', 'UR value');
});

test('picker: the 34px close defeater is button:not([hidden]).bsp-close-btn — never a class-only defeater', () => {
  const styles = read('styles.css');
  assert.match(styles, /button:not\(\[hidden\]\)\.bsp-close-btn \{[^}]*min-height: 34px !important;/s, 'the (0,2,1) defeater is present');
  assert.ok(!/^\.bsp-close-btn \{[^}]*min-height/m.test(styles), 'no class-only defeater: the probe measured 34w×44h without the button:not([hidden]) scope');
  assert.match(styles, /\.bsp-close-btn \{[^}]*width: 34px;[^}]*height: 34px;/s, 'close is 34×34');
  assert.match(styles, /\.bsp-close-btn \{[^}]*background: var\(--color-slate-100\);[^}]*color: var\(--color-slate-700\);/s, 'close is soft slate (tokens, not new hex)');
});

test('picker: the sheet shares the month sheet geometry (18px radius, 70dvh, 0.2s slide-up, 13px/16px rows)', () => {
  const styles = read('styles.css');
  assert.match(styles, /#bottomSheetPicker \{[^}]*border-radius: var\(--radius-lg\) var\(--radius-lg\) 0 0;[^}]*max-height: 70dvh;[^}]*transition: transform 0\.2s ease;/s, 'sheet geometry matches the month sheet');
  assert.match(styles, /#bottomSheetPicker::backdrop \{[^}]*backdrop-filter: blur\(4px\);/s, 'backdrop blurs like the month sheet');
  assert.match(styles, /\.bsp-row \{[^}]*padding: 13px var\(--space-4\);/s, 'rows are 13px/16px like the month rows');
  assert.match(styles, /\.bsp-row--active \{[^}]*background: var\(--qc-mint-bg\);[^}]*color: var\(--qc-mint-strong-text\);/s, 'active row is the month-sheet mint');
  assert.match(styles, /\.bsp-search-wrap \{[^}]*position: sticky;[^}]*top: 50px;/s, 'the search row sticks below the header (34px close row + 16px header margin), never over it');
});

test('picker: the sheet is a manual popover (top layer above an open dialog) with a 34px ✕ close', () => {
  const index = read('index.html');
  assert.ok(index.includes('<aside id="bottomSheetPicker"'), 'the generic sheet exists');
  assert.ok(index.includes('popover="manual"'), 'manual popover — the top layer above the FCS dialog');
  assert.ok(index.includes('id="bottomSheetPickerClose" class="bsp-close-btn"'), 'the close button is the new class only');
  assert.ok(index.includes('id="bottomSheetPickerSearchWrap"'), 'the search row exists');
  assert.ok(index.includes('id="bottomSheetPickerList"'), 'the list exists');
  const pickerSrc = read('bottom-sheet-picker.js');
  assert.ok(pickerSrc.includes('showPopover'), 'the sheet opens with showPopover');
  assert.ok(pickerSrc.includes("event.key !== 'Escape'"), 'Escape is handled by the picker');
});

test('picker: the FCS trigger replaces the visible select while the hidden select stays the value store', () => {
  const index = read('index.html');
  assert.ok(index.includes('id="fastCustomerSearchMohallaSelect"'), 'the select stays in the DOM (plan353 pin)');
  assert.ok(index.includes('style="display:none;"'), 'the select is hidden');
  assert.ok(index.includes('id="fastCustomerSearchMohallaTrigger"'), 'the trigger button exists');
  assert.ok(index.includes('aria-controls="bottomSheetPicker"'), 'the trigger points at the picker');
  const fcs = read('nav-customer-search.js');
  assert.ok(fcs.includes('openBottomSheetPicker({'), 'the trigger opens the picker');
  assert.ok(fcs.includes('buildMohallaPickerOptions('), 'the trigger builds the mohalla options');
  assert.ok(fcs.includes("mohallaSelect.dispatchEvent(new Event('change'))"), 'the picker writes through the hidden select');
  assert.ok(fcs.includes('syncMohallaTriggerLabel()'), 'the trigger label syncs from the select');
});

test('picker: the month sheet is re-pointed at the shared primitives, not a second system', () => {
  const app = read('app.js');
  assert.ok(app.includes('pickerRowsHtml('), 'month rows come from the shared row builder');
  assert.ok(app.includes('openSheetElements({ sheet, backdrop'), 'month open uses the shared primitive');
  assert.ok(app.includes('closeSheetElements({ sheet, backdrop })'), 'month close uses the shared primitive');
});

test('picker: the slide-up class lands synchronously after a forced reflow, never via requestAnimationFrame', () => {
  const pickerSrc = read('bottom-sheet-picker.js');
  assert.ok(pickerSrc.includes('void sheet.offsetHeight;'), 'a forced reflow commits the closed state before .is-open lands');
  assert.ok(pickerSrc.includes("sheet.classList.add('is-open')"), 'the class is added synchronously in openSheetElements');
  assert.ok(!pickerSrc.includes('requestAnimationFrame(() =>'), 'no rAF callback gates the slide-up: on a loaded device a frame can be delayed for seconds and the sheet would sit off-screen with it');
});

test('picker: a tap outside the sheet closes it via a document capture click (the popover backdrop is not reliably on top inside a dialog)', () => {
  const pickerSrc = read('bottom-sheet-picker.js');
  assert.ok(pickerSrc.includes("document.addEventListener('click'"), 'a document-level click listener catches taps the sheet never sees');
  assert.ok(pickerSrc.includes('els.sheet.contains(event.target)'), 'taps inside the sheet are left alone');
  assert.ok(pickerSrc.includes('event.target === els.sheet'), 'the sheet-level backdrop handler stays as the first dismissal path');
});

test('picker: the sheet moves INSIDE the invoking dialog for the pick — a modal dialog makes a popover sibling inert and untappable', () => {
  const pickerSrc = read('bottom-sheet-picker.js');
  // Probe 2026-12-10 (real Chrome 158, 360px): with the sheet a sibling of
  // the open FCS dialog, rows hit-test as the dialog and a real tap closes
  // the picker without selecting; moved inside the dialog, the same tap
  // selects. A descendant of a modal dialog is not inert.
  assert.ok(pickerSrc.includes("trigger?.closest?.('dialog[open]')"), 'the host dialog is the one containing the focused trigger');
  assert.ok(pickerSrc.includes('host.appendChild(els.sheet)'), 'the sheet is reparented into the host dialog on open');
  assert.ok(pickerSrc.includes('reparentPickerSheetForDialog()'), 'the reparent runs on open, before showPopover');
  assert.ok(pickerSrc.includes('restorePickerSheetHome()'), 'the sheet moves back home on close');
  assert.ok(pickerSrc.includes('pickerHome = { parent: els.sheet.parentNode, next: els.sheet.nextSibling }'), 'home is the sheet’s index.html place');
  assert.ok(pickerSrc.includes('host.contains(els.sheet)'), 'no move when the sheet is already inside the host dialog');
});

test('picker: Escape is handled in the capture phase — the sheet lives inside the dialog while open, so a bubble handler would run after the dialog’s focus trap', () => {
  const pickerSrc = read('bottom-sheet-picker.js');
  assert.ok(pickerSrc.includes("document.addEventListener('keydown'"), 'the picker handles Escape on document');
  assert.ok(/document\.addEventListener\('keydown', \(event\) => \{[\s\S]*?closeBottomSheetPicker\(\);\s*\}, true\)/s.test(pickerSrc), 'the Escape handler is capture-phase: it intercepts before the dialog’s trapModalFocus onEscape closes the dialog');
});
