// CSS Phase 4 G42b3 — styles important tail 11. Census at base:
// 485 flagged declarations (comments excluded). The reminder
// print family demotes thirteen flags: the print area's display,
// position, left, top, width, max-width, margin, padding and
// background, and the reminder slip's width, max-width, padding
// and margin. The area selector carries an ID
// (body.printing-reminder #receiptPrintArea, 1,1,1), above the
// base .receipt-print-area display rule (0,1,0) and the earlier
// equal-specificity printing-receipt area rule (later wins; the
// thermal area rules need a thermal body class the reminder flow
// never sets, and the dashboard print blanket is guarded off
// whenever a print-flow class is present). The slip selector
// (0,2,0) has no competing base rule — the slip element carries
// no receipt-sheet class — and the thermal sheet rules need a
// thermal body class. No other sheet targets the area or the
// slip. The slip font-family flag stays load-bearing: the
// body * font-family rule is itself flagged. The visibility
// print guards stay load-bearing. 472 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const blockFor = (sel) => {
  const m = css.match(new RegExp(sel + ' \\{([^{}]*)\\}'));
  assert.ok(m, sel + ' print rule exists');
  return m[1];
};

test('G42b3: census drops from 485 to 472, then G42b4 to 457 G42b5 to 434 G42b6 to 421 and G42b7 to 407, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b3: reminder print area demotes nine flags', () => {
  const area = blockFor('body\\.printing-reminder #receiptPrintArea');
  for (const d of [/display: block;/, /position: absolute;/,
    /left: 0;/, /top: 0;/, /width: 76mm;/, /max-width: 76mm;/,
    /margin: 0 auto;/, /padding: 2mm;/,
    /background: var\(--color-neutral-0\);/]) {
    assert.match(area, d);
  }
  assert.doesNotMatch(area, /!important/);
});

test('G42b3: reminder slip demotes four sizing flags', () => {
  const slip = blockFor('\\.reminder-print-slip\\.thermal-receipt');
  for (const d of [/width: 76mm;/, /max-width: 76mm;/,
    /padding: 0;/, /margin: 0;/]) {
    assert.match(slip, d);
  }
  assert.doesNotMatch(slip,
    /(width|max-width|padding|margin):[^;]*!important/);
});

test('G42b3: competitors sit below the demoted rules', () => {
  // Base area rule the ID selector outranks; earlier equal-
  // specificity receipt area rule (later reminder rule wins).
  assert.match(css, /\.receipt-print-area\{display:none\}/);
  assert.match(css,
    /body\.printing-receipt #receiptPrintArea\{display:block!important;/);
  // Thermal area/sheet rules need a thermal body class.
  assert.match(css,
    /body\.printing-thermal #receiptPrintArea,\s*body\.printing-thermal-80 #receiptPrintArea \{/);
  assert.match(css,
    /body\.printing-thermal \.receipt-sheet\.thermal-receipt,/);
  // No other sheet targets the area or the slip at all.
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'dark-contrast.css', 'field-view.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other,
      /receiptPrintArea|reminder-print-slip/, f);
  }
});

test('G42b3: font-family and visibility guards stay load-bearing', () => {
  const slip = blockFor('\\.reminder-print-slip\\.thermal-receipt');
  assert.match(slip, /font-family: 'Courier New'[^;]*!important;/);
  assert.match(slip, /font-size: 11px;/);
  assert.match(css,
    /body\.printing-reminder\.printing-reminder\.printing-reminder \* \{\s*visibility: hidden;/); // G42d6: demoted, tripled class (0,3,1)
  assert.match(css,
    /body\.printing-reminder #receiptPrintArea,\s*body\.printing-reminder #receiptPrintArea \* \{\s*visibility: visible;/); // G42d6: demoted, ID arm (1,1,1) still shows
});
