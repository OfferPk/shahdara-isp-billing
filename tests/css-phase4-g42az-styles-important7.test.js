// CSS Phase 4 G42az — styles important tail 7. Census at base: 554
// flagged declarations (comments excluded). The thermal print
// sizing audit: sixteen flags demote — the 80mm and 58mm print
// area width, max-width, margin and padding, and the thermal
// sheet width, max-width, padding and margin in both modes. The
// area selectors carry an ID (body.printing-thermal* #receiptPrintArea,
// specificity 1,1,1), above the earlier body.printing-receipt area
// rule at equal specificity (later wins) and the base
// .receipt-print-area rule (0,1,0). The sheet selectors are
// body.printing-thermal* .receipt-sheet.thermal-receipt (0,3,1),
// above the base .receipt-sheet rule (0,1,0), its phone-band twin
// (0,1,0) and the body.printing-receipt sheet rule (0,2,1), and
// no other sheet targets these elements for the demoted
// properties. The background, font-size, line-height and colour
// flags stayed for the next audit (G42b0 demoted them); font-family stays
// load-bearing because the body * font-family rule is itself
// flagged and would win at normal tier. 525 stay.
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

test('G42az: census drops from 554 to 538, then G42b0 to 525, G42b1 to 505, G42b2 to 485, G42b3 to 472 G42b4 to 457 G42b5 to 434 G42b6 to 421 and G42b7 to 407, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42az: 80mm area and sheet demote sizing flags', () => {
  const area = blockFor(
    'body\\.printing-thermal #receiptPrintArea,\\s*' +
    'body\\.printing-thermal-80 #receiptPrintArea');
  assert.match(area, /width: 76mm;/);
  assert.match(area, /max-width: 76mm;/);
  assert.match(area, /margin: 0 auto;/);
  assert.match(area, /padding: 2mm;/);
  assert.doesNotMatch(area, /(width|max-width|margin|padding):[^;]*!important/);
  const sheet = blockFor(
    'body\\.printing-thermal \\.receipt-sheet\\.thermal-receipt,\\s*' +
    'body\\.printing-thermal-80 \\.receipt-sheet\\.thermal-receipt');
  assert.match(sheet, /width: 76mm;/);
  assert.match(sheet, /max-width: 76mm;/);
  assert.match(sheet, /padding: 0;/);
  assert.match(sheet, /margin: 0;/);
  assert.doesNotMatch(sheet, /(width|max-width|padding|margin):[^;]*!important/);
});

test('G42az: 58mm area and sheet demote sizing flags', () => {
  const area = blockFor('body\\.printing-thermal-58 #receiptPrintArea');
  assert.match(area, /width: 48mm;/);
  assert.match(area, /max-width: 48mm;/);
  assert.match(area, /margin: 0 auto;/);
  assert.match(area, /padding: 1mm;/);
  assert.doesNotMatch(area, /(width|max-width|margin|padding):[^;]*!important/);
  const sheet = blockFor(
    'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt');
  assert.match(sheet, /width: 48mm;/);
  assert.match(sheet, /max-width: 48mm;/);
  assert.match(sheet, /padding: 0;/);
  assert.match(sheet, /margin: 0;/);
  assert.doesNotMatch(sheet, /(width|max-width|padding|margin):[^;]*!important/);
});

test('G42az: background and type flags demoted by G42b0 audit', () => {
  for (const sel of [
    'body\\.printing-thermal #receiptPrintArea,\\s*' +
      'body\\.printing-thermal-80 #receiptPrintArea',
    'body\\.printing-thermal-58 #receiptPrintArea',
  ]) {
    assert.match(blockFor(sel),
      /background: var\(--color-neutral-0\);/);
  }
  for (const sel of [
    'body\\.printing-thermal \\.receipt-sheet\\.thermal-receipt,\\s*' +
      'body\\.printing-thermal-80 \\.receipt-sheet\\.thermal-receipt',
    'body\\.printing-thermal-58 \\.receipt-sheet\\.thermal-receipt',
  ]) {
    const sheet = blockFor(sel);
    // The body * font-family rule is flagged, so this flag is
    // load-bearing; G42b0 audited and demoted the rest.
    assert.match(sheet, /font-family: 'Courier New'[^;]*!important;/);
    assert.match(sheet, /font-size: [^;]*;/);
    assert.doesNotMatch(sheet, /font-size: [^;]*!important/);
    assert.match(sheet, /line-height: [^;]*;/);
    assert.doesNotMatch(sheet, /line-height: [^;]*!important/);
    assert.match(sheet, /color: #000;/);
  }
  assert.match(css,
    /body, body \* \{ font-family: var\(--font-sans\) !important; \}/);
});

test('G42az: competitors sit below the thermal selectors', () => {
  // Earlier equal-specificity area rule (later thermal rule wins)
  // and the lower-specificity sheet rules.
  assert.match(css,
    /body\.printing-receipt #receiptPrintArea\{[^}]*width:100%;max-width:none;margin:0;padding:0;/);
  assert.match(css, /\.receipt-print-area\{display:none\}/);
  assert.match(css,
    /\.receipt-sheet\{width:min\(100%,760px\);margin:var\(--space-6\) auto;padding:34px;/);
  assert.match(css,
    /body\.printing-receipt \.receipt-sheet\{width:100%;max-width:none;[^}]*margin:0;padding:0;/);
  // No other sheet targets the thermal sheet or print area.
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'field-view.css', 'dark-contrast.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other, /receiptPrintArea|\.receipt-sheet\s*[,{]/, f);
  }
});
