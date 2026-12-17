// CSS Phase 4 G42b0 — styles important tail 8. Census at base: 538
// flagged declarations (comments excluded). The thermal print
// background/type/colour audit G42az left open: thirteen flags
// demote — the 80mm and 58mm print-area background, the thermal
// sheet font-size, line-height and colour in both modes, the
// thermal field display in both modes, and the reminder slip
// font-size, line-height and colour. Area selectors carry an ID
// (1,1,1) above the earlier equal-specificity printing-receipt
// area rule (later wins, same value) and the base area rule;
// sheet selectors are 0,3,1 above the base .receipt-sheet rule
// (0,1,0) that sets the competing colour; field selectors are
// 0,4,1 and the base .receipt-field rule sets no display; the
// reminder slip has no competing base rule. No other sheet
// targets these elements for the demoted properties, and the
// Urdu sheet's flagged line-height reaches only buttons and
// headings, not the sheet. Font-family flags stay load-bearing:
// the body * font-family rule is itself flagged. 525 stay.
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

test('G42b0: census drops from 538 to 525, then G42b1 to 505, G42b2 to 485, G42b3 to 472 G42b4 to 457 G42b5 to 434 G42b6 to 421 and G42b7 to 407, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b0: print-area background demotes in both modes', () => {
  for (const sel of [
    'body\\.printing-thermal #receiptPrintArea,\\s*' +
      'body\\.printing-thermal-80 #receiptPrintArea',
    'body\\.printing-thermal-58 #receiptPrintArea',
  ]) {
    const area = blockFor(sel);
    assert.match(area, /background: var\(--color-neutral-0\);/);
    assert.doesNotMatch(area, /background:[^;]*!important/);
  }
});

test('G42b0: sheet type and colour demote, font-family stays', () => {
  const cases = [
    ['body\\.printing-thermal \\.receipt-sheet\\.thermal-receipt,\\s*' +
      'body\\.printing-thermal-80 \\.receipt-sheet\\.thermal-receipt',
      /font-size: 11px;/, /line-height: 1\.25;/],
    ['body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt',
      /font-size: 9\.5px;/, /line-height: 1\.2;/],
  ];
  for (const [sel, size, leading] of cases) {
    const sheet = blockFor(sel);
    assert.match(sheet, size);
    assert.match(sheet, leading);
    assert.match(sheet, /color: #000;/);
    assert.doesNotMatch(sheet,
      /(font-size|line-height|color):[^;]*!important/);
    // The body * font-family rule is flagged, so this stays.
    assert.match(sheet, /font-family: 'Courier New'[^;]*!important;/);
  }
  assert.match(css,
    /body, body \* \{ font-family: var\(--font-sans\) !important; \}/);
});

test('G42b0: field display and reminder slip demote', () => {
  for (const sel of [
    'body\\.printing-thermal \\.receipt-sheet\\.thermal-receipt ' +
      '\\.receipt-field,\\s*body\\.printing-thermal-80 ' +
      '\\.receipt-sheet\\.thermal-receipt \\.receipt-field',
    'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt ' +
      '\\.receipt-field',
  ]) {
    const field = blockFor(sel);
    assert.match(field, /display: flex;/);
    assert.doesNotMatch(field, /display:[^;]*!important/);
  }
  const slip = blockFor('\\.reminder-print-slip\\.thermal-receipt');
  assert.match(slip, /font-size: 11px;/);
  assert.match(slip, /line-height: 1\.25;/);
  assert.match(slip, /color: #000;/);
  assert.doesNotMatch(slip, /(font-size|line-height|color):[^;]*!important/);
  assert.match(slip, /font-family: 'Courier New'[^;]*!important;/);
});

test('G42b0: competitors sit below the thermal selectors', () => {
  // Earlier equal-specificity area rule carries the same value;
  // the base sheet colour sits at 0,1,0; base field sets no display.
  assert.match(css,
    /body\.printing-receipt #receiptPrintArea\{[^}]*background:var\(--color-neutral-0\)\}/);
  assert.match(css, /\.receipt-sheet\{[^}]*color:#172b24;/);
  assert.match(css, /\.receipt-field\{min-width:0;margin:0\}/);
  // No other sheet targets the thermal sheet, area or slip.
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'field-view.css', 'dark-contrast.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other,
      /receiptPrintArea|\.receipt-sheet\s*[,{]|reminder-print-slip/, f);
  }
});
