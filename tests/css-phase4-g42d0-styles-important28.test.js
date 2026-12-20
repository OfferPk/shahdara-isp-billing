// CSS Phase 4 G42d0 — styles important tail 28. Census at base:
// 273 flagged declarations (comments excluded). Five flags demote:
// the QC success WhatsApp minimum (48px link, outside the flagged
// 44px button floor; the expense submit 46px flag stays — probe
// showed demoting it loses to the flagged floor, 46px to 44px), the customer-lifetime estimate background and
// border (selector strengthened to the grid child so it beats the
// grid-cell rule; the dark twin stays flagged), the business-health
// next-step colour (selector strengthened to the factor scope so it
// beats the factor paragraph rule; the dark flagged twin in
// dark-contrast.css still wins dark), and the wada broken value
// colour (selector strengthened to the strong KPI element so it
// beats the dark KPI colour rule).
// Plus census-neutral splits: the batch, audit and register print
// heading arms leave their shared flagged rules unflagged (ID/class
// scoped display none beats the normal heading flex, no inline
// display on the headings; the actions arms keep their flags
// against the flagged phone footer display). Kept load-bearing,
// disclosed: print visibility guards and modal sizing (phone dialog
// shell), cert print background/colour (dark twins), button floor
// and its defeaters, focus baseline, health-pill hardening,
// WhatsApp/integrity inline-style beaters, QC heading guards,
// analytics collapsed guard (inline-display children), more-menu
// highlight (heavier menu button rival), and the non-audited
// families. 268 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const dark = read('dark-contrast.css');

test('G42d0: census drops from 273 to 268', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42d0: above-floor minima demote, floor stays flagged', () => {
  assert.ok(css.includes('#expenseSubmit{width:100%;min-height:46px !important}')); // probe-caught load-bearing
  assert.match(css, /#quickCollectModal\.qc-success-open \.qc-wa-btn \{[^}]*min-height: 48px;/);
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
});

test('G42d0: lifetime and health colours demote under strengthened selectors', () => {
  assert.ok(css.includes('.customer-lifetime-grid>.customer-lifetime-estimate{grid-column:1/-1;background:#f2faf5;border-color:var(--color-celadon-line)}')); // G14k16 celadon line named
  assert.match(css, /\[data-theme="dark"\] \.customer-lifetime-value \.customer-lifetime-grid>\.customer-lifetime-estimate\{background:var\(--surface-soft\);border-color:var\(--line\)\}/); // G42d2: dark pair demotes under strengthened ancestry
  assert.ok(css.includes('.business-health-factor .business-health-next-step{color:var(--green);font-weight:600}'));
  assert.ok(dark.includes('[data-theme="dark"] .business-health-next-step { color: var(--dk-accent) !important; }'));
});

test('G42d0: wada broken colour demotes, print headings split out unflagged', () => {
  assert.match(css, /strong\.wada-kpi-val\.wada-broken-val \{\s*color: var\(--ds-danger-strong\);\s*\}/);
  assert.match(css, /body\.printing-batch \.batch-receipt-card \.modal-heading \{\s*display: none;\s*\}/);
  assert.match(css, /body\.printing-audit \.modal-heading \{\s*display: none;\s*\}/);
  assert.match(css, /body\.printing-daily-register \.modal-heading,\s*body\.printing-register \.modal-heading \{\s*display: none;\s*\}/);
  // Actions arms keep flags against the flagged phone footer display.
  assert.match(css, /body\.printing-batch \.batch-receipt-card \.modal-actions \{\s*display: none !important;\s*\}/);
  assert.match(css, /body\.printing-audit \.audit-modal-actions \{\s*display: none !important;\s*\}/);
  assert.match(css, /body\.printing-daily-register \.register-modal-actions,\s*body\.printing-register \.register-modal-actions \{\s*display: none !important;\s*\}/);
});

test('G42d0: load-bearing families stay flagged', () => {
  assert.match(css, /\.customer-card-health-pill\.customer-card-health-pill\.health-risk \{ background: var\(--qc-amber-soft-bg\); color: var\(--ds-warning\);/); // G42d8 tripled class; G14f8 pair ride
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{[^}]*background: var\(--color-whatsapp\);/); // G42d8: tripled class demotes
  assert.match(css, /#mobileMoreFieldToolsBtn\.more-menu-highlight-btn\{font-weight:700;/); // G42d1: ID-scoped demotion
  assert.match(css, /\[data-analytics-card="collapsed"\]>:not\(\.analytics-card-summary\)\{display:none!important\}/);
});
