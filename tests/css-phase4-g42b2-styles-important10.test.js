// CSS Phase 4 G42b2 — styles important tail 10. Census at base:
// 505 flagged declarations (comments excluded). The print inner
// containers of the five flows (batch slips/preview + slip,
// statement preview, invoice preview + sheet, audit table wrap,
// register scroll table) demote twenty flags. Each selector is
// body.printing-* plus a class (0,2,1), above the base container
// rules (0,1,0) and the dark background twins (0,2,0). No other
// sheet targets these containers; the dark-contrast printing
// rules reach only deeper inner content. The modal sizing flags
// and the visibility/display print guards stay load-bearing.
// 485 stayed; G42b3 then demoted thirteen reminder print
// flags, so 472 stayed; G42b4 then demoted fifteen QC close-
// button flags, so 457 stayed; G42b5 then demoted twenty-three ID
// close-button flags, so 434 stayed; G42b6 then demoted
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

test('G42b2: census drops from 505 to 485, then G42b3 to 472 G42b4 to 457 G42b5 to 434 G42b6 to 421 and G42b7 to 407, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b2: batch inner containers demote five flags', () => {
  const body = blockFor('body\\.printing-batch \\.batch-receipt-slips-container,\\s*' +
    'body\\.printing-batch \\.batch-receipt-preview-container');
  for (const d of [/overflow: visible;/, /max-height: none;/,
    /background: none;/, /padding: 0;/, /display: block;/]) {
    assert.match(body, d);
  }
  assert.doesNotMatch(body, /!important/);
  const slip = blockFor('body\\.printing-batch \\.batch-receipt-slip');
  assert.match(slip, /background: var\(--color-neutral-0\);/);
  assert.doesNotMatch(slip, /background:[^;]*!important/);
});

test('G42b2: statement and invoice inners demote ten flags', () => {
  const st = blockFor('body\\.printing-statement \\.statement-preview-container');
  assert.match(st, /padding: 0;/);
  assert.match(st, /background: transparent;/);
  assert.doesNotMatch(st, /!important/);
  const inv = blockFor('body\\.printing-invoice \\.bill-invoice-preview-container');
  for (const d of [/padding: 0;/, /margin: 0;/,
    /background: var\(--color-neutral-0\);/, /overflow: visible;/,
    /max-height: none;/]) {
    assert.match(inv, d);
  }
  assert.doesNotMatch(inv, /!important/);
  const sheet = blockFor('body\\.printing-invoice \\.bill-invoice-sheet');
  for (const d of [/padding: 0;/, /max-width: 100%;/, /width: 100%;/]) {
    assert.match(sheet, d);
  }
  assert.doesNotMatch(sheet, /!important/);
});

test('G42b2: audit and register wraps demote four flags', () => {
  const audit = blockFor('body\\.printing-audit \\.audit-table-wrap');
  assert.match(audit, /max-height: none;/);
  assert.match(audit, /overflow: visible;/);
  assert.doesNotMatch(audit, /!important/);
  const reg = blockFor('body\\.printing-daily-register \\.reg-scroll-table,\\s*' +
    'body\\.printing-register \\.reg-scroll-table');
  assert.match(reg, /max-height: none;/);
  assert.match(reg, /overflow: visible;/);
  assert.doesNotMatch(reg, /!important/);
});

test('G42b2: competitors sit below; guards stay load-bearing', () => {
  // Base and dark-twin container rules are unflagged and lower.
  assert.match(css, /\.batch-receipt-slips-container \{[^}]*overflow-y: auto;/);
  assert.match(css,
    /\[data-theme="dark"\] \.batch-receipt-slips-container \{[^}]*background: rgb\(16 26 22\);/);
  assert.match(css, /\.audit-table-wrap \{[^}]*max-height: 280px;/);
  assert.match(css, /\.reg-scroll-table \{[^}]*max-height: 220px;/);
  // No other sheet targets these containers at all.
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'dark-contrast.css', 'field-view.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other,
      /batch-receipt-slips-container|statement-preview-container|bill-invoice-preview-container|audit-table-wrap|reg-scroll-table/, f);
  }
  // Visibility and display print guards keep their flags.
  assert.match(css, /body\.printing-batch\.printing-batch\.printing-batch \* \{\s*visibility: hidden;/); // G42d6: demoted, tripled class (0,3,1) still hides all
  assert.match(css, /body\.printing-invoice \.modal-heading \{\s*display: none;/); // G42c5: heading demotes too, flex rivals normal/lighter
});
