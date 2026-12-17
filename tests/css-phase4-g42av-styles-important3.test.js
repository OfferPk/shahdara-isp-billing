// CSS Phase 4 G42av — styles important tail 3. Census at base: 616
// flagged declarations (comments excluded). The five print flows
// (batch, statement, invoice, audit, daily register) reset their
// modal border and shadow, and five inner containers/sheet reset
// border or shadow. Those fifteen flags demote: the flow selectors
// carry an ID or a body class (specificity above the generic modal
// rule, each modal base rule and every dark border-color twin), so
// the unflagged print declarations still win in both themes, and no
// later sheet sets a competing border or shadow on these elements.
// Position, size, margin, padding, background and visibility flags
// in the same blocks stay load-bearing (phone dialog shell and
// dark twins compete there). 601 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const blockFor = (sel) => {
  const m = css.match(new RegExp(sel + ' \\{([^{}]*)\\}'));
  assert.ok(m, sel + ' print reset exists');
  return m[1];
};

const modals = [
  'body\\.printing-batch #batchReceiptModal',
  'body\\.printing-statement #accountStatementModal',
  'body\\.printing-invoice #customerBillInvoiceModal',
  'body\\.printing-audit #customerLedgerAuditModal',
  'body\\.printing-register #dailyCashRegisterModal',
];

test('G42av: census drops from 616 to 601, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  // G42aw demoted seventeen thermal-receipt print flags, so the
  // live census was then 584; G42ax demoted fifteen thermal inner
  // spacing/justify flags, so it was then 569; G42ay demoted
  // fifteen statement-58 print flags, so it was then 554; G42az demoted sixteen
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

test('G42av: five flow modal resets demote border and shadow flags', () => {
  assert.equal(modals.length, 5);
  for (const sel of modals) {
    const body = blockFor(sel);
    assert.match(body, /border: none;/, sel);
    assert.match(body, /box-shadow: none;/, sel);
    assert.doesNotMatch(body, /border:[^;]*!important/, sel);
    assert.doesNotMatch(body, /box-shadow:[^;]*!important/, sel);
  }
});

test('G42av: five inner container resets demote their flag', () => {
  const inners = [
    ['body\\.printing-batch \\.batch-receipt-preview-container', /border: none;/],
    ['body\\.printing-statement \\.statement-preview-container', /border: none;/],
    ['body\\.printing-invoice \\.bill-invoice-preview-container', /border: none;/],
    ['body\\.printing-invoice \\.bill-invoice-sheet', /box-shadow: none;/],
    ['body\\.printing-audit \\.audit-table-wrap', /border: none;/],
  ];
  assert.equal(inners.length, 5);
  for (const [sel, decl] of inners) {
    const body = blockFor(sel);
    assert.match(body, decl, sel);
    assert.doesNotMatch(body, /(border|box-shadow):[^;]*!important/, sel);
  }
});

test('G42av: competing rules sit below the flow selectors', () => {
  // Generic modal and dark twin the ID selectors outrank.
  assert.match(css, /\.modal\{[^}]*border:1px solid var\(--line\);[^}]*box-shadow:/);
  assert.match(css, /\[data-theme="dark"\] \.modal,[^{]*\{[^}]*border-color:/);
  assert.match(css, /\[data-theme="dark"\] \.register-modal \{[^}]*border-color:/);
  // Dark container twins the body-class selectors outrank.
  for (const c of ['batch-receipt-slips-container',
    'statement-preview-container', 'bill-invoice-preview-container']) {
    assert.match(css, new RegExp(
      '\\[data-theme="dark"\\] \\.' + c + ' \\{[^}]*border-color:'), c);
  }
});

test('G42av: load-bearing flags in the same blocks stay', () => {
  for (const sel of modals) {
    const body = blockFor(sel);
    // G42b1 audited position/background: the body+ID selector
    // outranks every competitor, so those flags demoted there.
    assert.match(body, /position: absolute;/, sel);
    assert.doesNotMatch(body, /position: [^;]*!important/, sel);
    assert.match(body, /width: 100% !important;/, sel);
    assert.match(body, /margin: 0 !important;/, sel);
    assert.match(body, /padding: 0 !important;/, sel);
    assert.match(body, /background: [^;]*;/, sel);
    assert.doesNotMatch(body, /background: [^;]*!important/, sel);
  }
  // No later sheet borders or shadows these flow elements.
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'dark-contrast.css', 'field-view.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    // Descendant rules in dark-contrast are fine; no later sheet
    // targets a flow modal element itself.
    assert.doesNotMatch(other,
      /#(batchReceiptModal|accountStatementModal|customerBillInvoiceModal|customerLedgerAuditModal|dailyCashRegisterModal)\s*\{/,
      f);
  }
});
