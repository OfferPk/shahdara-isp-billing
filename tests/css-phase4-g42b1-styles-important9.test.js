// CSS Phase 4 G42b1 — styles important tail 9. Census at base: 525
// flagged declarations (comments excluded). The five print-flow
// modal resets (batch, statement, invoice, audit, register)
// demote position, left, top and background — twenty flags. Each
// selector is body.printing-* plus an ID (1,1,1), above the base
// .modal and per-flow modal rules (0,1,0), the dialog.modal rule
// (0,1,1) and the dark modal background twins (0,2,0), none of
// which set position, left or top on the modal element. No other
// sheet targets these modal elements for the demoted properties;
// the dark-contrast printing rules reach only inner content. The
// width, max-width, max-height, margin and padding flags stay
// load-bearing: the phone dialog shell sets all five in the
// important tier at narrow widths. 505 stayed; G42b2 then
// demoted twenty print inner-container flags, so 485 stayed; G42b3 then
// demoted thirteen reminder print flags, so 472 stayed; G42b4 then
// demoted fifteen QC close-button flags, so 457 stayed; G42b5 then
// demoted twenty-three ID close-button flags, so 434 stayed; G42b6 then demoted
// thirteen dark-surface flags, so 421 stayed; G42b7 then demoted fourteen
// cert-print border flags, so 407 stayed; G42b8 then demoted sixteen audited flags, so 391 stayed; G42b9 then demoted fourteen audited flags, so 377 stayed; G42c0 then demoted fourteen audited
// flags, so 363 stayed; G42c1 then demoted fifteen audited flags, so 348 stayed; G42c2 then demoted fourteen audited flags, so 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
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

const flows = [
  ['body\\.printing-batch #batchReceiptModal', /background: transparent;/],
  ['body\\.printing-statement #accountStatementModal',
    /background: var\(--color-neutral-0\);/],
  ['body\\.printing-invoice #customerBillInvoiceModal',
    /background: var\(--color-neutral-0\);/],
  ['body\\.printing-audit #customerLedgerAuditModal',
    /background: var\(--color-neutral-0\);/],
  ['body\\.printing-daily-register #dailyCashRegisterModal,\\s*' +
    'body\\.printing-register #dailyCashRegisterModal',
    /background: var\(--color-neutral-0\);/],
];

test('G42b1: census drops from 525 to 505, then G42b2 to 485, G42b3 to 472 G42b4 to 457 G42b5 to 434 G42b6 to 421 and G42b7 to 407, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b1: print-flow position demotes in all five flows', () => {
  for (const [sel] of flows) {
    const block = blockFor(sel);
    assert.match(block, /position: absolute;/);
    assert.match(block, /left: 0;/);
    assert.match(block, /top: 0;/);
    assert.doesNotMatch(block, /(position|left|top):[^;]*!important/);
  }
});

test('G42b1: print-flow background demotes in all five flows', () => {
  for (const [sel, bg] of flows) {
    const block = blockFor(sel);
    assert.match(block, bg);
    assert.doesNotMatch(block, /background:[^;]*!important/);
  }
});

test('G42b1: sizing flags stay load-bearing against the phone shell', () => {
  for (const [sel] of flows) {
    const block = blockFor(sel);
    assert.match(block, /width: 100% !important;/);
    assert.match(block, /margin: 0 !important;/);
    assert.match(block, /padding: 0 !important;/);
  }
  // The phone dialog shell carries the same five properties flagged.
  assert.match(css, /dialog\.modal,[\s\S]{0,300}?width: calc\(100vw - 16px\) !important;/);
  assert.match(css, /margin: auto !important;/);
});

test('G42b1: competitors sit below the print selectors', () => {
  // Base and dark-twin modal backgrounds are unflagged and lower.
  assert.match(css, /\.statement-modal \{[^}]*background: var\(--surface/);
  assert.match(css,
    /\[data-theme="dark"\] \.statement-modal \{[^}]*background: rgb\(16 28 24\);/);
  assert.match(css, /dialog,\s*dialog\.modal,[\s\S]{0,200}?\{[^}]*background: var\(--modal-surface\);/);
  // No other sheet targets these modal elements themselves.
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'field-view.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other,
      /batchReceiptModal|accountStatementModal|customerBillInvoiceModal|customerLedgerAuditModal|dailyCashRegisterModal/, f);
  }
});
