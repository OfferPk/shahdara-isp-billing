// CSS Phase 4 G42d6 — styles important tail 34. Census at base:
// 215 flagged declarations (comments excluded). Sixteen flags
// demote, no visual change: the eight print visibility pairs
// (receipt, dashboard summary, batch, statement, reminder,
// invoice, audit, daily register). The hidden arm triples its
// body class (0,3,1), beating the highest visibility rival in
// any sheet (.bc-sheet-option.is-selected .bc-sheet-option-check,
// (0,3,0)); the visible arm keeps its ID (1,1,1), beating the
// boosted hidden arm and every rival. No inline visibility
// anywhere in JS/HTML.
// Kept load-bearing, disclosed: inline-style beaters, button
// floor and its defeaters, focus baseline, health-pill
// hardening, print display guards and modal sizing, splice
// print border/shadow/background/colour/width, ID-arm QA print
// width pairs, QC heading guards, dark sort-header colour, dark
// form-control block, and the non-audited families. 199 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const PAIRS = [
  ['printing-receipt', 'receiptPrintArea'],
  ['printing-dashboard-summary', 'printSummarySection'],
  ['printing-batch', 'batchReceiptModal'],
  ['printing-statement', 'accountStatementModal'],
  ['printing-reminder', 'receiptPrintArea'],
  ['printing-invoice', 'customerBillInvoiceModal'],
  ['printing-audit', 'customerLedgerAuditModal'],
  ['printing-daily-register', 'dailyCashRegisterModal'],
  ['printing-register', 'dailyCashRegisterModal'],
];

test('G42d6: census drops from 215 to 199, then 191 (G42d7)', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print)
});

test('G42d6: hidden arms triple the body class, no flag', () => {
  for (const [cls] of PAIRS) {
    assert.ok(css.includes(`body.${cls}.${cls}.${cls}`), cls);
  }
  assert.ok(!/visibility:\s*hidden\s*!important/.test(css), 'no flagged hidden');
  assert.ok(!/visibility:\s*visible\s*!important/.test(css), 'no flagged visible');
});

test('G42d6: visible arms keep their ID, no flag', () => {
  for (const [cls, id] of PAIRS) {
    assert.ok(css.includes(`body.${cls} #${id}`), cls + ' ' + id);
  }
});

test('G42d6: print display guards stay flagged', () => {
  assert.match(css, /body\.printing-receipt > \*:not\(#receiptPrintArea\)\{display:none!important\}/);
  assert.match(css, /body\.printing-receipt #receiptPrintArea\{display:block!important/);
});

test('G42d6: load-bearing families stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{[^}]*background: var\(--color-whatsapp\);/); // G42d8: tripled class demotes
  assert.match(css, /\.splice-modal,\s*\.splice-modal-card \{\s*width: 100% !important;/); // G42d7 re-pin
});
