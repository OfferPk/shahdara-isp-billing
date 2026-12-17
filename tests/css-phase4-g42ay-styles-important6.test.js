// CSS Phase 4 G42ay — styles important tail 6. Census at base: 569
// flagged declarations (comments excluded). The statement-58 print
// sizing audit: fifteen flags demote — the statement sheet width,
// max-width, margin, padding, font-size and line-height, the
// summary strip flex-wrap and gap, the statement table width and
// font-size, its cell padding, white-space and word-break, and the
// mini-table font-size and cell padding. Every selector is
// body.printing-statement-58 .statement-* (specificity 0,2,1; cells
// 0,2,2), above the base statement rules (0,1,0; cells 0,1,1), the
// phone-band cell padding (0,1,1) and the nowrap number column
// (0,2,0), and no other sheet targets these statement elements.
// The display flags stay: a hidden-attribute guard in the flagged
// tier must keep winning, and the dropped column, signature block
// and trend must stay dropped. The modal width flags stay with the
// phone dialog shell competing there. 554 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const blockFor = (sel) => {
  const m = css.match(new RegExp(sel + ' \\{([^{}]*)\\}'));
  assert.ok(m, sel + ' statement-58 rule exists');
  return m[1];
};
const sel = (cls) => 'body\\.printing-statement-58 \\.' + cls;

test('G42ay: census drops from 569 to 554, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  // G42az demoted sixteen thermal print sizing flags, so the
  // live census was 538; G42b0 demoted the thermal background,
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

test('G42ay: statement sheet demotes sizing flags', () => {
  const body = blockFor(sel('customer-account-statement'));
  for (const prop of ['width', 'max-width', 'margin', 'padding',
    'font-size', 'line-height']) {
    assert.match(body, new RegExp(prop + ': [^;]*;'), prop);
    assert.doesNotMatch(body,
      new RegExp(prop + ':[^;]*!important'), prop);
  }
});

test('G42ay: summary strip demotes wrap and gap, display flag demoted G42c5', () => {
  const body = blockFor(sel('statement-summary-strip'));
  assert.match(body, /flex-wrap: wrap;/);
  assert.match(body, /gap: 2mm;/);
  assert.doesNotMatch(body, /(flex-wrap|gap):[^;]*!important/);
  // G42c5: display flags demote too — the strip/info-box are
  // never hidden, and their grid bases are lighter.
  assert.match(body, /display: flex;/);
  assert.match(blockFor(sel('statement-info-box')),
    /display: block;/);
});

test('G42ay: statement and mini tables demote sizing flags', () => {
  const table = blockFor(sel('statement-table'));
  assert.match(table, /width: 100%;/);
  assert.match(table, /font-size: 8\.5px;/);
  assert.doesNotMatch(table, /!important/);
  const cells = blockFor(
    sel('statement-table') + ' th,\\s*' + sel('statement-table') + ' td');
  assert.match(cells, /padding: 1mm;/);
  assert.match(cells, /white-space: normal;/);
  assert.match(cells, /word-break: break-word;/);
  assert.doesNotMatch(cells, /!important/);
  assert.match(blockFor(sel('statement-mini-table')),
    /font-size: 8\.5px;/);
  const miniCells = blockFor(
    sel('statement-mini-table') + ' th,\\s*' +
    sel('statement-mini-table') + ' td');
  assert.match(miniCells, /padding: 1mm;/);
  assert.doesNotMatch(miniCells, /!important/);
});

test('G42ay: competitors sit below, display and modal flags stay', () => {
  // Base rules the statement-58 selectors outrank on specificity
  // (0,2,1 over 0,1,0; cells 0,2,2 over 0,1,1 and the 0,2,0
  // nowrap number column).
  assert.match(css, /\.customer-account-statement \{[^}]*max-width: 820px;/);
  assert.match(css, /\.statement-summary-strip \{[^}]*gap:/);
  assert.match(css, /\.statement-table \{[^}]*font-size: 12px;/);
  assert.match(css, /\.statement-table td \{[^}]*padding:/);
  assert.match(css, /\.statement-table \.num-col,[^}]*white-space: nowrap;/);
  assert.match(css, /\.statement-mini-table \{[^}]*font-size: 13px;/);
  // Dropped pieces demoted in G42c1 (0,2,1 over the base flex/block
  // rules); the modal shell keeps its flags.
  assert.match(blockFor(sel('statement-sign-block')),
    /display: none;/);
  assert.match(blockFor(sel('statement-trend')),
    /display: none;/);
  assert.match(css,
    /body\.printing-statement-58 #accountStatementModal \{[^}]*width: 58mm !important;/);
  // dark-contrast print rules touch statement table cells for ink
  // colour/background only, never the demoted sizing properties,
  // so it is excluded from the no-target check below.
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'field-view.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other,
      /\.(customer-account-statement|statement-summary-strip)\s*[,{]/,
      f);
  }
});
