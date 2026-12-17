// CSS Phase 4 G42ax — styles important tail 5. Census at base: 584
// flagged declarations (comments excluded). G42aw left the thermal
// receipt inner padding/margin flags load-bearing until audited;
// this slice is that audit. Fifteen flags demote: head/fields
// padding-bottom and margin-bottom, field justify-content (plus
// the 58mm field margin-bottom) and footer-group padding-top and
// margin-top, in both the 80mm and 58mm print blocks. Every
// selector is body.printing-thermal* .receipt-sheet.thermal-receipt
// .receipt-* (specificity 0,4,1), above the base receipt rules
// (0,1,0) and the body.printing-receipt print rules (0,2,1) that
// set the same spacing longhands and shorthands, and no other
// sheet targets these receipt elements. The field display flags
// stay: a hidden-attribute guard in the flagged tier must keep
// winning over the flex row. Sheet size/font/color flags stay
// load-bearing. 569 stay.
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

const modes = ['80', '58'];
const sel = (mode, cls) =>
  'body\\.printing-thermal-' + mode +
  ' \\.receipt-sheet\\.thermal-receipt \\.' + cls;

test('G42ax: census drops from 584 to 569, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  // G42ay demoted fifteen statement-58 print flags, so the live
  // census was then 554; G42az demoted sixteen thermal
  // print sizing flags; G42b0 then demoted the thermal background,
  // type, colour and field-display flags, so it was 525; G42b1 then demoted the print-flow
  // position and background flags, so it was then 505; G42b2
  // demoted twenty print inner-container flags, so it was then 485; G42b3
  // demoted thirteen reminder print flags, so it was then 472; G42b4
  // demoted fifteen QC close-button flags, so it was then 457; G42b5
  // demoted twenty-three ID close-button flags, so it was then 434; G42b6
  // demoted thirteen dark-surface flags, so it was then 421; G42b7
  // demoted fourteen cert-print border flags, so it is now 407.
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42ax: thermal head and fields demote spacing flags', () => {
  for (const mode of modes) {
    for (const cls of ['receipt-head', 'receipt-fields']) {
      const body = blockFor(sel(mode, cls));
      assert.match(body, /padding-bottom: [^;]*;/, mode + cls);
      assert.match(body, /margin-bottom: [^;]*;/, mode + cls);
      assert.doesNotMatch(body,
        /(padding|margin)-bottom:[^;]*!important/, mode + cls);
    }
  }
});

test('G42ax: thermal field demotes justify; G42b0 display too', () => {
  for (const mode of modes) {
    const body = blockFor(sel(mode, 'receipt-field'));
    assert.match(body, /justify-content: space-between;/, mode);
    assert.doesNotMatch(body, /justify-content:[^;]*!important/, mode);
    // G42b0 demoted display too: visible rows are unchanged
    // and a hidden guard can now win over the flex row.
    assert.match(body, /display: flex;/, mode);
    assert.doesNotMatch(body, /display:[^;]*!important/, mode);
  }
  const body58 = blockFor(sel('58', 'receipt-field'));
  assert.match(body58, /margin-bottom: 1px;/);
  assert.doesNotMatch(body58, /margin-bottom:[^;]*!important/);
});

test('G42ax: thermal footer group demotes spacing flags', () => {
  for (const mode of modes) {
    const body = blockFor(sel(mode, 'receipt-reprint-stamp'));
    assert.match(body, /padding-top: [^;]*;/, mode);
    assert.match(body, /margin-top: [^;]*;/, mode);
    assert.doesNotMatch(body,
      /(padding|margin)-top:[^;]*!important/, mode);
  }
});

test('G42ax: competitors sit below, sheet flags stay, no later sheet', () => {
  // Base and printing-receipt spacing rules the thermal selectors
  // outrank on specificity (0,4,1 over 0,1,0 and 0,2,1).
  assert.match(css, /\.receipt-head\{[^}]*padding-bottom:/);
  assert.match(css, /\.receipt-fields\{[^}]*margin:/);
  assert.match(css, /\.receipt-reminder\{[^}]*margin:[^}]*padding:/);
  assert.match(css, /body\.printing-receipt \.receipt-head\{padding-bottom:/);
  assert.match(css, /body\.printing-receipt \.receipt-fields\{[^}]*margin:/);
  for (const mode of modes) {
    const sheet = blockFor(
      'body\\.printing-thermal-' + mode + ' \\.receipt-sheet\\.thermal-receipt');
    // G42az demoted the sheet sizing flags and G42b0 the
    // colour flag; they ride unflagged at the same values.
    assert.match(sheet, /width: \d+mm;/, mode);
    assert.match(sheet, /font-family: [^;]*!important;/, mode);
    assert.match(sheet, /color: #000;/, mode);
  }
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'dark-contrast.css', 'field-view.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other,
      /\.(receipt-head|receipt-fields|receipt-field|receipt-reminder|receipt-terms|receipt-urdu-notice|receipt-reprint-stamp)\s*[,{]/,
      f);
  }
});
