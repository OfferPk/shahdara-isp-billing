// CSS Phase 4 G42aw — styles important tail 4. Census at base: 601
// flagged declarations (comments excluded). The thermal receipt
// print rules (80mm and 58mm) set head/fields/field/footer borders,
// alignment and type sizes. Those seventeen flags demote: every
// selector is body.printing-thermal* .receipt-sheet.thermal-receipt
// .receipt-* (specificity 0,3,1, brand/subbrand 0,4,1), above the
// base receipt rules (0,1,0) and the body.printing-receipt print
// rules (0,1,1), and no other sheet targets these receipt elements.
// Sheet size/font/color and inner padding/margin flags stay
// load-bearing until audited. 584 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const blockFor = (sel) => {
  const m = css.match(new RegExp(sel + ' \\{([^{}]*)\\}'));
  assert.ok(m, sel + ' thermal rule exists');
  return m[1];
};

const heads = [
  'body\\.printing-thermal-80 \\.receipt-sheet\\.thermal-receipt \\.receipt-head',
  'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt \\.receipt-head',
];
const fields = [
  'body\\.printing-thermal-80 \\.receipt-sheet\\.thermal-receipt \\.receipt-fields',
  'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt \\.receipt-fields',
];
const field = [
  'body\\.printing-thermal-80 \\.receipt-sheet\\.thermal-receipt \\.receipt-field',
  'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt \\.receipt-field',
];
const footers = [
  'body\\.printing-thermal-80 \\.receipt-sheet\\.thermal-receipt \\.receipt-reprint-stamp',
  'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt \\.receipt-reprint-stamp',
];

test('G42aw: census drops from 601 to 584, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  // G42ax demoted fifteen thermal inner spacing/justify flags, so
  // the live census was then 569; G42ay demoted fifteen
  // statement-58 print flags, so it was then 554; G42az demoted sixteen
  // thermal print sizing flags; G42b0 then demoted the thermal
  // background, type, colour and field-display flags, so it was 525; G42b1 then demoted the print-flow
  // position and background flags, so it was then 505; G42b2
  // demoted twenty print inner-container flags, so it was then 485; G42b3
  // demoted thirteen reminder print flags, so it was then 472; G42b4
  // demoted fifteen QC close-button flags, so it was then 457; G42b5
  // demoted twenty-three ID close-button flags, so it was then 434; G42b6
  // demoted thirteen dark-surface flags, so it was then 421; G42b7
  // demoted fourteen cert-print border flags, so it is now 407.
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42aw: thermal head and fields demote border and alignment flags', () => {
  for (const sel of heads) {
    const body = blockFor(sel);
    assert.match(body, /text-align: center;/, sel);
    assert.match(body, /border-bottom: 1px dashed #000;/, sel);
    assert.doesNotMatch(body, /(text-align|border-bottom):[^;]*!important/, sel);
    // G42ax demoted the inner spacing flags after audit; the
    // thermal selectors outrank every competing spacing rule.
    assert.match(body, /padding-bottom: [^;]*;/, sel);
    assert.match(body, /margin-bottom: [^;]*;/, sel);
    assert.doesNotMatch(body, /(padding|margin)-bottom:[^;]*!important/, sel);
  }
  for (const sel of fields) {
    const body = blockFor(sel);
    assert.match(body, /border-bottom: 1px dashed #000;/, sel);
    assert.doesNotMatch(body, /border-bottom:[^;]*!important/, sel);
  }
});

test('G42aw: thermal field, footer and brand demote type flags', () => {
  for (const sel of field) {
    const body = blockFor(sel);
    assert.match(body, /font-size: \d+px;/, sel);
    assert.doesNotMatch(body, /font-size:[^;]*!important/, sel);
  }
  for (const sel of footers) {
    const body = blockFor(sel);
    assert.match(body, /font-size: \d+px;/, sel);
    assert.match(body, /text-align: center;/, sel);
    assert.match(body, /border-top: 1px dashed #000;/, sel);
    assert.doesNotMatch(body,
      /(font-size|text-align|border-top):[^;]*!important/, sel);
  }
  const brand = blockFor(
    'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt \\.receipt-head \\.receipt-brand');
  assert.match(brand, /font-size: 11px;/);
  assert.match(brand, /font-weight: 800;/);
  assert.doesNotMatch(brand, /font-(size|weight):[^;]*!important/);
  const sub = blockFor(
    'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt \\.receipt-head \\.receipt-subbrand');
  assert.match(sub, /font-size: 9px;/);
  assert.doesNotMatch(sub, /font-size:[^;]*!important/);
});

test('G42aw: competing base rules sit below the thermal selectors', () => {
  assert.match(css, /\.receipt-head\{[^}]*border-bottom:2px solid/);
  assert.match(css, /\.receipt-terms\{[^}]*border-top:1px solid/);
  assert.match(css, /\.receipt-reprint-stamp\{[^}]*font-size:13px/);
  assert.match(css, /\.receipt-brand\{[^}]*font-size:11px;font-weight:800/);
  assert.match(css, /body\.printing-receipt \.receipt-head\{padding-bottom:/);
});

test('G42aw: sheet flags stay and no later sheet targets receipt elements', () => {
  for (const sel of [
    'body\\.printing-thermal-80 \\.receipt-sheet\\.thermal-receipt',
    'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt',
  ]) {
    const body = blockFor(sel);
    // G42az demoted the sheet sizing flags and G42b0 the
    // type/colour flags; they ride unflagged at same values.
    assert.match(body, /width: \d+mm;/, sel);
    assert.match(body, /font-family: [^;]*!important;/, sel);
    assert.match(body, /font-size: [^;]*;/, sel);
    assert.match(body, /color: #000;/, sel);
  }
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'dark-contrast.css', 'field-view.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other,
      /\.(receipt-head|receipt-fields|receipt-field|receipt-terms|receipt-urdu-notice|receipt-reprint-stamp|receipt-brand|receipt-subbrand)\s*[,{]/,
      f);
  }
});
