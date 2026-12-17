// CSS Phase 4 G42d1 — styles important tail 29. Census at base:
// 268 flagged declarations (comments excluded). Eight flags demote,
// each under a strengthened selector that beats its normal rivals:
// the phase3 phone form-wide auto column (form element scope beats
// the later phone full-width rule) and the inventory form-wide
// full-width column (ID scope still beats the phone auto rule, so
// the pair demotes together), the more-menu highlight button (ID
// scope beats the heavier menu-button rule and the aria-current
// rivals in nav.css, light and dark), the print table-scroll
// max-height (body scope beats the landscape max-height in
// nav.css), and the print html background (html:root beats the
// root background). Kept load-bearing, disclosed: inline-style
// beaters (WhatsApp, integrity, toggle actives, daily-closing
// dark boxes, receipts toolbar align, tube-shaving dark block),
// button floor and its defeaters, focus baseline, health-pill
// hardening, print visibility guards and modal sizing, cert print
// background/colour and ID-arm width pairs, QC heading guards
// (flagged phone heading rivals), analytics collapsed guard, and
// the non-audited families. 260 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const nav = read('nav.css');

test('G42d1: census drops from 268 to 260', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42d1: form-wide pair demotes together', () => {
  assert.ok(css.includes('form.phase3-form .form-wide{grid-column:auto}'));
  assert.ok(css.includes('#inventoryItemForm .form-wide { grid-column: 1 / -1; }'));
  // The later phone full-width rival the strengthened selector beats.
  assert.match(css, /\.phase3-form \.form-wide, \.incident-note-field/);
});

test('G42d1: more-menu highlight demotes under ID scope', () => {
  assert.ok(css.includes('#mobileMoreFieldToolsBtn.more-menu-highlight-btn{font-weight:700;background:rgba(14,91,77,0.06);border:1px solid rgba(14,91,77,0.18);border-radius:var(--radius-sm);margin:var(--space-1) 0}'));
  // Rivals it must keep beating: menu-button base and aria-current.
  assert.match(css, /\.mobile-more-menu button\{min-height:44px;/);
  assert.ok(nav.includes('.mobile-more-menu button[aria-current="page"]'));
});

test('G42d1: print table-scroll and html background demote', () => {
  assert.ok(css.includes('body .table-scroll{max-height:none;overflow:visible}'));
  assert.ok(css.includes('html:root{min-width:0;min-height:0;background:var(--color-neutral-0)}'));
  assert.match(nav, /\.table-scroll \{\s*max-height: calc\(100vh - 140px\);/);
});

test('G42d1: load-bearing families stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{[^}]*background: var\(--color-whatsapp\);/); // G42d8: tripled class demotes
  assert.match(css, /\[data-analytics-card="collapsed"\]>:not\(\.analytics-card-summary\)\{display:none!important\}/);
  assert.match(css, /\.pnl-window-toggle button\.active \{[^}]*!important/);
});
