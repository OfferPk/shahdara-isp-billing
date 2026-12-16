// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// Field Mode 6 fixes (user decision 2026-12-06): the 17 wrapped area
// pills filled 100% of the screen and hid every customer. Pure-function
// + structural tests on synthetic data only (pattern-fake customers).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getPendingCollectionCustomers } from '../nav-quick-collect.js';
import {
  fieldModeZoneOf,
  groupFieldModeZones
} from '../field-mode.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const html = read('index.html');
const comp = read('components.css');
const fmSrc = read('field-mode.js');

// Fixed "today": 2026-10-28 PKT (same as tests/field-mode.test.js).
const REF_DATE = new Date('2026-10-28T05:00:00.000Z');

const bill = (month, overrides) => ({
  id: `bill-${month}`, month, dueAmount: 3000, dueDate: `${month}-05`,
  status: 'pending', payments: [], ...overrides
});
const customer = (id, number, name, overrides) => ({
  id, customerNumber: number, name, archived: false, bills: [], ...overrides
});

function stateWith(customers) {
  return { customers };
}

function pendingFor(state) {
  return getPendingCollectionCustomers(state, '', 'all-dues', REF_DATE);
}

// The CSS rule block starting at `selector` (up to its closing brace).
function ruleBlock(src, selector) {
  const i = src.indexOf(selector);
  assert.ok(i >= 0, `${selector} rule exists`);
  return src.slice(i, src.indexOf('}', i) + 1);
}

test('field-mode 6 fixes (fix 6): duplicate area spellings fold to one zone chip', () => {
  const state = stateWith([
    customer('k1', 21, 'FIELD KISHTI', { mohalla: 'Kishti', bills: [bill('2026-10')] }),
    customer('k2', 22, 'FIELD KISHTII', { mohalla: 'Kishtii', bills: [bill('2026-10')] }),
    customer('c1', 23, 'FIELD CHAMYAA', { mohalla: 'Chamyaa', bills: [bill('2026-10')] }),
    customer('c2', 24, 'FIELD CHAMYAAA', { mohalla: 'Chamyaaa', bills: [bill('2026-10')] }),
    customer('s1', 25, 'FIELD SODAA', { mohalla: 'Sodaa', bills: [bill('2026-10')] }),
    customer('s2', 26, 'FIELD SODAA MOHALLA', { mohalla: 'Sodaa Mohalla', bills: [bill('2026-10')] }),
    customer('e1', 27, 'FIELD END POINT', { mohalla: 'END Point', bills: [bill('2026-10')] }),
    customer('e2', 28, 'FIELD DC HOUSE', { mohalla: 'Dc House End Point', bills: [bill('2026-10')] })
  ]);
  const pending = pendingFor(state);
  assert.equal(pending.length, 8);
  const groups = groupFieldModeZones(state, pending);
  // Kishti + Kishtii fold to ONE 'Kishtii' chip (count 2); same for Chamyaa.
  const kishtii = groups.find((g) => g.label === 'Kishtii');
  assert.ok(kishtii, 'Kishtii group exists');
  assert.equal(kishtii.count, 2);
  const chamyaaa = groups.find((g) => g.label === 'Chamyaaa');
  assert.ok(chamyaaa, 'Chamyaaa group exists');
  assert.equal(chamyaaa.count, 2);
  // Sodaa / Sodaa Mohalla and END Point / Dc House End Point are
  // verified non-duplicates: they stay TWO groups each.
  assert.equal(groups.filter((g) => g.label === 'Sodaa' || g.label === 'Sodaa Mohalla').length, 2, 'Sodaa stays two groups');
  assert.equal(groups.filter((g) => g.label === 'END Point' || g.label === 'Dc House End Point').length, 2, 'END Point stays two groups');
  assert.equal(groups.length, 6, '6 groups: Kishtii, Chamyaaa, Sodaa, Sodaa Mohalla, END Point, Dc House End Point');
});

test('field-mode 6 fixes (fix 6): zone labels fold to the owner standard spelling', () => {
  assert.equal(fieldModeZoneOf({ area: 'Kishti' }).label, 'Kishtii');
  assert.equal(fieldModeZoneOf({ mohalla: 'Chamyaa' }).label, 'Chamyaaa');
  // 'Palaliya' folds to 'Palaliyaa' (the alias) — the prep's "unchanged"
  // pin was wrong; the existing SISP-5 zones test is updated the same way.
  assert.equal(fieldModeZoneOf({ area: 'Palaliya', mohalla: 'Barrian' }).label, 'Palaliyaa');
  // Charyaa and Chamyaa never fold into each other.
  assert.equal(fieldModeZoneOf({ mohalla: 'Charyaa' }).label, 'Charyaa');
  assert.equal(fieldModeZoneOf({ mohalla: 'Chamyaa' }).label, 'Chamyaaa');
  assert.equal(fieldModeZoneOf({}).label, 'Unassigned');
});

test('field-mode 6 fixes (fix 1): area pills are one horizontal scroll strip', () => {
  const strip = ruleBlock(comp, '#fieldModeZoneFilters {');
  assert.match(strip, /flex-wrap: nowrap;/, 'pills do not wrap');
  assert.match(strip, /overflow-x: auto;/, 'pills scroll horizontally');
  assert.match(strip, /mask-image: linear-gradient\(to right, black 96%, transparent\);/, 'right-edge fade at 96% (not the prompt 92%)');
  assert.match(strip, /-webkit-mask-image: linear-gradient\(to right, black 96%, transparent\);/, 'webkit mask matches');
  assert.ok(comp.includes('#fieldModeZoneFilters::-webkit-scrollbar'), 'scrollbar hidden on webkit');
  const chip = ruleBlock(comp, '#fieldModeZoneFilters .field-mode-zone-chip {');
  assert.match(chip, /flex-shrink: 0;/, 'pills never shrink');
  // The shift row was deferred to the lower-half-7 item (item 13): it now
  // carries its own #fieldModeShiftFilters rule — one horizontal scroll
  // strip with the same 96% mask as the area row (pinned in detail by
  // field-mode-lower-half-7-fixes.test.js).
  const shift = ruleBlock(comp, '#fieldModeShiftFilters {');
  assert.match(shift, /flex-wrap: nowrap;/, 'shift row does not wrap');
  assert.match(shift, /overflow-x: auto;/, 'shift row scrolls horizontally');
  assert.match(shift, /mask-image: linear-gradient\(to right, black 96%, transparent\);/, 'shift row 96% mask matches the area row');
});

test('field-mode 6 fixes (fixes 2+3): header is one 34px row with three uniform buttons', () => {
  // Markup: one head row, title + actions; subtitle below it.
  assert.ok(html.includes('<div class="field-mode-head-row">'), 'head row exists');
  assert.ok(html.includes('<div class="field-mode-head-actions">'), 'button group exists');
  assert.ok(html.includes('<h2>🏍️ Field Mode</h2>'), 'title keeps the bike emoji');
  assert.ok(html.includes('<span data-ds-icon="Info"'), 'info is an SVG, not the blue emoji');
  assert.ok(html.includes('<span data-ds-icon="Sun"'), 'big view carries a sun SVG');
  assert.ok(html.includes('<span data-ds-icon="X"'), 'close is an SVG X, not a text glyph');
  const closeBtn = html.match(/<button id="fieldModeCloseBtn"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(closeBtn, 'field mode close exists');
  assert.ok(closeBtn[1].includes('data-ds-icon="X"'), 'close carries the X icon');
  assert.ok(!closeBtn[1].includes('↩'), 'close carries no back-arrow glyph');
  const bigBtn = html.match(/<button id="fieldModeBigViewToggleBtn"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(bigBtn, 'big view button exists');
  assert.ok(bigBtn[1].includes('data-ds-icon="Sun"'), 'big view carries the sun icon');
  assert.ok(bigBtn[1].includes('>Big view</span>'), 'big view label is "Big view"');
  assert.ok(!bigBtn[1].includes('🔆'), 'no sun emoji on the big view button');
  // CSS: 34px everywhere, tokens only.
  const defeater = ruleBlock(comp, 'button:not([hidden])#fieldModeCloseBtn,');
  assert.match(defeater, /min-height: 34px !important;/, 'shared 34px defeater lifts the 44px floor');
  const close = ruleBlock(comp, '#fieldModeCloseBtn {');
  assert.match(close, /width: 34px;/, 'close is 34px wide (G44b: id selector wins, flag dropped)');
  assert.match(close, /height: 34px;/, 'close is 34px tall (G44b)');
  // Global close-button sweep (2026-12-06, parent decision D1): the Field
  // Mode close is the standard 34px soft-slate circle like every other
  // close — the user-specified soft-red (Field Mode 6 fixes) is
  // deliberately unified with the rest of the sweep, not kept as an
  // exception. Size + 16px SVG X are unchanged.
  assert.match(close, /background: var\(--color-slate-100\);/, 'close is soft-slate (D1 unification, G44b flag-free)');
  assert.match(close, /color: var\(--color-slate-700\);/, 'close glyph is slate-700 (D1 unification, G44b)');
  // G13x3: the 1px width rides var(--border-width) (exactly
  // 1px); the slate-line colour token is unchanged.
  assert.match(close, /border: var\(--border-width\) solid var\(--ds-line\);/, 'close border is the slate-line token (D1 unification, G44b)');
  const big = ruleBlock(comp, '#fieldModeBigViewToggleBtn {');
  assert.match(big, /height: 34px;/, 'big view pill is 34px tall');
  assert.match(big, /padding: 0 var\(--space-2-5\);/, 'big view pill padding');
  assert.match(big, /font-size: 12px;/, 'big view pill font');
  assert.match(big, /font-weight: 600;/, 'big view pill weight');
  assert.match(big, /border-radius: var\(--radius-pill\);/, 'big view pill is a pill');
  // The (i) rule targets [data-help="field_mode"], NOT .help-info-btn:
  // a class selector here would precede the base 40px help-info rule
  // in components.css and shadow it for the first-occurrence pins in
  // home-dashboard.test.js + polish26 (both pin the base 40px rule).
  // The attribute is unique to this button (index.html:210).
  const info = ruleBlock(comp, '.field-mode-head button:not([hidden])[data-help="field_mode"] {');
  assert.match(info, /width: 34px;/, 'info is 34px wide');
  assert.match(info, /height: 34px;/, 'info is 34px tall');
  assert.match(info, /background: var\(--color-slate-100\);/, 'info is soft slate');
  const title = ruleBlock(comp, '.field-mode-head-row h2 {');
  assert.match(title, /font-size: 1.05rem;/, 'title is 1.05rem');
  assert.match(title, /font-weight: 800;/, 'title is 800');
  assert.match(title, /white-space: nowrap;/, 'title is one line');
  const actions = ruleBlock(comp, '.field-mode-head-actions {');
  assert.match(actions, /gap: 6px;/, 'button group gap is 6px');
  assert.match(actions, /flex-shrink: 0;/, 'button group never shrinks');
  const sub = ruleBlock(comp, '.field-mode-sub {');
  assert.match(sub, /color: var\(--color-slate-500\);/, 'subtitle is slate 500');
  assert.match(sub, /margin: var\(--space-1\) 0 0;/, 'subtitle sits 4px below the row');
});

test('field-mode 6 fixes (fix 4): clear lives inside the input; scan + nearest share one row', () => {
  // Markup: input wrapped, clear inside it, scan + nearest in the action row.
  assert.ok(html.includes('<div class="field-mode-search-wrap">'), 'search wrap exists');
  const wrap = html.match(/<div class="field-mode-search-wrap">([\s\S]*?)<\/div>/);
  assert.ok(wrap, 'search wrap block found');
  assert.ok(wrap[1].includes('id="fieldModeSearchInput"'), 'input is inside the wrap');
  assert.ok(wrap[1].includes('id="fieldModeSearchClearBtn"'), 'clear is inside the wrap');
  assert.ok(wrap[1].includes('aria-label="Clear search"'), 'clear has a clear label');
  assert.ok(wrap[1].includes('hidden>×</button>'), 'clear starts hidden and shows a cross glyph');
  const action = html.match(/<div class="field-mode-action-row">([\s\S]*?)<\/div>/);
  assert.ok(action, 'action row exists');
  assert.ok(action[1].includes('id="fieldModeScanQrBtn"'), 'scan QR is in the action row');
  assert.ok(action[1].includes('id="fieldModeNearestBtn"'), 'nearest is in the action row');
  // Scan QR: QrCode SVG + a nested data-i18n label span (the i18n walk
  // sets textContent on the span, so the icon span beside it survives).
  const scan = html.match(/<button id="fieldModeScanQrBtn"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(scan, 'scan QR button exists');
  assert.ok(scan[1].includes('data-ds-icon="QrCode"'), 'scan QR carries a QR SVG');
  assert.ok(scan[1].includes('<span data-i18n="qrscan_button">'), 'scan QR label is a nested i18n span');
  assert.ok(!/<button id="fieldModeScanQrBtn"[^>]*data-i18n=/.test(html), 'data-i18n is on the label span, not the button');
  // Nearest: MapPin SVG + a label span the JS sync targets.
  const near = html.match(/<button id="fieldModeNearestBtn"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(near, 'nearest button exists');
  assert.ok(near[1].includes('data-ds-icon="MapPin"'), 'nearest carries a pin SVG');
  assert.ok(near[1].includes('class="field-mode-nearest-label"'), 'nearest label is a span');
  // The GPS status span stays in the sort row.
  const sort = html.match(/<div class="field-mode-sort-row">([\s\S]*?)<\/div>/);
  assert.ok(sort, 'sort row exists');
  assert.ok(sort[1].includes('id="fieldModeNearestStatus"'), 'nearest status stays in the sort row');
  assert.ok(!sort[1].includes('id="fieldModeNearestBtn"'), 'nearest button moved out of the sort row');
  // CSS: action row is one equal-width flex row; clear is absolute right.
  const row = ruleBlock(comp, '.field-mode-action-row {');
  assert.match(row, /display: flex;/, 'action row is flex');
  assert.match(row, /gap: var\(--space-2\);/, 'action row gap is 8px');
  const rowKids = ruleBlock(comp, '.field-mode-action-row > * {');
  assert.match(rowKids, /flex: 1 1 0;/, 'both actions are equal width');
  const clear = ruleBlock(comp, '#fieldModeSearchClearBtn {');
  assert.match(clear, /position: absolute;/, 'clear is positioned in the input');
  assert.match(clear, /inset-inline-end: 6px;/, 'clear sits at the input right edge');
  assert.ok(!clear.includes('display:'), 'clear sets no display (the [hidden] attribute must win)');
  const search = ruleBlock(comp, '.field-mode-search {');
  assert.match(search, /padding: 0 56px 0 var\(--space-3\);/, 'input keeps room for the in-input clear');
  // The toggle lives in render(): hidden while the input is empty.
  assert.ok(fmSrc.includes("searchClearBtn.hidden = !(searchInput?.value ?? '').trim();"), 'render() toggles the clear on the input value');
});

test('field-mode 6 fixes (fix 5): one crisp focus ring on search + panel amount inputs', () => {
  const i = comp.indexOf('.field-mode-search:focus-visible,');
  assert.ok(i >= 0, 'focus-visible exception exists');
  const block = comp.slice(i, comp.indexOf('}', i) + 1);
  assert.ok(block.includes('.field-mode-advance-amount:focus-visible'), 'advance amount covered');
  assert.ok(block.includes('.field-mode-loose-change:focus-visible'), 'loose change covered');
  assert.match(block, /outline: none !important;/, 'outline removed');
  assert.match(block, /border: var\(--border-width-1-5\) solid var\(--color-success\);/, '1.5px success border rides the exact accent token (G13w1; G44b: specificity wins, flag dropped)');
  assert.match(block, /box-shadow: 0 0 0 3px color-mix\(in srgb, var\(--color-success\) 14%, transparent\);/, '3px success ring (G44b)');
});
