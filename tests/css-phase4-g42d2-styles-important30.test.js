// CSS Phase 4 G42d2 — styles important tail 30. Census at base:
// 260 flagged declarations (comments excluded). Nine flags demote,
// each under a selector that beats its normal rivals, no visual
// change: the dark MoM active-month row (its (0,3,1) selector
// already beats every normal row rival), the dark customer
// lifetime estimate (strengthened through the lifetime value/grid
// ancestry to beat the (0,2,1) grid-cell rule), and the print
// background/colour pairs of the plan-migration, optical-acceptance
// and drop-safety modals (repeated class (0,2,0) ties their dark
// twins and the print blocks sit later in the file, so they still
// win in dark print). Kept load-bearing, disclosed: inline-style
// beaters (WhatsApp, integrity colour, toggle actives, daily-closing
// dark boxes and receipts toolbar align, tube-shaving dark block,
// analytics collapsed guard over inline-display children), button
// floor and its defeaters, focus baseline, health-pill hardening,
// print visibility guards and modal sizing (drop-safety print
// width pair stays flagged against the phone shell), cert print
// background/colour and ID-arm width pairs, QC heading guards,
// dark sort-header colour (giant dark label rule), and the
// non-audited families. 251 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42d2: census drops from 260 to 251', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42d2: dark MoM active-month row demotes', () => {
  assert.ok(css.includes('[data-theme="dark"] .mom-growth-table tr.is-active-month {\n  background: rgb(14 91 77 / 22%);\n}'));
});

test('G42d2: dark lifetime estimate demotes under strengthened ancestry', () => {
  assert.ok(css.includes('[data-theme="dark"] .customer-lifetime-value .customer-lifetime-grid>.customer-lifetime-estimate{background:var(--surface-soft);border-color:var(--line)}'));
  // The (0,2,1) grid-cell rival it must keep beating in dark.
  assert.ok(css.includes('.customer-lifetime-value .customer-lifetime-grid>div{'));
});

test('G42d2: print modal background/colour pairs demote (repeated class)', () => {
  for (const name of ['plan-migration-modal', 'optical-acceptance-modal', 'drop-safety-modal']) {
    assert.ok(css.includes(`.${name}.${name},`), name);
    assert.ok(css.includes(`.${name}-card.${name}-card {`), name + '-card');
  }
  // Dark twins the repeated class ties and out-orders in print.
  assert.ok(css.includes('[data-theme="dark"] .plan-migration-modal {'));
  assert.ok(css.includes('[data-theme="dark"] .optical-acceptance-modal-card {'));
  assert.ok(css.includes('[data-theme="dark"] .drop-safety-modal-card {'));
  // Drop-safety print width pair stays flagged under its original
  // selector (phone shell rival; repeated class would out-rank it).
  assert.match(css, /\.drop-safety-modal,\s*\.drop-safety-modal-card \{\s*width: 100% !important;\s*max-width: 100% !important;\s*\}/);
});

test('G42d2: load-bearing families stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{[^}]*background: var\(--color-whatsapp\);/); // G42d8: tripled class demotes
  assert.match(css, /\[data-analytics-card="collapsed"\]>:not\(\.analytics-card-summary\)\{display:none!important\}/);
  assert.match(css, /\.pnl-window-toggle button\.active \{[^}]*!important/);
});
